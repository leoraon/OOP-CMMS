using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using CMMS.Backend.Entities;
using CMMS.Backend.Security;
using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace CMMS.Backend.Tests.Integration;

[Trait("Category", "Integration")]
public sealed class KnowledgeBaseConcurrencyAndSecurityTests
{
    private static async Task<HttpClient> CreateAuthenticatedClientAsync(
        CmmsWebPortalFactory factory,
        string username,
        string password = "123456")
    {
        var authClient = factory.CreateClient();
        var res = await authClient.PostAsJsonAsync("/api/auth/login", new LoginRequest
        {
            TenDangNhap = username,
            MatKhau = password
        });
        res.EnsureSuccessStatusCode();
        var body = await res.Content.ReadFromJsonAsync<ApiResponse<LoginResponse>>();
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body!.Data!.Token);
        return client;
    }

    [Fact]
    public async Task HealthEndpoint_AllowsAnonymous_AndReturnsHealthyPayload()
    {
        using var factory = new CmmsWebPortalFactory();
        using var anon = factory.CreateClient();

        var res = await anon.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);

        var json = await res.Content.ReadAsStringAsync();
        using var doc = JsonDocument.Parse(json);
        Assert.True(doc.RootElement.GetProperty("success").GetBoolean());
        Assert.Equal("Healthy", doc.RootElement.GetProperty("data").GetProperty("status").GetString());
    }

    [Fact]
    public async Task FaultCodeGovernance_QT10_And_KnowledgeBaseSearchExport_QT11_WorkEndToEnd()
    {
        using var factory = new CmmsWebPortalFactory();
        using var opClient = await CreateAuthenticatedClientAsync(factory, "op.cuong");
        using var leadClient = await CreateAuthenticatedClientAsync(factory, "lead.trong");
        using var ktvClient = await CreateAuthenticatedClientAsync(factory, "ktv.bale");

        // 1. Công nhân báo hỏng và Trưởng BP duyệt + tạo lệnh + phân công NV003
        var ycRes = await opClient.PostAsJsonAsync("/api/yeucau", new TaoSuaYeuCauReq
        {
            ThietBiId = "TB-CNC-01",
            MoTaTrieuChung = "Gương hội tụ nóng bất thường và tia lệch tâm",
            MayDangDung = true,
            MucUuTienDeXuatId = 2
        });
        ycRes.EnsureSuccessStatusCode();
        var ycId = (await ycRes.Content.ReadFromJsonAsync<ApiResponse<YeuCauBaoTriDto>>())!.Data!.YeuCauId;

        var approveYc = await leadClient.PutAsJsonAsync($"/api/yeucau/{ycId}/duyet", new DuyetYeuCauReq
        {
            LaPheDuyet = true,
            MucUuTienChinhThucId = 2,
            HuongXuLy = CmmsConstants.HuongXuLy.SuaChuaKhanCap
        });
        approveYc.EnsureSuccessStatusCode();

        var woStart = factory.Now.AddMinutes(-30);
        var woEnd = factory.Now.AddHours(2);
        var woRes = await leadClient.PostAsJsonAsync("/api/lenh/tu-yeu-cau", new TaoLenhTuYeuCauReq
        {
            YeuCauId = ycId,
            NoiDungCongViec = "Kiểm tra nóng gương hội tụ và chỉnh lệch tia",
            ThoiGianDuKienBatDau = woStart,
            ThoiGianDuKienKetThuc = woEnd
        });
        woRes.EnsureSuccessStatusCode();
        var woId = (await woRes.Content.ReadFromJsonAsync<ApiResponse<LenhBaoTriDto>>())!.Data!.LenhBaoTriId;

        var assignRes = await leadClient.PostAsJsonAsync($"/api/lenh/{woId}/phan-cong", new PhanCongKtvReq
        {
            KyThuatVienId = "NV003",
            KhungGioBatDau = woStart,
            KhungGioKetThuc = woEnd,
            VaiTroTrongLenh = CmmsConstants.VaiTroTrongLenh.ThoChinh
        });
        assignRes.EnsureSuccessStatusCode();
        (await ktvClient.PutAsync($"/api/lenh/{woId}/bat-dau", null)).EnsureSuccessStatusCode();

        // 2. QT-10 Bước 1: KTV đề xuất mã lỗi mới từ hiện trường (trạng thái ChoDuyet)
        var proposeRes = await ktvClient.PostAsJsonAsync("/api/maloi/de-xuat", new FaultCodeProposeReq
        {
            MaLoiId = "LOI-NONG-GUONG-TIA",
            TenLoaiSuCo = "Nóng gương hội tụ và lệch tia",
            MoTaDauHieu = "Gương hội tụ nóng > 60C và đường cắt lệch tâm",
            NhomThietBiId = "NHOM-TIEN-CNC",
            PhanHeKyThuat = CmmsConstants.PhanHeKyThuat.CoKhi,
            NguonGocMaLoi = CmmsConstants.NguonGocMaLoi.ThucTeXuong
        });
        Assert.Equal(HttpStatusCode.OK, proposeRes.StatusCode);
        var proposedFault = (await proposeRes.Content.ReadFromJsonAsync<ApiResponse<FaultCodeDetailDto>>())!.Data!;
        Assert.Equal(CmmsConstants.TrangThaiDuyetMaLoi.ChoDuyet, proposedFault.TrangThaiDuyet);

        // Chặn KTV tự phê duyệt (403) và chặn lập báo cáo sự cố dùng mã lỗi ChoDuyet (400)
        var selfApproveRes = await ktvClient.PutAsJsonAsync($"/api/maloi/{proposedFault.MaLoiId}/duyet", new FaultCodeApproveReq
        {
            PheDuyet = true
        });
        Assert.Equal(HttpStatusCode.Forbidden, selfApproveRes.StatusCode);

        // Chặn KTV tạo thẳng mã lỗi chính thức (403) & xác nhận GET /api/maloi không lộ mã ChoDuyet
        var ktvDirectCreateRes = await ktvClient.PostAsJsonAsync("/api/maloi", new FaultCodeProposeReq
        {
            MaLoiId = "LOI-KTV-DIRECT",
            TenLoaiSuCo = "Lỗi KTV thử tạo trực tiếp",
            MoTaDauHieu = "Dấu hiệu thử"
        });
        Assert.Equal(HttpStatusCode.Forbidden, ktvDirectCreateRes.StatusCode);

        var approvedListBefore = await ktvClient.GetFromJsonAsync<ApiResponse<List<FaultCodeDetailDto>>>("/api/maloi");
        Assert.DoesNotContain(approvedListBefore!.Data!, f => f.MaLoiId == proposedFault.MaLoiId);

        // Trưởng BP tạo trực tiếp mã lỗi chuẩn hóa 1 bước -> DaDuyet ngay
        var leadDirectRes = await leadClient.PostAsJsonAsync("/api/maloi", new FaultCodeProposeReq
        {
            MaLoiId = "LOI-LEAD-DIRECT",
            TenLoaiSuCo = "Lỗi cảm biến vị trí bàn máy",
            MoTaDauHieu = "Tín hiệu công tắc hành trình X chập chờn",
            NhomThietBiId = "NHOM-TIEN-CNC",
            PhanHeKyThuat = CmmsConstants.PhanHeKyThuat.Dien,
            NguonGocMaLoi = CmmsConstants.NguonGocMaLoi.ManualNsx
        });
        Assert.Equal(HttpStatusCode.OK, leadDirectRes.StatusCode);
        var leadDirectFault = (await leadDirectRes.Content.ReadFromJsonAsync<ApiResponse<FaultCodeDetailDto>>())!.Data!;
        Assert.Equal(CmmsConstants.TrangThaiDuyetMaLoi.DaDuyet, leadDirectFault.TrangThaiDuyet);
        Assert.Equal("NV002", leadDirectFault.NguoiDuyetId);

        var prematureIncidentReq = new BaoCaoSuCoUpsertReq
        {
            MaLoiChinhThucId = proposedFault.MaLoiId,
            CoDungMay = true,
            ThoiDiemXayRa = factory.Now.AddMinutes(-45),
            ThoiDiemKhoiPhuc = factory.Now.AddMinutes(-5),
            MoTaHuHong = "Kính bảo vệ bám xỉ gây nóng gương và lệch tâm chùm tia",
            NguyenNhanGocRe = "Bụi kim loại bám mặt gương lâu ngày do hở gioăng khí phụ",
            MucDoAnhHuongPhanTram = 100,
            BienPhapKhacPhuc = "Thay kính bảo vệ mới, làm sạch gương bằng cồn y tế và chỉnh lại đồng tâm tia"
        };
        var blockedReportRes = await ktvClient.PostAsJsonAsync($"/api/lenh/{woId}/baocao-suco", prematureIncidentReq);
        Assert.Equal(HttpStatusCode.BadRequest, blockedReportRes.StatusCode);

        // 3. QT-10 Bước 2: Trưởng BP phê duyệt và bổ sung hướng dẫn xử lý nhanh -> DaDuyet
        var leadApproveFault = await leadClient.PutAsJsonAsync($"/api/maloi/{proposedFault.MaLoiId}/duyet", new FaultCodeApproveReq
        {
            PheDuyet = true,
            HuongDanXuLyNhanh = "Kiểm tra kính bảo vệ và căn chỉnh tâm vòi cắt bằng băng dính kiểm",
            BienPhapPhongNguaChuan = "Vệ sinh đầu quang học định kỳ đầu mỗi ca 8 giờ",
            GhiChuDuyet = "Chuẩn hóa theo sổ tay bảo trì"
        });
        Assert.Equal(HttpStatusCode.OK, leadApproveFault.StatusCode);
        var approvedFault = (await leadApproveFault.Content.ReadFromJsonAsync<ApiResponse<FaultCodeDetailDto>>())!.Data!;
        Assert.Equal(CmmsConstants.TrangThaiDuyetMaLoi.DaDuyet, approvedFault.TrangThaiDuyet);

        // Lập báo cáo sự cố thành công sau khi mã lỗi được duyệt
        var okReportRes = await ktvClient.PostAsJsonAsync($"/api/lenh/{woId}/baocao-suco", prematureIncidentReq);
        Assert.Equal(HttpStatusCode.OK, okReportRes.StatusCode);
        var savedReport = (await okReportRes.Content.ReadFromJsonAsync<ApiResponse<BaoCaoSuCoDto>>())!.Data!;

        // 4. QT-11: Trước khi ĐÓNG lệnh, bài viết chưa xuất hiện trong Kho tri thức và không cho gắn tiêu biểu
        var beforeCloseKb = await leadClient.GetFromJsonAsync<ApiResponse<KnowledgeSearchResponseDto>>(
            "/api/trithuc/tim-kiem?keyword=nong+guong+lech+tam");
        Assert.Equal(0, beforeCloseKb!.Data!.TotalMatched);

        var prematureTypicalRes = await leadClient.PutAsJsonAsync(
            $"/api/trithuc/baocao-suco/{savedReport.BaoCaoSuCoId}/tieu-bieu",
            new MarkTypicalLessonReq { LaBaiHocTieuBieu = true });
        Assert.Equal(HttpStatusCode.BadRequest, prematureTypicalRes.StatusCode);

        // Hoàn thành -> Nghiệm thu -> Đóng lệnh
        (await ktvClient.PutAsJsonAsync($"/api/lenh/{woId}/ket-thuc", new KetThucLenhReq())).EnsureSuccessStatusCode();
        (await opClient.PostAsJsonAsync($"/api/lenh/{woId}/nghiem-thu", new NghiemThuLenhReq
        {
            NguoiBanGiaoId = "NV003",
            NguoiKyNhanId = "NV013",
            TinhTrangSauBaoTri = CmmsConstants.TinhTrangSauBaoTri.DatChuan
        })).EnsureSuccessStatusCode();
        (await leadClient.PostAsync($"/api/lenh/{woId}/dong-lenh", null)).EnsureSuccessStatusCode();

        // 5. Sau khi ĐÓNG lệnh:
        //    - Lệnh đóng chưa được rà soát chọn lọc -> CHƯA tự động xuất hiện trong Cơ sở tri thức (/api/trithuc/tim-kiem)
        //    - KTV thường không có quyền mở màn hình rà soát (/api/trithuc/ra-soat-bao-cao -> 403)
        //    - Trưởng bộ phận rà soát thấy ca mới đóng -> Chọn lọc đưa vào Cơ sở tri thức -> KTV tìm được & xuất Excel
        var uncuratedSearchRes = await ktvClient.GetFromJsonAsync<ApiResponse<KnowledgeSearchResponseDto>>(
            "/api/trithuc/tim-kiem?keyword=" + Uri.EscapeDataString("gương bị nóng lệch tâm bụi kim loại"));
        Assert.True(uncuratedSearchRes!.Success);
        Assert.DoesNotContain(uncuratedSearchRes.Data!.Items, x => x.LenhBaoTriId == woId);

        var ktvReviewRes = await ktvClient.GetAsync("/api/trithuc/ra-soat-bao-cao?trangThaiTriThuc=pending");
        Assert.Equal(HttpStatusCode.Forbidden, ktvReviewRes.StatusCode);

        var leadReviewPending = await leadClient.GetFromJsonAsync<ApiResponse<KnowledgeSearchResponseDto>>(
            "/api/trithuc/ra-soat-bao-cao?trangThaiTriThuc=pending&keyword=" + Uri.EscapeDataString("gương bị nóng lệch tâm bụi kim loại"));
        Assert.Contains(leadReviewPending!.Data!.Items, x => x.LenhBaoTriId == woId && !x.LaBaiHocTieuBieu);

        var markTypicalRes = await leadClient.PutAsJsonAsync(
            $"/api/trithuc/baocao-suco/{savedReport.BaoCaoSuCoId}/tieu-bieu",
            new MarkTypicalLessonReq { LaBaiHocTieuBieu = true });
        Assert.Equal(HttpStatusCode.OK, markTypicalRes.StatusCode);

        var kbRes = await ktvClient.GetFromJsonAsync<ApiResponse<KnowledgeSearchResponseDto>>(
            "/api/trithuc/tim-kiem?keyword=" + Uri.EscapeDataString("gương bị nóng lệch tâm bụi kim loại"));
        Assert.True(kbRes!.Success);
        Assert.Contains("guong", kbRes.Data!.ExtractedKeywords);
        Assert.Contains(kbRes.Data.Items, x => x.LenhBaoTriId == woId && x.LaBaiHocTieuBieu && x.MatchScore > 0);

        var leadReviewAfter = await leadClient.GetFromJsonAsync<ApiResponse<KnowledgeSearchResponseDto>>(
            "/api/trithuc/ra-soat-bao-cao?trangThaiTriThuc=pending");
        Assert.DoesNotContain(leadReviewAfter!.Data!.Items, x => x.BaoCaoSuCoId == savedReport.BaoCaoSuCoId);

        var woAfterMark = await leadClient.GetFromJsonAsync<ApiResponse<LenhBaoTriDetailDto>>($"/api/lenh/{woId}");
        Assert.True(woAfterMark!.Data!.BaoCaoSuCo!.LaBaiHocTieuBieu);

        var exportRes = await leadClient.GetAsync("/api/trithuc/export?format=excel");
        Assert.Equal(HttpStatusCode.OK, exportRes.StatusCode);
        var excelBytes = await exportRes.Content.ReadAsByteArrayAsync();
        Assert.True(excelBytes.Length > 100);
        Assert.Equal((byte)'P', excelBytes[0]);
        Assert.Equal((byte)'K', excelBytes[1]);
    }

    [Fact]
    public async Task RowVersionConcurrencyConflict_And_ExceptionHandlingMiddleware_ReturnStructured409Json()
    {
        // A. Kiểm chứng RowVersion Optimistic Concurrency trên 2 DbContext song song dùng chung SQLite
        await using var conn = new SqliteConnection("DataSource=:memory:");
        await conn.OpenAsync();
        var options = new DbContextOptionsBuilder<CmmsDbContext>().UseSqlite(conn).Options;

        await using (var initDb = new CmmsDbContext(options))
        {
            await initDb.Database.EnsureCreatedAsync();
            Fixtures.TestDbContextHandle.Seed(initDb);

            var ycConc = YEU_CAU_BAO_TRI.Create(
                "YC-CONC-01", "TB-CNC-01", "NV013",
                new DateTime(2026, 6, 1, 8, 0, 0),
                "Test đồng thời", null, false, 2,
                new DateTime(2026, 6, 1, 10, 0, 0));
            ycConc.ForceStateForAuditSeed(CmmsConstants.TrangThaiYeuCau.DaPheDuyet);
            initDb.YEU_CAU_BAO_TRI.Add(ycConc);
            initDb.LENH_BAO_TRI.Add(LENH_BAO_TRI.CreateIncident(
                "WO-CONC-01", "TB-CNC-01", "YC-CONC-01", "Nội dung ban đầu", 2,
                new DateTime(2026, 6, 1, 8, 0, 0), new DateTime(2026, 6, 1, 10, 0, 0), "NV002"));
            await initDb.SaveChangesAsync();
        }

        await using var dbA = new CmmsDbContext(options);
        await using var dbB = new CmmsDbContext(options);

        var woA = await dbA.LENH_BAO_TRI.FirstAsync(x => x.LenhBaoTriId == "WO-CONC-01");
        var woB = await dbB.LENH_BAO_TRI.FirstAsync(x => x.LenhBaoTriId == "WO-CONC-01");

        // Phiên A lưu thành công (BumpConcurrencyTokens tăng RowVersion 1 -> 2)
        woA.Reschedule(new DateTime(2026, 6, 1, 8, 30, 0), new DateTime(2026, 6, 1, 10, 30, 0));
        await dbA.SaveChangesAsync();
        Assert.Equal(2, woA.RowVersion);

        // Phiên B đang giữ RowVersion=1 cũ -> SaveChangesAsync phải ném DbUpdateConcurrencyException
        woB.Reschedule(new DateTime(2026, 6, 1, 9, 0, 0), new DateTime(2026, 6, 1, 11, 0, 0));
        var concEx = await Assert.ThrowsAsync<DbUpdateConcurrencyException>(() => dbB.SaveChangesAsync());

        // B. Kiểm chứng ExceptionHandlingMiddleware ánh xạ ngoại lệ chuẩn HTTP JSON
        async Task<(int StatusCode, string Body)> InvokeMiddlewareWithExceptionAsync(Exception thrown)
        {
            var mw = new ExceptionHandlingMiddleware(
                _ => throw thrown,
                NullLogger<ExceptionHandlingMiddleware>.Instance);
            var ctx = new DefaultHttpContext();
            ctx.Request.Path = "/api/test";
            await using var ms = new MemoryStream();
            ctx.Response.Body = ms;
            await mw.InvokeAsync(ctx);
            ms.Position = 0;
            using var reader = new StreamReader(ms);
            return (ctx.Response.StatusCode, await reader.ReadToEndAsync());
        }

        var (st409, body409) = await InvokeMiddlewareWithExceptionAsync(concEx);
        Assert.Equal(StatusCodes.Status409Conflict, st409);
        var parsed409 = JsonSerializer.Deserialize<ApiResponse<object>>(body409, JsonSerializerOptions.Web);
        Assert.NotNull(parsed409);
        Assert.False(parsed409!.Success);
        Assert.Contains("phiên làm việc khác", parsed409.Message);

        var (st400, _) = await InvokeMiddlewareWithExceptionAsync(new ValidationException("Dữ liệu sai"));
        var (st403, _) = await InvokeMiddlewareWithExceptionAsync(new ForbiddenDomainException("Không có quyền"));
        var (st404, _) = await InvokeMiddlewareWithExceptionAsync(new NotFoundDomainException("Không thấy"));
        var (stState409, _) = await InvokeMiddlewareWithExceptionAsync(new InvalidStateTransitionException("Sai trạng thái"));
        var (st422, _) = await InvokeMiddlewareWithExceptionAsync(new BusinessRuleException("Vi phạm quy tắc"));

        Assert.Equal(400, st400);
        Assert.Equal(403, st403);
        Assert.Equal(404, st404);
        Assert.Equal(409, stState409);
        Assert.Equal(422, st422);
    }

    [Fact]
    public async Task FallbackFaultCode_EndToEnd_ReviewCounter_BlockTypical_ReassignUpdatesBc4_AndAuthGuards()
    {
        using var factory = new CmmsWebPortalFactory();
        using var opClient = await CreateAuthenticatedClientAsync(factory, "op.cuong");
        using var leadClient = await CreateAuthenticatedClientAsync(factory, "lead.trong");
        using var ktvClient = await CreateAuthenticatedClientAsync(factory, "ktv.bale");

        // 1. Tạo mã lỗi dự phòng hệ thống LOI-CHUA-PHAN-LOAI (giống seed_data.sql)
        var seedFallback = await leadClient.PostAsJsonAsync("/api/maloi", new FaultCodeProposeReq
        {
            MaLoiId = CmmsConstants.MaLoiHeThong.ChuaPhanLoai,
            TenLoaiSuCo = "Sự cố phát sinh mới (Chưa phân loại)",
            MoTaDauHieu = "Lỗi mới phát sinh tại hiện trường chưa có trong danh mục chuẩn",
            PhanHeKyThuat = CmmsConstants.PhanHeKyThuat.Chung,
            NguonGocMaLoi = CmmsConstants.NguonGocMaLoi.ThucTeXuong
        });
        Assert.Equal(HttpStatusCode.OK, seedFallback.StatusCode);

        // 2. Báo hỏng -> duyệt -> tạo lệnh -> phân công NV003 -> bắt đầu -> lập báo cáo sự cố dùng LOI-CHUA-PHAN-LOAI
        var ycRes = await opClient.PostAsJsonAsync("/api/yeucau", new TaoSuaYeuCauReq
        {
            ThietBiId = "TB-CNC-01",
            MoTaTrieuChung = "Tiếng rít lạ ở bộ kẹp thủy lực mới phát sinh",
            MayDangDung = true,
            MucUuTienDeXuatId = 2
        });
        ycRes.EnsureSuccessStatusCode();
        var ycId = (await ycRes.Content.ReadFromJsonAsync<ApiResponse<YeuCauBaoTriDto>>())!.Data!.YeuCauId;

        (await leadClient.PutAsJsonAsync($"/api/yeucau/{ycId}/duyet", new DuyetYeuCauReq
        {
            LaPheDuyet = true,
            MucUuTienChinhThucId = 2,
            HuongXuLy = CmmsConstants.HuongXuLy.SuaChuaKhanCap
        })).EnsureSuccessStatusCode();

        var woStart = factory.Now.AddMinutes(-30);
        var woEnd = factory.Now.AddHours(2);
        var woRes = await leadClient.PostAsJsonAsync("/api/lenh/tu-yeu-cau", new TaoLenhTuYeuCauReq
        {
            YeuCauId = ycId,
            NoiDungCongViec = "Kiểm tra tiếng rít bộ kẹp thủy lực",
            ThoiGianDuKienBatDau = woStart,
            ThoiGianDuKienKetThuc = woEnd
        });
        woRes.EnsureSuccessStatusCode();
        var woId = (await woRes.Content.ReadFromJsonAsync<ApiResponse<LenhBaoTriDto>>())!.Data!.LenhBaoTriId;

        (await leadClient.PostAsJsonAsync($"/api/lenh/{woId}/phan-cong", new PhanCongKtvReq
        {
            KyThuatVienId = "NV003",
            KhungGioBatDau = woStart,
            KhungGioKetThuc = woEnd,
            VaiTroTrongLenh = CmmsConstants.VaiTroTrongLenh.ThoChinh
        })).EnsureSuccessStatusCode();
        (await ktvClient.PutAsync($"/api/lenh/{woId}/bat-dau", null)).EnsureSuccessStatusCode();

        var reportRes = await ktvClient.PostAsJsonAsync($"/api/lenh/{woId}/baocao-suco", new BaoCaoSuCoUpsertReq
        {
            MaLoiChinhThucId = CmmsConstants.MaLoiHeThong.ChuaPhanLoai,
            CoDungMay = true,
            ThoiDiemXayRa = factory.Now.AddMinutes(-30),
            ThoiDiemKhoiPhuc = factory.Now.AddMinutes(-5),
            MoTaHuHong = "Bộ kẹp thủy lực phát tiếng rít và tụt lực kẹp",
            NguyenNhanGocRe = "Hở van một chiều cấp dầu bộ kẹp phôi",
            MucDoAnhHuongPhanTram = 100,
            BienPhapKhacPhuc = "Thay cụm van một chiều mới và hiệu chỉnh áp kẹp"
        });
        Assert.Equal(HttpStatusCode.OK, reportRes.StatusCode);
        var savedReport = (await reportRes.Content.ReadFromJsonAsync<ApiResponse<BaoCaoSuCoDto>>())!.Data!;

        // 3. Ngay cả trước khi đóng lệnh: Dashboard báo SoBaoCaoChuaPhanLoai = 1 và tab rà soát lọc LOI-CHUA-PHAN-LOAI thấy phiếu này
        var dashBefore = await leadClient.GetFromJsonAsync<ApiResponse<DashboardSummaryDto>>("/api/dashboard/summary");
        Assert.True(dashBefore!.Success);
        Assert.Equal(1, dashBefore.Data!.SoBaoCaoChuaPhanLoai);

        var reviewBeforeClose = await leadClient.GetFromJsonAsync<ApiResponse<KnowledgeSearchResponseDto>>(
            $"/api/trithuc/ra-soat-bao-cao?maLoiId={CmmsConstants.MaLoiHeThong.ChuaPhanLoai}");
        Assert.True(reviewBeforeClose!.Success);
        Assert.Equal(1, reviewBeforeClose.Data!.UnclassifiedCount);
        Assert.Contains(reviewBeforeClose.Data.Items, x => x.BaoCaoSuCoId == savedReport.BaoCaoSuCoId && x.LenhBaoTriId == woId);

        // Hoàn thành -> Nghiệm thu -> Đóng lệnh
        (await ktvClient.PutAsJsonAsync($"/api/lenh/{woId}/ket-thuc", new KetThucLenhReq())).EnsureSuccessStatusCode();
        (await opClient.PostAsJsonAsync($"/api/lenh/{woId}/nghiem-thu", new NghiemThuLenhReq
        {
            NguoiBanGiaoId = "NV003",
            NguoiKyNhanId = "NV013",
            TinhTrangSauBaoTri = CmmsConstants.TinhTrangSauBaoTri.DatChuan
        })).EnsureSuccessStatusCode();
        (await leadClient.PostAsync($"/api/lenh/{woId}/dong-lenh", null)).EnsureSuccessStatusCode();

        // 4. Sau khi đóng lệnh: chặn đưa phiếu mang LOI-CHUA-PHAN-LOAI vào Bài học tiêu biểu (400) & chặn KTV gán lại mã lỗi (403)
        var blockTypicalRes = await leadClient.PutAsJsonAsync(
            $"/api/trithuc/baocao-suco/{savedReport.BaoCaoSuCoId}/tieu-bieu",
            new MarkTypicalLessonReq { LaBaiHocTieuBieu = true });
        Assert.Equal(HttpStatusCode.BadRequest, blockTypicalRes.StatusCode);

        var ktvReassignRes = await ktvClient.PutAsJsonAsync(
            $"/api/trithuc/baocao-suco/{savedReport.BaoCaoSuCoId}/gan-ma-loi",
            new ReassignIncidentFaultCodeReq { MaLoiMoiId = "LOI-RO-RI-DAU" });
        Assert.Equal(HttpStatusCode.Forbidden, ktvReassignRes.StatusCode);

        // 5. Trưởng BP tạo mã lỗi chuẩn hóa mới -> quay lại gán lại mã lỗi cho phiếu -> bộ đếm về 0, BC4 cập nhật đúng, cho đưa vào Cơ sở tri thức
        var createNewFaultRes = await leadClient.PostAsJsonAsync("/api/maloi", new FaultCodeProposeReq
        {
            MaLoiId = "LOI-VAN-KEP-PHOI",
            TenLoaiSuCo = "Hở van một chiều bộ kẹp phôi",
            MoTaDauHieu = "Bộ kẹp thủy lực phát tiếng rít và tụt lực kẹp",
            NhomThietBiId = "NHOM-TIEN-CNC",
            PhanHeKyThuat = CmmsConstants.PhanHeKyThuat.ThuyLuc,
            NguonGocMaLoi = CmmsConstants.NguonGocMaLoi.ThucTeXuong
        });
        Assert.Equal(HttpStatusCode.OK, createNewFaultRes.StatusCode);

        var reassignOkRes = await leadClient.PutAsJsonAsync(
            $"/api/trithuc/baocao-suco/{savedReport.BaoCaoSuCoId}/gan-ma-loi",
            new ReassignIncidentFaultCodeReq
            {
                MaLoiMoiId = "LOI-VAN-KEP-PHOI",
                GhiChu = "Ánh xạ sang mã lỗi mới chuẩn hóa"
            });
        Assert.Equal(HttpStatusCode.OK, reassignOkRes.StatusCode);

        var dashAfter = await leadClient.GetFromJsonAsync<ApiResponse<DashboardSummaryDto>>("/api/dashboard/summary");
        Assert.Equal(0, dashAfter!.Data!.SoBaoCaoChuaPhanLoai);

        var bc4Res = await leadClient.GetFromJsonAsync<ApiResponse<List<Bc4SuCoMaLoiDto>>>(
            $"/api/baocao/bc4?tuNgay={factory.Now.AddDays(-1):yyyy-MM-dd}&denNgay={factory.Now.AddDays(1):yyyy-MM-dd}");
        Assert.True(bc4Res!.Success);
        Assert.Contains(bc4Res.Data!, x => x.MaLoiId == "LOI-VAN-KEP-PHOI" && x.SoLanXayRa == 1);
        Assert.DoesNotContain(bc4Res.Data!, x => x.MaLoiId == CmmsConstants.MaLoiHeThong.ChuaPhanLoai);

        var allowTypicalRes = await leadClient.PutAsJsonAsync(
            $"/api/trithuc/baocao-suco/{savedReport.BaoCaoSuCoId}/tieu-bieu",
            new MarkTypicalLessonReq { LaBaiHocTieuBieu = true });
        Assert.Equal(HttpStatusCode.OK, allowTypicalRes.StatusCode);
    }

    // 5. Regression B1 + B2 + B4 + B6 + B7: Giờ công khi gọi lặp BatDau & bổ sung KTV giữa lệnh, Concurrency 409 không bị nuốt, Dashboard/BC1/BC3 đồng nhất
    [Fact]
    public async Task WorkHours_IdempotentStartAndLateJoinKtv_ConcurrencyBubble_AndDashboardBc3Parity()
    {
        using var h = new CMMS.Backend.Tests.Fixtures.TestDbContextHandle();
        var clock = new CMMS.Backend.Tests.Fixtures.MutableTimeProvider(new DateTime(2026, 12, 10, 8, 0, 0));
        var audit = new CMMS.Backend.Helpers.AuditLogHelper(h.Db, clock);

        // Thêm KTV thứ 2 (NV004) có cùng chuyên môn NHOM-TIEN-CNC, Ca 1
        h.Db.NHAN_VIEN.Add(NHAN_VIEN.Create(
            "NV004", "Phạm Văn Nam", "0900000004", "nam@cmms.vn",
            "BP-BAOTRI", "KTV Cơ khí", chuyenNganh: "Cơ khí", bacTho: "5/7",
            caLamViec: CmmsConstants.CaLamViec.Ca1));
        h.Db.CHUYEN_MON_KTV.Add(CHUYEN_MON_KTV.Create("NV004", "NHOM-TIEN-CNC", "Phụ"));
        await h.Db.SaveChangesAsync();

        var lenhSvc = new CMMS.Backend.Services.Implementations.LenhBaoTriService(h.Db, audit, clock);
        var ycSvc = new CMMS.Backend.Services.Implementations.YeuCauService(
            h.Db,
            new CMMS.Backend.Helpers.FileStorageHelper(new DummyHostEnv(Path.GetTempPath())),
            clock);

        var yc = (await ycSvc.TaoYeuCauAsync(new TaoSuaYeuCauReq
        {
            ThietBiId = "TB-CNC-01",
            MoTaTrieuChung = "Rung trục chính kiểm tra giờ công",
            MayDangDung = true,
            MucUuTienDeXuatId = 2
        }, "NV013")).Data!;
        Assert.True((await ycSvc.DuyetHoacTuChoiAsync(yc.YeuCauId, new DuyetYeuCauReq
        {
            LaPheDuyet = true,
            MucUuTienChinhThucId = 2,
            HuongXuLy = CmmsConstants.HuongXuLy.SuaChuaKhanCap
        }, "NV002")).Success);

        var wo = (await lenhSvc.TaoLenhTuYeuCauAsync(new TaoLenhTuYeuCauReq
        {
            YeuCauId = yc.YeuCauId,
            NoiDungCongViec = "Kiểm tra cân bằng động trục chính",
            ThoiGianDuKienBatDau = new DateTime(2026, 12, 10, 8, 0, 0),
            ThoiGianDuKienKetThuc = new DateTime(2026, 12, 10, 12, 0, 0)
        }, "NV002", 3)).Data!;

        // 08:00: Giao NV003 và bắt đầu
        Assert.True((await lenhSvc.PhanCongKtvAsync(wo.LenhBaoTriId, new PhanCongKtvReq
        {
            KyThuatVienId = "NV003",
            KhungGioBatDau = new DateTime(2026, 12, 10, 8, 0, 0),
            KhungGioKetThuc = new DateTime(2026, 12, 10, 12, 0, 0),
            VaiTroTrongLenh = CmmsConstants.VaiTroTrongLenh.ThoChinh
        }, "NV002")).Success);
        Assert.True((await lenhSvc.BatDauLenhAsync(wo.LenhBaoTriId, "NV003", 4)).Success);

        // 08:30: Gọi lặp BatDauLenhAsync khi lệnh đã DangThucHien (B1) -> không được xóa mốc 08:00
        clock.SetLocalTime(new DateTime(2026, 12, 10, 8, 30, 0));
        Assert.True((await lenhSvc.BatDauLenhAsync(wo.LenhBaoTriId, "NV003", 4)).Success);

        // 09:00: Phân công thêm KTV2 (NV004) khi lệnh đang DangThucHien (B2) -> chốt 1.00h cho NV003 và mở mốc 09:00 cho cả 2
        clock.SetLocalTime(new DateTime(2026, 12, 10, 9, 0, 0));
        Assert.True((await lenhSvc.PhanCongKtvAsync(wo.LenhBaoTriId, new PhanCongKtvReq
        {
            KyThuatVienId = "NV004",
            KhungGioBatDau = new DateTime(2026, 12, 10, 9, 0, 0),
            KhungGioKetThuc = new DateTime(2026, 12, 10, 12, 0, 0),
            VaiTroTrongLenh = CmmsConstants.VaiTroTrongLenh.ThoPhu
        }, "NV002")).Success);

        // 10:00: Hoàn thành -> NV003 phải có đúng 2.00h, NV004 phải có đúng 1.00h (không bị cộng khống từ 08:00)
        clock.SetLocalTime(new DateTime(2026, 12, 10, 10, 0, 0));
        Assert.True((await lenhSvc.KetThucLenhAsync(wo.LenhBaoTriId, new KetThucLenhReq(), "NV003", 4)).Success);

        var detail = (await lenhSvc.GetDetailAsync(wo.LenhBaoTriId)).Data!;
        var pc3 = Assert.Single(detail.PhanCong, x => x.KyThuatVienId == "NV003");
        var pc4 = Assert.Single(detail.PhanCong, x => x.KyThuatVienId == "NV004");
        Assert.Equal(2.00m, pc3.SoGioCongThucTe);
        Assert.Equal(1.00m, pc4.SoGioCongThucTe);
        Assert.Equal(3.00m, detail.TongGioCongThucTe);

        // B6: Báo cáo sự cố trên lệnh DaHuy không được tính vào TongGioDungMayTrongThang của Dashboard
        var ycCancelled = YEU_CAU_BAO_TRI.Create(
            "YC-CANCEL-DT-01", "TB-CNC-01", "NV013", new DateTime(2026, 12, 10, 6, 30, 0),
            "Báo hỏng test lệnh hủy", null, false, 2, new DateTime(2026, 12, 10, 8, 30, 0));
        h.Db.YEU_CAU_BAO_TRI.Add(ycCancelled);
        var cancelledWo = LENH_BAO_TRI.CreateIncident(
            "WO-CANCEL-DT-01", "TB-CNC-01", "YC-CANCEL-DT-01", "Lệnh bị hủy có báo cáo sự cố cũ",
            2, new DateTime(2026, 12, 10, 7, 0, 0), new DateTime(2026, 12, 10, 9, 0, 0), "NV002");
        cancelledWo.ForceStateForAuditSeed(CmmsConstants.TrangThaiLenh.DaHuy);
        h.Db.LENH_BAO_TRI.Add(cancelledWo);
        h.Db.BAO_CAO_SU_CO.Add(BAO_CAO_SU_CO.Create(
            "WO-CANCEL-DT-01", "LOI-QUA-NHIET", true,
            new DateTime(2026, 12, 10, 7, 0, 0), new DateTime(2026, 12, 10, 9, 0, 0),
            "Hỏng thử", "Nguyên nhân thử", 50, "Hủy", "NV003"));
        await h.Db.SaveChangesAsync();

        var dashSvc = new CMMS.Backend.Services.Implementations.DashboardService(h.Db, clock);
        var dashSummary = (await dashSvc.GetSummaryAsync()).Data!;
        Assert.Equal(0, dashSummary.TongGioDungMayTrongThang);

        // B4: Đảm bảo ConcurrencyConflictException từ EfUnitOfWork nổi lên khỏi Service (không bị nuốt thành HTTP 400)
        using var staleCtx = new CmmsDbContext(new DbContextOptionsBuilder<CmmsDbContext>().UseSqlite(h.Connection).Options);
        var stalePart = await staleCtx.PHU_TUNG.FirstAsync(p => p.PhuTungId == "PT-VB-6205");
        var slip = PHIEU_CAP_NHAT_TON_KHO.Create(
            "CNK-CONC-01", CmmsConstants.LoaiCapNhatKho.DieuChinhKiemKe, null,
            clock.GetLocalNow().DateTime.AddMinutes(-5), "NV002", "Test concurrency",
            [new CHI_TIET_CAP_NHAT_TON_KHO { PhuTungId = "PT-VB-6205", SoLuongThayDoi = 1 }]);
        h.Db.PHIEU_CAP_NHAT_TON_KHO.Add(slip);
        await h.Db.SaveChangesAsync();

        // Cập nhật RowVersion trên kết nối h.Db trước khi staleCtx gọi XacNhanCapNhatTonKhoAsync
        await h.Db.Database.ExecuteSqlRawAsync("UPDATE PHU_TUNG SET RowVersion = X'AABBCCDD' WHERE PhuTungId = 'PT-VB-6205'");
        var staleKhoSvc = new CMMS.Backend.Services.Implementations.KhoService(
            staleCtx, new CMMS.Backend.Helpers.AuditLogHelper(staleCtx, clock), clock);
        await Assert.ThrowsAsync<ConcurrencyConflictException>(() =>
            staleKhoSvc.XacNhanCapNhatTonKhoAsync("CNK-CONC-01", true, "NV001", 2));
    }

    // 6. Regression S2 + S3: Chặn leo thang quyền USER_MANAGE -> Admin, chặn khóa Admin cuối cùng, chặn IDOR tải ảnh sự cố của Operator khác
    [Fact]
    public async Task SecurityRegressions_RoleEscalation_LastAdminLock_AndIncidentPhotoIdor_Blocked()
    {
        using var factory = new CmmsWebPortalFactory();
        factory.WithDb(db =>
        {
            var hash = BCrypt.Net.BCrypt.HashPassword("123456");

            // Tạo vai trò 6 chỉ có quyền USER_MANAGE (không có ROLE_MANAGE)
            db.VAI_TRO.Add(VAI_TRO.Create(6, "Nhân sự quản lý tài khoản", "Chỉ có USER_MANAGE"));
            db.VAI_TRO_QUYEN.Add(VAI_TRO_QUYEN.Create(6, MaQuyen.USER_MANAGE));

            db.NHAN_VIEN.AddRange(
                NHAN_VIEN.Create("NV090", "Lê Văn Nhân Sự", "0900000090", "hr@cmms.vn", "BP-QUANLY", "Chuyên viên HR"),
                NHAN_VIEN.Create("NV091", "Nguyễn Văn Vận Hành B", "0900000091", "opb@cmms.vn", "DC-CNC-01", "Công nhân B"));
            db.TAI_KHOAN.AddRange(
                TAI_KHOAN.CreateActive("NV090", "hr.usermgr", hash, 6, factory.Now, "NV020"),
                TAI_KHOAN.CreateActive("NV091", "op.binh", hash, 5, factory.Now, "NV020"));
            db.SaveChanges();
        });

        using var hrClient = await CreateAuthenticatedClientAsync(factory, "hr.usermgr");
        using var opCuongClient = await CreateAuthenticatedClientAsync(factory, "op.cuong");
        using var opBinhClient = await CreateAuthenticatedClientAsync(factory, "op.binh");

        int adminTkId = 0;
        int hrTkId = 0;
        int opBinhTkId = 0;
        factory.WithDb(db =>
        {
            adminTkId = db.TAI_KHOAN.Single(t => t.TenDangNhap == "admin.hung").TaiKhoanId;
            hrTkId = db.TAI_KHOAN.Single(t => t.TenDangNhap == "hr.usermgr").TaiKhoanId;
            opBinhTkId = db.TAI_KHOAN.Single(t => t.TenDangNhap == "op.binh").TaiKhoanId;
        });

        // S2a: USER_MANAGE không được tự gán hoặc gán vai trò Admin (vaiTroId = 1) cho tài khoản khác
        var selfEsc = await hrClient.PutAsJsonAsync($"/api/taikhoan/{hrTkId}/vai-tro", new GanVaiTroReq { VaiTroId = 1 });
        Assert.Equal(HttpStatusCode.BadRequest, selfEsc.StatusCode);

        var otherEsc = await hrClient.PutAsJsonAsync($"/api/taikhoan/{opBinhTkId}/vai-tro", new GanVaiTroReq { VaiTroId = 1 });
        Assert.Equal(HttpStatusCode.BadRequest, otherEsc.StatusCode);

        // S2b: USER_MANAGE không được khóa hoặc chuyển nghỉ việc tài khoản Admin ROLE_MANAGE hoạt động cuối cùng (admin.hung)
        var lockLastAdmin = await hrClient.PutAsJsonAsync($"/api/taikhoan/{adminTkId}/khoa-mo", new KhoaMoTaiKhoanReq { Khoa = true, LyDo = "Thử khóa admin cuối" });
        Assert.Equal(HttpStatusCode.BadRequest, lockLastAdmin.StatusCode);

        var resignLastAdmin = await hrClient.DeleteAsync("/api/nhanvien/NV020");
        Assert.Equal(HttpStatusCode.BadRequest, resignLastAdmin.StatusCode);

        // S3: op.cuong tạo yêu cầu có ảnh -> op.binh bị chặn 403 Forbidden khi tải /api/yeucau/{id}/anh; chính chủ op.cuong tải 200 OK
        var createYc = await opCuongClient.PostAsJsonAsync("/api/yeucau", new TaoSuaYeuCauReq
        {
            ThietBiId = "TB-CNC-01",
            MoTaTrieuChung = "Sự cố có ảnh riêng tư",
            DuongDanAnhSuCo = "/anh-su-co/YC-2026-CM001.jpg",
            MayDangDung = false,
            MucUuTienDeXuatId = 3
        });
        Assert.Equal(HttpStatusCode.OK, createYc.StatusCode);
        var ycId = (await createYc.Content.ReadFromJsonAsync<ApiResponse<YeuCauBaoTriDto>>())!.Data!.YeuCauId;

        Assert.Equal(HttpStatusCode.OK, (await opCuongClient.GetAsync($"/api/yeucau/{ycId}/anh")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await opBinhClient.GetAsync($"/api/yeucau/{ycId}/anh")).StatusCode);
    }

    private sealed class DummyHostEnv(string webRootPath) : Microsoft.AspNetCore.Hosting.IWebHostEnvironment
    {
        public string ApplicationName { get; set; } = "CMMS.Tests";
        public Microsoft.Extensions.FileProviders.IFileProvider WebRootFileProvider { get; set; } = new Microsoft.Extensions.FileProviders.NullFileProvider();
        public string WebRootPath { get; set; } = webRootPath;
        public string EnvironmentName { get; set; } = "Development";
        public string ContentRootPath { get; set; } = webRootPath;
        public Microsoft.Extensions.FileProviders.IFileProvider ContentRootFileProvider { get; set; } = new Microsoft.Extensions.FileProviders.NullFileProvider();
    }
}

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
}

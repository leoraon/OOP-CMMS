using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Security;
using CMMS.Backend.Services.Implementations;
using CMMS.Backend.Tests.Fixtures;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;
using Xunit;

namespace CMMS.Backend.Tests;

public sealed class CmmsWebPortalFactory : WebApplicationFactory<Program>
{
    private readonly SqliteConnection _connection;

    // Cố định đồng hồ lúc 09:00 sáng trong khung Ca 1 để tránh flaky theo giờ chạy máy thật
    public FixedTimeProvider Clock { get; } = new(DateTime.Today.AddHours(9));
    public DateTime Now => Clock.GetLocalNow().DateTime;

    public CmmsWebPortalFactory()
    {
        _connection = new SqliteConnection("DataSource=:memory:");
        _connection.Open();
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.UseSetting("JwtSettings:SecretKey", "CMMS_Web_Integration_Test_Secret_Key_Must_Be_Long_Enough_2026!");
        builder.UseSetting("JwtSettings:Issuer", "CMMS.Backend");
        builder.UseSetting("JwtSettings:Audience", "CMMS.Web");
        builder.UseSetting("JwtSettings:ExpireMinutes", "60");
        builder.UseSetting("NetworkSettings:EnforceHttpsRedirection", "false");

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IDbContextOptionsConfiguration<CmmsDbContext>>();
            services.RemoveAll<DbContextOptions<CmmsDbContext>>();
            services.RemoveAll<CmmsDbContext>();
            services.RemoveAll<TimeProvider>();

            services.AddSingleton<TimeProvider>(Clock);
            services.PostConfigure<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme, opt =>
            {
                opt.TimeProvider = Clock;
                opt.TokenValidationParameters.LifetimeValidator = (notBefore, expires, _, _) =>
                {
                    var utcNow = Clock.GetUtcNow().UtcDateTime;
                    if (notBefore.HasValue && utcNow < notBefore.Value.AddMinutes(-5)) return false;
                    if (expires.HasValue && utcNow > expires.Value.AddMinutes(5)) return false;
                    return true;
                };
            });
            services.AddDbContext<CmmsDbContext>(opt => opt.UseSqlite(_connection));

            using var sp = services.BuildServiceProvider();
            using var scope = sp.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<CmmsDbContext>();
            db.Database.EnsureCreated();
            TestDbContextHandle.Seed(db);

            // Ensure real BCrypt hashes for password "123456" across all 5 demo accounts
            var hash = BCrypt.Net.BCrypt.HashPassword("123456");
            foreach (var acc in db.TAI_KHOAN)
            {
                acc.Unlock();
                acc.UpdatePasswordHash(hash);
            }
            db.SaveChanges();
        });
    }

    public void WithDb(Action<CmmsDbContext> action)
    {
        using var scope = Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<CmmsDbContext>();
        action(db);
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing)
        {
            _connection.Dispose();
        }
    }
}

public class WebPortalAndAuditTests
{
    private static async Task<string> LoginAndGetTokenAsync(
        HttpClient client,
        string username,
        string password = "123456",
        string? forwardedIp = null)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login")
        {
            Content = JsonContent.Create(new { tenDangNhap = username, matKhau = password })
        };
        if (!string.IsNullOrWhiteSpace(forwardedIp))
            req.Headers.Add("X-Forwarded-For", forwardedIp);

        using var res = await client.SendAsync(req);
        res.EnsureSuccessStatusCode();
        using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync());
        return doc.RootElement.GetProperty("data").GetProperty("token").GetString()!;
    }

    [Fact]
    public async Task PublicPortal_And_StaticGuard_ExposeOnlyPublicEquipmentZone_WhileBlockingInternalFiles()
    {
        using var factory = new CmmsWebPortalFactory();
        using var client = factory.CreateClient();

        // 1. Root SPA page renders without authentication
        var rootRes = await client.GetAsync("/");
        Assert.Equal(HttpStatusCode.OK, rootRes.StatusCode);
        var html = await rootRes.Content.ReadAsStringAsync();
        Assert.Contains("<html lang=\"vi\"", html);
        Assert.Contains("CMMS", html);

        // 2. Public equipment image resolves cleanly
        var imgRes = await client.GetAsync("/anh-may/tb-cnc-01.jpg");
        Assert.Equal(HttpStatusCode.OK, imgRes.StatusCode);
        var imgBytes = await imgRes.Content.ReadAsByteArrayAsync();
        Assert.True(imgBytes.Length > 2 && imgBytes[0] == 0xFF && imgBytes[1] == 0xD8);

        // 3. Internal form templates and incident images MUST require authentication (401 JSON)
        var bmRes = await client.GetAsync("/bieu-mau/BM-01_So_Ly_Lich_Thiet_Bi.docx");
        Assert.Equal(HttpStatusCode.Unauthorized, bmRes.StatusCode);
        using (var doc = JsonDocument.Parse(await bmRes.Content.ReadAsStringAsync()))
            Assert.False(doc.RootElement.GetProperty("success").GetBoolean());

        var incRes = await client.GetAsync("/anh-su-co/YC-2026-CM001.jpg");
        Assert.Equal(HttpStatusCode.Unauthorized, incRes.StatusCode);

        // 4. Anonymous /api/public/* endpoints return public catalog + specs without leaking internal data
        var overviewRes = await client.GetAsync("/api/public/overview");
        Assert.Equal(HttpStatusCode.OK, overviewRes.StatusCode);
        using (var doc = JsonDocument.Parse(await overviewRes.Content.ReadAsStringAsync()))
        {
            Assert.True(doc.RootElement.GetProperty("success").GetBoolean());
            Assert.True(doc.RootElement.GetProperty("data").GetProperty("tongSoThietBi").GetInt32() >= 1);
        }

        var filtersRes = await client.GetAsync("/api/public/filters");
        Assert.Equal(HttpStatusCode.OK, filtersRes.StatusCode);

        var listRes = await client.GetAsync("/api/public/thietbi?keyword=TB-CNC-01");
        Assert.Equal(HttpStatusCode.OK, listRes.StatusCode);
        var listJson = await listRes.Content.ReadAsStringAsync();
        Assert.Contains("TB-CNC-01", listJson);

        var detailRes = await client.GetAsync("/api/public/thietbi/TB-CNC-01");
        Assert.Equal(HttpStatusCode.OK, detailRes.StatusCode);
        var detailJson = await detailRes.Content.ReadAsStringAsync();
        Assert.DoesNotContain("lichSuBaoTri", detailJson, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("dinhMucLinhKien", detailJson, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("matKhauHash", detailJson, StringComparison.OrdinalIgnoreCase);

        var pubImgRes = await client.GetAsync("/api/public/thietbi/TB-CNC-01/anh");
        Assert.Equal(HttpStatusCode.OK, pubImgRes.StatusCode);
    }

    [Fact]
    public async Task PublicImageEndpoint_BlocksCrossDirectoryPathLeak()
    {
        using var factory = new CmmsWebPortalFactory();
        factory.WithDb(db =>
        {
            var tb = db.THIET_BI.Single(x => x.ThietBiId == "TB-CNC-01");
            tb.DuongDanAnh = "/bieu-mau/BM-01_So_Ly_Lich_Thiet_Bi.docx";
            db.SaveChanges();
        });

        using var client = factory.CreateClient();
        var res = await client.GetAsync("/api/public/thietbi/TB-CNC-01/anh");
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }

    [Fact]
    public async Task DualNetwork_AuditMiddleware_ClassifiesLanVsInternet_RedactsPasswords_And_GrantsManagerAuditRead()
    {
        using var factory = new CmmsWebPortalFactory();
        using var client = factory.CreateClient();

        // 1. Login via LAN IP
        var adminToken = await LoginAndGetTokenAsync(client, "admin.hung", "123456", "192.168.1.50");

        // 2. Call profile update over simulated Internet IP (no explicit audit inside AuthController profile action -> handled by AutoAuditMiddleware)
        using (var profileReq = new HttpRequestMessage(HttpMethod.Put, "/api/auth/profile")
        {
            Content = JsonContent.Create(new
            {
                hoTen = "Đinh Xuân Hùng Web",
                soDienThoai = "0900000099",
                email = "hung.web@cmms.vn"
            })
        })
        {
            profileReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
            profileReq.Headers.Add("X-Forwarded-For", "203.113.152.88");

            using var profileRes = await client.SendAsync(profileReq);
            Assert.Equal(HttpStatusCode.OK, profileRes.StatusCode);
            Assert.True(profileRes.Headers.TryGetValues("X-CMMS-Network-Source", out var netHdr));
            Assert.Equal("Internet", netHdr.Single());
        }

        // 3. Call password change with secret string -> ensure password text never appears in audit log
        const string newSecret = "UltraSecret_CMMS_987!";
        using (var pwReq = new HttpRequestMessage(HttpMethod.Post, "/api/auth/change-password")
        {
            Content = JsonContent.Create(new { matKhauCu = "123456", matKhauMoi = newSecret })
        })
        {
            pwReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
            pwReq.Headers.Add("X-Forwarded-For", "203.113.152.88");
            using var pwRes = await client.SendAsync(pwReq);
            Assert.Equal(HttpStatusCode.OK, pwRes.StatusCode);
        }

        // Verify in DB directly that Internet IP & source were logged and secret password is redacted/omitted
        factory.WithDb(db =>
        {
            var internetLogs = db.NHAT_KY_HE_THONG
                .Where(x => x.NguonTruyCap == CmmsConstants.NguonTruyCap.Internet && x.DiaChiIP == "203.113.152.88")
                .ToList();
            Assert.NotEmpty(internetLogs);
            Assert.Contains(internetLogs, x => x.LoaiThaoTac == CmmsConstants.LoaiThaoTacLog.CapNhatHoSoCaNhan);
            Assert.All(internetLogs, x =>
            {
                Assert.DoesNotContain(newSecret, x.MoTaChiTiet, StringComparison.Ordinal);
                Assert.DoesNotContain("123456", x.MoTaChiTiet, StringComparison.Ordinal);
            });
        });

        // 4. Factory Manager (REPORT_VIEW_ALL / KPI_MONITOR) can read & filter Internet audit logs and summary
        var managerToken = await LoginAndGetTokenAsync(client, "manager.an", "123456", "10.0.0.15");
        using (var auditReq = new HttpRequestMessage(HttpMethod.Get, "/api/nhatky?nguonTruyCap=Internet"))
        {
            auditReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", managerToken);
            using var auditRes = await client.SendAsync(auditReq);
            Assert.Equal(HttpStatusCode.OK, auditRes.StatusCode);
            var body = await auditRes.Content.ReadAsStringAsync();
            Assert.Contains("203.113.152.88", body);
        }

        using (var sumReq = new HttpRequestMessage(HttpMethod.Get, "/api/nhatky/summary"))
        {
            sumReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", managerToken);
            using var sumRes = await client.SendAsync(sumReq);
            Assert.Equal(HttpStatusCode.OK, sumRes.StatusCode);
            using var sumDoc = JsonDocument.Parse(await sumRes.Content.ReadAsStringAsync());
            Assert.True(sumDoc.RootElement.GetProperty("data").GetProperty("soTruyCapInternet").GetInt32() >= 1);
        }

        // 5. Operator (op.cuong) MUST get 403 Forbidden on audit trail endpoints
        var opToken = await LoginAndGetTokenAsync(client, "op.cuong", "123456", "192.168.1.99");
        using (var opAuditReq = new HttpRequestMessage(HttpMethod.Get, "/api/nhatky/summary"))
        {
            opAuditReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", opToken);
            using var opRes = await client.SendAsync(opAuditReq);
            Assert.Equal(HttpStatusCode.Forbidden, opRes.StatusCode);
        }
    }

    [Theory]
    [InlineData("192.168.1.25", "192.168.1.25", "LAN")]
    [InlineData("10.24.0.8", "10.24.0.8", "LAN")]
    [InlineData("172.16.4.12", "172.16.4.12", "LAN")]
    [InlineData("::ffff:192.168.50.7", "192.168.50.7", "LAN")]
    [InlineData("127.0.0.1", "127.0.0.1", "LAN")]
    [InlineData("203.113.152.44", "203.113.152.44", "Internet")]
    public void ClientNetworkHelper_ClassifiesIpRangesAccurately(string rawForwarded, string expectedIp, string expectedSource)
    {
        var ctx = new DefaultHttpContext();
        ctx.Request.Headers["X-Forwarded-For"] = rawForwarded;

        var (ip, source) = ClientNetworkHelper.Resolve(ctx);

        Assert.Equal(expectedIp, ip);
        Assert.Equal(expectedSource, source);
    }

    [Fact]
    public async Task AuthService_BlockedOrLockedLogin_WritesDangNhapThatBaiAuditLog()
    {
        using var h = new TestDbContextHandle();
        var acc = h.Db.TAI_KHOAN.Single(x => x.TenDangNhap == "op.cuong");
        acc.Lock();
        h.Db.SaveChanges();

        var jwt = new JwtTokenHelper(Options.Create(new JwtSettings
        {
            SecretKey = "CMMS_Test_Secret_Key_Must_Be_At_Least_32_Bytes!",
            Issuer = "CMMS.Backend",
            Audience = "CMMS.Web",
            ExpireMinutes = 60
        }));
        var audit = new AuditLogHelper(h.Db);
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["SeedDefaultPassword"] = "123456"
        }).Build();
        var svc = new AuthService(h.Db, jwt, audit, config);

        var res = await svc.LoginAsync(new CMMS.Shared.DTOs.LoginRequest
        {
            TenDangNhap = "op.cuong",
            MatKhau = "123456"
        });

        Assert.False(res.Success);
        Assert.Contains(h.Db.NHAT_KY_HE_THONG, x =>
            x.LoaiThaoTac == CmmsConstants.LoaiThaoTacLog.DangNhapThatBai &&
            x.DoiTuongTacDong == "op.cuong");
    }

    [Fact]
    public async Task ThietBiHistory_IncludesReplacedParts_And_KhoRejectsOverdraftOnClosedWorkOrder()
    {
        using var factory = new CmmsWebPortalFactory();
        const string closedWoId = "LBT-TEST-HIST-01";
        const string issuedVoucherId = "PX-TEST-HIST-01";
        const string closedOverdraftWoId = "LBT-TEST-CLOSED-02";
        const string closedOverdraftVoucherId = "PX-TEST-CLOSED-02";

        factory.WithDb(db =>
        {
            var prio = db.CAU_HINH_MUC_UU_TIEN.FirstOrDefault();
            if (prio is null)
            {
                prio = CAU_HINH_MUC_UU_TIEN.Create(1, "Trung bình", 2, "#D97706", 240);
                db.CAU_HINH_MUC_UU_TIEN.Add(prio);
                db.SaveChanges();
            }

            var refNow = factory.Now;
            db.YEU_CAU_BAO_TRI.AddRange(
                new YEU_CAU_BAO_TRI
                {
                    YeuCauId = "YC-TEST-HIST-01",
                    ThietBiId = "TB-CNC-01",
                    NguoiBaoId = "NV013",
                    ThoiDiemGui = refNow.AddHours(-4),
                    MoTaTrieuChung = "Hỏng vòng bi",
                    MayDangDung = true,
                    MucUuTienDeXuatId = prio.MucUuTienId,
                    HanPhanHoi = refNow.AddHours(-3),
                    TrangThaiYeuCau = CmmsConstants.TrangThaiYeuCau.HoanThanh
                },
                new YEU_CAU_BAO_TRI
                {
                    YeuCauId = "YC-TEST-CLOSED-02",
                    ThietBiId = "TB-CNC-01",
                    NguoiBaoId = "NV013",
                    ThoiDiemGui = refNow.AddHours(-6),
                    MoTaTrieuChung = "Yêu cầu test đóng",
                    MayDangDung = false,
                    MucUuTienDeXuatId = prio.MucUuTienId,
                    HanPhanHoi = refNow.AddHours(-4),
                    TrangThaiYeuCau = CmmsConstants.TrangThaiYeuCau.HoanThanh
                });

            var histWo = LENH_BAO_TRI.CreateIncident(
                closedWoId,
                "TB-CNC-01",
                "YC-TEST-HIST-01",
                "Thay vòng bi trục chính CNC",
                prio.MucUuTienId,
                refNow.AddHours(-3),
                refNow.AddHours(-1),
                "NV002");
            histWo.ForceStateForAuditSeed(
                CmmsConstants.TrangThaiLenh.DaDong,
                thoiDiemBatDau: refNow.AddHours(-3),
                thoiDiemKetThuc: refNow.AddHours(-1),
                tinhTrangSauBaoTri: CmmsConstants.TinhTrangSauBaoTri.DatChuan,
                nguoiDuyetDongId: "NV002");
            db.LENH_BAO_TRI.Add(histWo);

            db.PHIEU_DU_TRU_XUAT_DUNG.Add(new PHIEU_DU_TRU_XUAT_DUNG
            {
                PhieuXuatId = issuedVoucherId,
                LenhBaoTriId = closedWoId,
                NguoiLapDuTruId = "NV002",
                ThoiDiemLap = refNow.AddHours(-3),
                NguoiKhaiBaoId = "NV003",
                ThoiDiemKhaiBao = refNow.AddHours(-2),
                NguoiXacNhanXuatId = "NV002",
                ThoiDiemXacNhan = refNow.AddHours(-1),
                TrangThaiPhieu = CmmsConstants.TrangThaiPhieuXuat.DaXacNhanTruTon
            });

            db.CHI_TIET_PHIEU_XUAT.Add(new CHI_TIET_PHIEU_XUAT
            {
                PhieuXuatId = issuedVoucherId,
                PhuTungId = "PT-VB-6205",
                SoLuongDuTru = 2,
                SoLuongThucDung = 2
            });

            var overdraftWo = LENH_BAO_TRI.CreateIncident(
                closedOverdraftWoId,
                "TB-CNC-01",
                "YC-TEST-CLOSED-02",
                "Lệnh đã đóng để test chặn duyệt vượt",
                prio.MucUuTienId,
                refNow.AddHours(-5),
                refNow.AddHours(-4),
                "NV002");
            overdraftWo.ForceStateForAuditSeed(CmmsConstants.TrangThaiLenh.DaDong);
            db.LENH_BAO_TRI.Add(overdraftWo);

            db.PHIEU_DU_TRU_XUAT_DUNG.Add(new PHIEU_DU_TRU_XUAT_DUNG
            {
                PhieuXuatId = closedOverdraftVoucherId,
                LenhBaoTriId = closedOverdraftWoId,
                NguoiLapDuTruId = "NV002",
                ThoiDiemLap = refNow.AddHours(-5),
                TrangThaiPhieu = CmmsConstants.TrangThaiPhieuXuat.ChoDuyetVuotDuTru
            });

            db.SaveChanges();
        });

        using var client = factory.CreateClient();
        var leadToken = await LoginAndGetTokenAsync(client, "lead.trong", "123456", "192.168.1.30");

        // 1. Equipment history returns replaced spare parts
        using (var histReq = new HttpRequestMessage(HttpMethod.Get, "/api/thietbi/TB-CNC-01/lich-su"))
        {
            histReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", leadToken);
            using var histRes = await client.SendAsync(histReq);
            Assert.Equal(HttpStatusCode.OK, histRes.StatusCode);
            var histJson = await histRes.Content.ReadAsStringAsync();
            Assert.Contains("phuTungDaThay", histJson);
            using var histDoc = JsonDocument.Parse(histJson);
            var parts = histDoc.RootElement.GetProperty("data")[0]
                .GetProperty("phuTungDaThay")
                .EnumerateArray()
                .Select(x => x.GetString())
                .ToList();
            Assert.Contains("Vòng bi NSK 6205 (2 Cái)", parts);
        }

        // 2. Overdraft approval requires STOCK_ADJUST_APPROVE (lead gets 403, manager gets 400 on closed WO)
        using (var leadOverReq = new HttpRequestMessage(HttpMethod.Put, $"/api/phieuxuat/{closedOverdraftVoucherId}/duyet-vuot")
        {
            Content = JsonContent.Create(new { laPheDuyet = true, ghiChu = "Trưởng BP thử duyệt vượt" })
        })
        {
            leadOverReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", leadToken);
            using var leadOverRes = await client.SendAsync(leadOverReq);
            Assert.Equal(HttpStatusCode.Forbidden, leadOverRes.StatusCode);
        }

        var managerToken = await LoginAndGetTokenAsync(client, "manager.an", "123456", "192.168.1.31");
        using (var overReq = new HttpRequestMessage(HttpMethod.Put, $"/api/phieuxuat/{closedOverdraftVoucherId}/duyet-vuot")
        {
            Content = JsonContent.Create(new { laPheDuyet = true, ghiChu = "Thử duyệt vượt trên lệnh đã đóng" })
        })
        {
            overReq.Headers.Authorization = new AuthenticationHeaderValue("Bearer", managerToken);
            using var overRes = await client.SendAsync(overReq);
            Assert.Equal(HttpStatusCode.BadRequest, overRes.StatusCode);
        }
    }

    [Theory]
    [InlineData(typeof(THIET_BI), nameof(THIET_BI.NgayDuaVaoSuDung))]
    [InlineData(typeof(KE_HOACH_BAO_TRI), nameof(KE_HOACH_BAO_TRI.NgayBatDauApDung))]
    [InlineData(typeof(KE_HOACH_BAO_TRI), nameof(KE_HOACH_BAO_TRI.NgayHoanThanhGanNhat))]
    [InlineData(typeof(KE_HOACH_BAO_TRI), nameof(KE_HOACH_BAO_TRI.NgayDenHanTiepTheo))]
    public void CmmsDbContext_ConfiguresDateOnlyToDateTimeConverter_ForMySqlCompatibility(Type entityType, string propertyName)
    {
        using var h = new TestDbContextHandle();
        var entity = h.Db.Model.FindEntityType(entityType);
        Assert.NotNull(entity);

        var prop = entity!.FindProperty(propertyName);
        Assert.NotNull(prop);

        var converter = prop!.GetValueConverter();
        Assert.NotNull(converter);
        Assert.Equal(typeof(DateTime), converter!.ProviderClrType);
        Assert.Equal(new DateOnly(2023, 1, 15), converter.ConvertFromProvider(new DateTime(2023, 1, 15)));
        Assert.Equal("date", prop.GetColumnType());
    }

    [Fact]
    public async Task Rbac_AssignedActor_And_DataScope_EnforceStrictBoundaries_AcrossAllFiveRoles()
    {
        using var factory = new CmmsWebPortalFactory();

        // Thêm KTV thứ 2 (NV004 - ktv.nam) để kiểm tra chặn KTV chưa được phân công thao tác / xem lệnh của KTV khác
        factory.WithDb(db =>
        {
            var hash = BCrypt.Net.BCrypt.HashPassword("123456");
            db.NHAN_VIEN.Add(NHAN_VIEN.Create(
                "NV004", "Phạm Văn Nam", "0900000004", "nam@cmms.vn",
                "BP-BAOTRI", "KTV Cơ khí", chuyenNganh: "Cơ khí", bacTho: "5/7",
                caLamViec: "Ca 1", trangThaiSanSang: "SanSang", trangThai: "DangLamViec"));
            db.TAI_KHOAN.Add(TAI_KHOAN.CreateActive("NV004", "ktv.nam", hash, 4, factory.Now, "NV020"));
            db.CHUYEN_MON_KTV.Add(CHUYEN_MON_KTV.Create("NV004", "NHOM-TIEN-CNC", "Phụ"));
            db.SaveChanges();
        });

        HttpClient CreateRoleClient(string token)
        {
            var c = factory.CreateClient();
            c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
            return c;
        }

        using var authClient = factory.CreateClient();
        var adminToken = await LoginAndGetTokenAsync(authClient, "admin.hung");
        var managerToken = await LoginAndGetTokenAsync(authClient, "manager.an");
        var leadToken = await LoginAndGetTokenAsync(authClient, "lead.trong");
        var ktvAssignedToken = await LoginAndGetTokenAsync(authClient, "ktv.bale");
        var ktvOtherToken = await LoginAndGetTokenAsync(authClient, "ktv.nam");
        var opToken = await LoginAndGetTokenAsync(authClient, "op.cuong");

        using var adminClient = CreateRoleClient(adminToken);
        using var managerClient = CreateRoleClient(managerToken);
        using var leadClient = CreateRoleClient(leadToken);
        using var ktvAssignedClient = CreateRoleClient(ktvAssignedToken);
        using var ktvOtherClient = CreateRoleClient(ktvOtherToken);
        using var opClient = CreateRoleClient(opToken);

        // 1. Quản trị hệ thống (VaiTroId = 1): Quản lý tài khoản/vai trò/biểu mẫu/nhật ký/sao lưu OK, nhưng bị chặn 403 trên nghiệp vụ bảo trì/thiết bị/kho
        Assert.Equal(HttpStatusCode.OK, (await adminClient.GetAsync("/api/taikhoan")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await adminClient.GetAsync("/api/vaitro")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await adminClient.GetAsync("/api/nhatky")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await adminClient.GetAsync("/api/thietbi")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await adminClient.GetAsync("/api/lenh")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await adminClient.GetAsync("/api/yeucau")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await adminClient.GetAsync("/api/phutung")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await adminClient.GetAsync("/api/baocao/bc1")).StatusCode);

        // 2. Người dùng thiết bị (VaiTroId = 5): Xem thiết bị & gửi yêu cầu báo hỏng OK; bị chặn 403 ở kho, quản trị, báo cáo
        Assert.Equal(HttpStatusCode.OK, (await opClient.GetAsync("/api/thietbi")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await opClient.GetAsync("/api/phutung")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await opClient.GetAsync("/api/phieuxuat")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await opClient.GetAsync("/api/baocao/bc1")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await opClient.GetAsync("/api/taikhoan")).StatusCode);

        var createYcRes = await opClient.PostAsJsonAsync("/api/yeucau", new TaoSuaYeuCauReq
        {
            ThietBiId = "TB-CNC-01",
            MoTaTrieuChung = "Trục chính kêu bất thường khi chạy tốc độ cao",
            MayDangDung = true,
            MucUuTienDeXuatId = 2
        });
        Assert.Equal(HttpStatusCode.OK, createYcRes.StatusCode);
        var ycId = (await createYcRes.Content.ReadFromJsonAsync<ApiResponse<YeuCauBaoTriDto>>())!.Data!.YeuCauId;

        // Kỹ thuật viên bị chặn 403 khi xem danh sách yêu cầu hoặc phê duyệt yêu cầu
        Assert.Equal(HttpStatusCode.Forbidden, (await ktvAssignedClient.GetAsync("/api/yeucau")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await ktvAssignedClient.PutAsJsonAsync($"/api/yeucau/{ycId}/duyet", new DuyetYeuCauReq
        {
            LaPheDuyet = true,
            MucUuTienChinhThucId = 2,
            HuongXuLy = CmmsConstants.HuongXuLy.SuaChuaKhanCap
        })).StatusCode);

        // 3. Trưởng bộ phận bảo trì (VaiTroId = 3): Duyệt yêu cầu, tạo lệnh, dự trù vật tư, phân công KTV OK
        var approveYcRes = await leadClient.PutAsJsonAsync($"/api/yeucau/{ycId}/duyet", new DuyetYeuCauReq
        {
            LaPheDuyet = true,
            MaLoiId = "LOI-QUA-NHIET",
            MucUuTienChinhThucId = 2,
            HuongXuLy = CmmsConstants.HuongXuLy.SuaChuaKhanCap,
            NhanDinhNguyenNhanSoBo = "Kiểm tra cụm vòng bi trục chính"
        });
        Assert.Equal(HttpStatusCode.OK, approveYcRes.StatusCode);

        var startWindow = DateTime.Today.AddHours(8);
        var endWindow = startWindow.AddHours(2);
        var createWoRes = await leadClient.PostAsJsonAsync("/api/lenh/tu-yeu-cau", new TaoLenhTuYeuCauReq
        {
            YeuCauId = ycId,
            NoiDungCongViec = "Thay thế vòng bi và kiểm tra nhiệt độ trục chính",
            ThoiGianDuKienBatDau = startWindow,
            ThoiGianDuKienKetThuc = endWindow
        });
        Assert.Equal(HttpStatusCode.OK, createWoRes.StatusCode);
        var woId = (await createWoRes.Content.ReadFromJsonAsync<ApiResponse<LenhBaoTriDto>>())!.Data!.LenhBaoTriId;

        // Trưởng BP (lead.trong) KHÔNG ĐƯỢC tạo phiếu dự trù vật tư -> 403 Forbidden
        var leadCreatePxRes = await leadClient.PostAsJsonAsync("/api/phieuxuat/du-tru", new TaoPhieuDuTruReq
        {
            LenhBaoTriId = woId,
            ChiTiet = [new() { PhuTungId = "PT-VB-6205", SoLuongDuTru = 1 }]
        });
        Assert.Equal(HttpStatusCode.Forbidden, leadCreatePxRes.StatusCode);

        // 4. Khi chưa phân công KTV: KTV (kể cả có quyền WO_EXECUTE) gọi bat-dau hoặc tạo phiếu dự trù phải bị từ chối (400 BadRequest)
        var startBeforeAssign = await ktvAssignedClient.PutAsync($"/api/lenh/{woId}/bat-dau", null);
        Assert.Equal(HttpStatusCode.BadRequest, startBeforeAssign.StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await ktvAssignedClient.PostAsJsonAsync("/api/phieuxuat/du-tru", new TaoPhieuDuTruReq
        {
            LenhBaoTriId = woId,
            ChiTiet = [new() { PhuTungId = "PT-VB-6205", SoLuongDuTru = 1 }]
        })).StatusCode);

        // Trưởng BP phân công cho NV003 (ktv.bale)
        var assignRes = await leadClient.PostAsJsonAsync($"/api/lenh/{woId}/phan-cong", new PhanCongKtvReq
        {
            KyThuatVienId = "NV003",
            KhungGioBatDau = startWindow,
            KhungGioKetThuc = endWindow,
            VaiTroTrongLenh = CmmsConstants.VaiTroTrongLenh.ThoChinh
        });
        Assert.Equal(HttpStatusCode.OK, assignRes.StatusCode);

        // Sau khi được phân công, KTV NV003 lập phiếu dự trù vật tư -> 200 OK
        var createPxRes = await ktvAssignedClient.PostAsJsonAsync("/api/phieuxuat/du-tru", new TaoPhieuDuTruReq
        {
            LenhBaoTriId = woId,
            ChiTiet = [new() { PhuTungId = "PT-VB-6205", SoLuongDuTru = 1 }]
        });
        Assert.Equal(HttpStatusCode.OK, createPxRes.StatusCode);
        var pxId = (await createPxRes.Content.ReadFromJsonAsync<ApiResponse<PhieuDuTruXuatDto>>())!.Data!.PhieuXuatId;

        // 5. Trưởng BP (lead.trong) và Quản lý nhà máy (manager.an) KHÔNG ĐƯỢC gọi bat-dau, tam-dung, tiep-tuc, ket-thuc, baocao-suco, khai-bao, nghiem-thu -> 403 Forbidden
        Assert.Equal(HttpStatusCode.Forbidden, (await leadClient.PutAsync($"/api/lenh/{woId}/bat-dau", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await managerClient.PutAsync($"/api/lenh/{woId}/bat-dau", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await opClient.PutAsync($"/api/lenh/{woId}/bat-dau", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await leadClient.PostAsJsonAsync($"/api/lenh/{woId}/baocao-suco", new BaoCaoSuCoUpsertReq
        {
            MaLoiChinhThucId = "LOI-QUA-NHIET",
            CoDungMay = false,
            MoTaHuHong = "Hỏng bi",
            NguyenNhanGocRe = "Mòn",
            BienPhapKhacPhuc = "Thay"
        })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await leadClient.PutAsJsonAsync($"/api/phieuxuat/{pxId}/khai-bao", new KhaiBaoThucDungReq
        {
            ChiTiet = [new() { PhuTungId = "PT-VB-6205", SoLuongThucDung = 1 }]
        })).StatusCode);

        // 6. KTV khác KHÔNG được phân công (ktv.nam - NV004):
        // - Gọi GET /api/lenh chỉ thấy danh sách rỗng (không thấy lệnh của NV003 kể cả truyền ?ktvId=NV003)
        // - Gọi GET /api/lenh/{woId} bị chặn 403 Forbidden
        // - Gọi PUT /api/lenh/{woId}/bat-dau, baocao-suco, khai-bao bị chặn 400 BadRequest
        var otherKtvList = await ktvOtherClient.GetFromJsonAsync<ApiResponse<List<LenhBaoTriDto>>>($"/api/lenh?ktvId=NV003");
        Assert.NotNull(otherKtvList);
        Assert.DoesNotContain(otherKtvList!.Data!, x => x.LenhBaoTriId == woId);

        Assert.Equal(HttpStatusCode.Forbidden, (await ktvOtherClient.GetAsync($"/api/lenh/{woId}")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await ktvOtherClient.PutAsync($"/api/lenh/{woId}/bat-dau", null)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await ktvOtherClient.PostAsJsonAsync($"/api/lenh/{woId}/baocao-suco", new BaoCaoSuCoUpsertReq
        {
            MaLoiChinhThucId = "LOI-QUA-NHIET",
            CoDungMay = false,
            MoTaHuHong = "Hỏng",
            NguyenNhanGocRe = "Mòn",
            BienPhapKhacPhuc = "Thay"
        })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await ktvOtherClient.PutAsJsonAsync($"/api/phieuxuat/{pxId}/khai-bao", new KhaiBaoThucDungReq
        {
            ChiTiet = [new() { PhuTungId = "PT-VB-6205", SoLuongThucDung = 1 }]
        })).StatusCode);

        // 7. KTV được phân công (ktv.bale - NV003):
        // - Bắt đầu -> Tạm dừng (chặn KTV khác tạm dừng/tiếp tục) -> Tiếp tục -> Khai báo thực dùng vượt dự trù -> Lập báo cáo sự cố -> Hoàn thành
        Assert.Equal(HttpStatusCode.OK, (await ktvAssignedClient.PutAsync($"/api/lenh/{woId}/bat-dau", null)).StatusCode);

        Assert.Equal(HttpStatusCode.BadRequest, (await ktvOtherClient.PutAsJsonAsync($"/api/lenh/{woId}/tam-dung", new TamDungLenhReq { LyDoTamDung = "KTV khác phá" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await ktvAssignedClient.PutAsJsonAsync($"/api/lenh/{woId}/tam-dung", new TamDungLenhReq { LyDoTamDung = "Chờ dụng cụ cảo vòng bi" })).StatusCode);

        Assert.Equal(HttpStatusCode.BadRequest, (await ktvOtherClient.PutAsync($"/api/lenh/{woId}/tiep-tuc", null)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await ktvAssignedClient.PutAsync($"/api/lenh/{woId}/tiep-tuc", null)).StatusCode);

        // KTV NV003 khai báo thực dùng vượt dự trù (2 > 1) -> chuyển sang ChoDuyetVuotDuTru
        var declareRes = await ktvAssignedClient.PutAsJsonAsync($"/api/phieuxuat/{pxId}/khai-bao", new KhaiBaoThucDungReq
        {
            ChiTiet = [new() { PhuTungId = "PT-VB-6205", SoLuongThucDung = 2, GhiChuGiaiTrinh = "Thay cả cặp vòng bi trước và sau" }]
        });
        Assert.Equal(HttpStatusCode.OK, declareRes.StatusCode);

        // Trưởng BP (lead.trong) thử duyệt vượt dự trù -> bị chặn 403 vì không có quyền STOCK_ADJUST_APPROVE
        Assert.Equal(HttpStatusCode.Forbidden, (await leadClient.PutAsJsonAsync($"/api/phieuxuat/{pxId}/duyet-vuot", new DuyetVuotDuTruReq { LaPheDuyet = true })).StatusCode);

        // Quản lý nhà máy (manager.an - có quyền STOCK_ADJUST_APPROVE) duyệt vượt dự trù -> 200 OK
        Assert.Equal(HttpStatusCode.OK, (await managerClient.PutAsJsonAsync($"/api/phieuxuat/{pxId}/duyet-vuot", new DuyetVuotDuTruReq { LaPheDuyet = true })).StatusCode);

        // Trước khi KTV hoàn thành lệnh, Trưởng BP thử xác nhận xuất dùng trừ tồn kho -> bị chặn 400 BadRequest
        Assert.Equal(HttpStatusCode.BadRequest, (await leadClient.PutAsync($"/api/phieuxuat/{pxId}/xac-nhan-xuat", null)).StatusCode);

        // KTV NV003 lưu báo cáo sự cố và kết thúc lệnh
        var nowRef1 = factory.Now;
        Assert.Equal(HttpStatusCode.OK, (await ktvAssignedClient.PostAsJsonAsync($"/api/lenh/{woId}/baocao-suco", new BaoCaoSuCoUpsertReq
        {
            MaLoiChinhThucId = "LOI-QUA-NHIET",
            CoDungMay = true,
            ThoiDiemXayRa = nowRef1.AddHours(-2),
            ThoiDiemKhoiPhuc = nowRef1.AddMinutes(-5),
            MoTaHuHong = "Rỗ bề mặt vòng bi trục chính",
            NguyenNhanGocRe = "Mỏi vật liệu sau chu kỳ vận hành",
            MucDoAnhHuongPhanTram = 100,
            BienPhapKhacPhuc = "Thay cặp vòng bi NSK 6205 mới và cân chỉnh đồng tâm"
        })).StatusCode);

        Assert.Equal(HttpStatusCode.BadRequest, (await ktvOtherClient.PutAsJsonAsync($"/api/lenh/{woId}/ket-thuc", new KetThucLenhReq())).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await ktvAssignedClient.PutAsJsonAsync($"/api/lenh/{woId}/ket-thuc", new KetThucLenhReq())).StatusCode);

        // Sau khi KTV hoàn thành lệnh, Trưởng BP xác nhận xuất dùng trừ tồn kho -> 200 OK
        Assert.Equal(HttpStatusCode.OK, (await leadClient.PutAsync($"/api/phieuxuat/{pxId}/xac-nhan-xuat", null)).StatusCode);

        // 8. Nghiệm thu bàn giao (BM-06):
        // - KTV gọi /nghiem-thu bị chặn 403 Forbidden
        // - Người dùng thiết bị (op.cuong - NV013) giả mạo NguoiKyNhanId người khác hoặc chọn NguoiBanGiaoId không phải KTV của lệnh bị chặn 400 BadRequest
        // - Người dùng thiết bị (hoặc Trưởng BP điều phối) ký nghiệm thu đúng thông tin -> 200 OK
        var validAcceptanceReq = new NghiemThuLenhReq
        {
            NguoiBanGiaoId = "NV003",
            NguoiKyNhanId = "NV013",
            TinhTrangSauBaoTri = CmmsConstants.TinhTrangSauBaoTri.DatChuan,
            NhanXetNghiemThu = "Máy chạy êm, nhiệt độ ổn định"
        };
        Assert.Equal(HttpStatusCode.Forbidden, (await ktvAssignedClient.PostAsJsonAsync($"/api/lenh/{woId}/nghiem-thu", validAcceptanceReq)).StatusCode);

        Assert.Equal(HttpStatusCode.BadRequest, (await opClient.PostAsJsonAsync($"/api/lenh/{woId}/nghiem-thu", new NghiemThuLenhReq
        {
            NguoiBanGiaoId = "NV003",
            NguoiKyNhanId = "NV002", // Giả mạo ID người ký nhận khác với tài khoản đăng nhập NV013
            TinhTrangSauBaoTri = CmmsConstants.TinhTrangSauBaoTri.DatChuan
        })).StatusCode);

        Assert.Equal(HttpStatusCode.BadRequest, (await opClient.PostAsJsonAsync($"/api/lenh/{woId}/nghiem-thu", new NghiemThuLenhReq
        {
            NguoiBanGiaoId = "NV004", // KTV không được phân công vào lệnh
            NguoiKyNhanId = "NV013",
            TinhTrangSauBaoTri = CmmsConstants.TinhTrangSauBaoTri.DatChuan
        })).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await opClient.PostAsJsonAsync($"/api/lenh/{woId}/nghiem-thu", validAcceptanceReq)).StatusCode);

        // 9. Đóng lệnh:
        // - KTV và Người dùng thiết bị bị chặn 403 Forbidden
        // - Trưởng BP phê duyệt đóng lệnh -> 200 OK
        Assert.Equal(HttpStatusCode.Forbidden, (await ktvAssignedClient.PostAsync($"/api/lenh/{woId}/dong-lenh", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await opClient.PostAsync($"/api/lenh/{woId}/dong-lenh", null)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await leadClient.PostAsync($"/api/lenh/{woId}/dong-lenh", null)).StatusCode);
    }

    [Fact]
    public async Task ClosedLoopLifecycle_NullPreliminaryFault_KtvFinalFault_LeadAcceptanceClose_MachineRecovery_And_Bc1ToBc7Reports()
    {
        using var factory = new CmmsWebPortalFactory();

        HttpClient CreateRoleClient(string token)
        {
            var c = factory.CreateClient();
            c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
            return c;
        }

        using var authClient = factory.CreateClient();
        var opToken = await LoginAndGetTokenAsync(authClient, "op.cuong");
        var leadToken = await LoginAndGetTokenAsync(authClient, "lead.trong");
        var ktvToken = await LoginAndGetTokenAsync(authClient, "ktv.bale");
        var managerToken = await LoginAndGetTokenAsync(authClient, "manager.an");

        using var opClient = CreateRoleClient(opToken);
        using var leadClient = CreateRoleClient(leadToken);
        using var ktvClient = CreateRoleClient(ktvToken);
        using var managerClient = CreateRoleClient(managerToken);

        // Bước 1: Công nhân (op.cuong - NV013) gửi phiếu báo hỏng dừng máy cho TB-CNC-01
        var createYcRes = await opClient.PostAsJsonAsync("/api/yeucau", new TaoSuaYeuCauReq
        {
            ThietBiId = "TB-CNC-01",
            MoTaTrieuChung = "Máy phát tiếng gõ cơ khí và dừng trục chính đột ngột, chưa rõ nguyên nhân",
            MayDangDung = true,
            MucUuTienDeXuatId = 1
        });
        Assert.Equal(HttpStatusCode.OK, createYcRes.StatusCode);
        var ycDto = (await createYcRes.Content.ReadFromJsonAsync<ApiResponse<YeuCauBaoTriDto>>())!.Data!;
        Assert.Equal(CmmsConstants.TrangThaiYeuCau.ChoTiepNhan, ycDto.TrangThaiYeuCau);

        // Kiểm tra thiết bị TB-CNC-01 tự động chuyển sang DungDoSuCo
        var tbAfterReport = (await opClient.GetFromJsonAsync<ApiResponse<PhieuLyLichThietBiDto>>("/api/thietbi/TB-CNC-01/ly-lich"))!.Data!;
        Assert.Equal(CmmsConstants.TrangThaiThietBi.DungDoSuCo, tbAfterReport.ThongTinChung.TrangThaiVanHanh);

        // Bước 2: Trưởng BP bảo trì (lead.trong - NV002) phê duyệt yêu cầu và ĐỂ TRỐNG mã lỗi sơ bộ (MaLoiId = null)
        var approveYcRes = await leadClient.PutAsJsonAsync($"/api/yeucau/{ycDto.YeuCauId}/duyet", new DuyetYeuCauReq
        {
            LaPheDuyet = true,
            MaLoiId = null, // Để trống mã lỗi sơ bộ chờ KTV kiểm tra thực tế
            MucUuTienChinhThucId = 1,
            HuongXuLy = CmmsConstants.HuongXuLy.SuaChuaKhanCap,
            NhanDinhNguyenNhanSoBo = "Chưa xác định mã lỗi sơ bộ, giao KTV tháo cụm trục chính kiểm tra"
        });
        Assert.Equal(HttpStatusCode.OK, approveYcRes.StatusCode);
        var approvedYc = (await approveYcRes.Content.ReadFromJsonAsync<ApiResponse<YeuCauBaoTriDto>>())!.Data!;
        Assert.Equal(CmmsConstants.TrangThaiYeuCau.DaPheDuyet, approvedYc.TrangThaiYeuCau);
        Assert.Null(approvedYc.MaLoiId);

        // Bước 3: Trưởng BP khởi tạo lệnh sửa chữa, phân công KTV (NV003 - Ca 1: 08:00 - 10:00) & lập phiếu dự trù vật tư (2 vòng bi PT-VB-6205)
        var planStart = DateTime.Today.AddHours(8);
        var planEnd = DateTime.Today.AddHours(10);
        var createWoRes = await leadClient.PostAsJsonAsync("/api/lenh/tu-yeu-cau", new TaoLenhTuYeuCauReq
        {
            YeuCauId = ycDto.YeuCauId,
            NoiDungCongViec = "Kiểm tra thực tế cụm trục chính và thay thế linh kiện hư hỏng",
            ThoiGianDuKienBatDau = planStart,
            ThoiGianDuKienKetThuc = planEnd
        });
        Assert.Equal(HttpStatusCode.OK, createWoRes.StatusCode);
        var woDto = (await createWoRes.Content.ReadFromJsonAsync<ApiResponse<LenhBaoTriDto>>())!.Data!;
        Assert.Equal(CmmsConstants.TrangThaiLenh.MoiTao, woDto.TrangThaiLenh);

        var assignRes = await leadClient.PostAsJsonAsync($"/api/lenh/{woDto.LenhBaoTriId}/phan-cong", new PhanCongKtvReq
        {
            KyThuatVienId = "NV003",
            KhungGioBatDau = planStart,
            KhungGioKetThuc = planEnd,
            VaiTroTrongLenh = CmmsConstants.VaiTroTrongLenh.ThoChinh
        });
        Assert.Equal(HttpStatusCode.OK, assignRes.StatusCode);
        var pcDto = (await assignRes.Content.ReadFromJsonAsync<ApiResponse<PhanCongKtvDto>>())!.Data!;

        var reserveRes = await ktvClient.PostAsJsonAsync("/api/phieuxuat/du-tru", new TaoPhieuDuTruReq
        {
            LenhBaoTriId = woDto.LenhBaoTriId,
            GhiChu = "Dự trù vòng bi trục chính theo định mức BOM",
            ChiTiet = [new() { PhuTungId = "PT-VB-6205", SoLuongDuTru = 2 }]
        });
        Assert.Equal(HttpStatusCode.OK, reserveRes.StatusCode);
        var pxDto = (await reserveRes.Content.ReadFromJsonAsync<ApiResponse<PhieuDuTruXuatDto>>())!.Data!;
        Assert.Equal(CmmsConstants.TrangThaiPhieuXuat.DangDuTru, pxDto.TrangThaiPhieu);

        // Bước 4: KTV (ktv.bale - NV003) bắt đầu thực hiện, lập báo cáo xử lý sự cố (chốt mã lỗi thực tế LOI-QUA-NHIET), khai báo vật tư thực dùng & hoàn thành để hệ thống tự chốt giờ công
        var startWoRes = await ktvClient.PutAsync($"/api/lenh/{woDto.LenhBaoTriId}/bat-dau", null);
        Assert.Equal(HttpStatusCode.OK, startWoRes.StatusCode);

        var nowRef = factory.Now;
        // Lùi mốc bắt đầu về 2.52 giờ trước để xác minh backend tự cộng dồn giờ công khi hoàn thành
        factory.WithDb(db =>
        {
            var startedAt = nowRef.AddHours(-2.52);
            var lenhEntity = db.LENH_BAO_TRI.Find(woDto.LenhBaoTriId)!;
            db.Entry(lenhEntity).Property(nameof(LENH_BAO_TRI.ThoiDiemThucTeBatDau)).CurrentValue = startedAt;
            var pcEntity = db.PHAN_CONG_KTV.Find(pcDto.PhanCongId)!;
            db.Entry(pcEntity).Property(nameof(PHAN_CONG_KTV.ThoiDiemPhanCong)).CurrentValue = nowRef.AddHours(-2.6);
            var startLog = db.NHAT_KY_HE_THONG
                .Where(n => n.DoiTuongTacDong == woDto.LenhBaoTriId && n.MoTaChiTiet.StartsWith("[WO_START]"))
                .OrderByDescending(n => n.NhatKyId)
                .First();
            db.Entry(startLog).Property(nameof(NHAT_KY_HE_THONG.ThoiDiem)).CurrentValue = startedAt;
            db.SaveChanges();
        });

        var tbDuringWo = (await ktvClient.GetFromJsonAsync<ApiResponse<PhieuLyLichThietBiDto>>("/api/thietbi/TB-CNC-01/ly-lich"))!.Data!;
        Assert.Equal(CmmsConstants.TrangThaiThietBi.DangBaoTri, tbDuringWo.ThongTinChung.TrangThaiVanHanh);

        var incidentStart = nowRef.AddHours(-2);
        var incidentEnd = nowRef.AddMinutes(-10);
        var reportRes = await ktvClient.PostAsJsonAsync($"/api/lenh/{woDto.LenhBaoTriId}/baocao-suco", new BaoCaoSuCoUpsertReq
        {
            MaLoiChinhThucId = "LOI-QUA-NHIET",
            CoDungMay = true,
            ThoiDiemXayRa = incidentStart,
            ThoiDiemKhoiPhuc = incidentEnd,
            MoTaHuHong = "Cháy rỗ rãnh bi trong của cặp vòng bi đỡ chặn trục chính",
            NguyenNhanGocRe = "Tắc đường ống dẫn dầu làm mát cổ trục chính gây quá nhiệt cục bộ",
            MucDoAnhHuongPhanTram = 100,
            BienPhapKhacPhuc = "Thông rửa đường dầu làm mát, thay mới 2 vòng bi NSK 6205 và chạy rà trục chính"
        });
        Assert.Equal(HttpStatusCode.OK, reportRes.StatusCode);
        var savedReport = (await reportRes.Content.ReadFromJsonAsync<ApiResponse<BaoCaoSuCoDto>>())!.Data!;
        Assert.Equal("LOI-QUA-NHIET", savedReport.MaLoiChinhThucId);

        var declareRes = await ktvClient.PutAsJsonAsync($"/api/phieuxuat/{pxDto.PhieuXuatId}/khai-bao", new KhaiBaoThucDungReq
        {
            ChiTiet = [new() { PhuTungId = "PT-VB-6205", SoLuongThucDung = 2, GhiChuGiaiTrinh = "Sử dụng đúng 2 vòng bi theo dự trù" }]
        });
        Assert.Equal(HttpStatusCode.OK, declareRes.StatusCode);
        var declaredPx = (await declareRes.Content.ReadFromJsonAsync<ApiResponse<PhieuDuTruXuatDto>>())!.Data!;
        Assert.Equal(CmmsConstants.TrangThaiPhieuXuat.DaKhaiBaoThucDung, declaredPx.TrangThaiPhieu);

        var manualFinishRes = await ktvClient.PutAsJsonAsync($"/api/lenh/{woDto.LenhBaoTriId}/ket-thuc", new KetThucLenhReq
        {
            GioCongKtv = [new() { PhanCongId = pcDto.PhanCongId, SoGioCongThucTe = 2.5m }]
        });
        Assert.Equal(HttpStatusCode.BadRequest, manualFinishRes.StatusCode);

        var finishRes = await ktvClient.PutAsJsonAsync($"/api/lenh/{woDto.LenhBaoTriId}/ket-thuc", new KetThucLenhReq());
        Assert.Equal(HttpStatusCode.OK, finishRes.StatusCode);

        var woAfterFinish = (await leadClient.GetFromJsonAsync<ApiResponse<LenhBaoTriDetailDto>>($"/api/lenh/{woDto.LenhBaoTriId}"))!.Data!;
        Assert.Equal(CmmsConstants.TrangThaiLenh.DaHoanThanh, woAfterFinish.TrangThaiLenh);
        Assert.True(woAfterFinish.PhanCong[0].SoGioCongThucTe >= 2.5m);

        // Bước 5: Trưởng BP xác nhận xuất kho vật tư, ký nghiệm thu bàn giao (BM-06) và phê duyệt đóng lệnh
        var issueConfirmRes = await leadClient.PutAsync($"/api/phieuxuat/{pxDto.PhieuXuatId}/xac-nhan-xuat", null);
        Assert.Equal(HttpStatusCode.OK, issueConfirmRes.StatusCode);

        var signAcceptanceRes = await leadClient.PostAsJsonAsync($"/api/lenh/{woDto.LenhBaoTriId}/nghiem-thu", new NghiemThuLenhReq
        {
            NguoiBanGiaoId = "NV003",
            NguoiKyNhanId = "NV013",
            TinhTrangSauBaoTri = CmmsConstants.TinhTrangSauBaoTri.DatChuan,
            NhanXetNghiemThu = "Đã nghiệm thu chạy thử tải đạt chuẩn, bàn giao lại cho phân xưởng CNC"
        });
        Assert.Equal(HttpStatusCode.OK, signAcceptanceRes.StatusCode);

        var closeWoRes = await leadClient.PostAsync($"/api/lenh/{woDto.LenhBaoTriId}/dong-lenh", null);
        Assert.Equal(HttpStatusCode.OK, closeWoRes.StatusCode);

        // Bước 6: Kiểm tra thiết bị TB-CNC-01 tự động trở về trạng thái DangHoatDong, yêu cầu báo hỏng chuyển sang HoanThanh
        var tbAfterClose = (await leadClient.GetFromJsonAsync<ApiResponse<PhieuLyLichThietBiDto>>("/api/thietbi/TB-CNC-01/ly-lich"))!.Data!;
        Assert.Equal(CmmsConstants.TrangThaiThietBi.DangHoatDong, tbAfterClose.ThongTinChung.TrangThaiVanHanh);
        Assert.Contains(tbAfterClose.LichSuBaoTri, h => h.LenhBaoTriId == woDto.LenhBaoTriId && h.MaLoiChinhThucId == "LOI-QUA-NHIET");

        var ycAfterClose = (await leadClient.GetFromJsonAsync<ApiResponse<YeuCauBaoTriDto>>($"/api/yeucau/{ycDto.YeuCauId}"))!.Data!;
        Assert.Equal(CmmsConstants.TrangThaiYeuCau.HoanThanh, ycAfterClose.TrangThaiYeuCau);

        // Bước 7: Kiểm tra báo cáo BC1 - BC7 cập nhật đầy đủ và chính xác số liệu
        var tuNgay = DateTime.Today.AddDays(-1).ToString("yyyy-MM-dd");
        var denNgay = DateTime.Today.AddDays(2).ToString("yyyy-MM-dd");
        var qs = $"?tuNgay={tuNgay}&denNgay={denNgay}";

        var bc1 = (await managerClient.GetFromJsonAsync<ApiResponse<Bc1TongHopDto>>($"/api/baocao/bc1{qs}"))!.Data!;
        Assert.True(bc1.TongGioCongKtv >= 2.5m);
        Assert.True(bc1.TongGioDungMaySuCo > 1.5);
        Assert.Equal(2m, bc1.TongSoLuongPhuTungXuat);
        Assert.Contains(bc1.LenhTheoTrangThai, x => x.TrangThai == CmmsConstants.TrangThaiLenh.DaDong && x.SoLuong >= 1);

        var bc2 = (await managerClient.GetFromJsonAsync<ApiResponse<List<ThietBiListDto>>>($"/api/baocao/bc2{qs}"))!.Data!;
        Assert.Contains(bc2, x => x.ThietBiId == "TB-CNC-01" && x.TrangThaiVanHanh == CmmsConstants.TrangThaiThietBi.DangHoatDong);

        var bc3Res = await managerClient.GetFromJsonAsync<ApiResponse<List<Bc3TienDoPmItemDto>>>($"/api/baocao/bc3{qs}");
        Assert.True(bc3Res!.Success);

        var bc4 = (await managerClient.GetFromJsonAsync<ApiResponse<List<Bc4SuCoMaLoiDto>>>($"/api/baocao/bc4{qs}"))!.Data!;
        Assert.Contains(bc4, x => x.MaLoiId == "LOI-QUA-NHIET" && x.SoLanXayRa >= 1 && x.TongGioDungMay > 1.5);

        var bc5 = (await managerClient.GetFromJsonAsync<ApiResponse<Bc5KhoiLuongKtvDto>>($"/api/baocao/bc5{qs}"))!.Data!;
        Assert.Contains(bc5.TheoKyThuatVien, x => x.NhanVienId == "NV003" && x.SoLenhThamGia >= 1 && x.TongGioCong >= 2.5m);

        var bc6 = (await managerClient.GetFromJsonAsync<ApiResponse<List<PhuTungDto>>>($"/api/baocao/bc6{qs}"))!.Data!;
        var vb6205 = bc6.Single(x => x.PhuTungId == "PT-VB-6205");
        Assert.Equal(8m, vb6205.SoLuongTonHienCo); // 10 ban đầu - 2 xuất dùng = 8
        Assert.Equal(0m, vb6205.SoLuongDangDuTru);

        var bc7 = (await managerClient.GetFromJsonAsync<ApiResponse<Bc7XuatTonDoiChieuDto>>($"/api/baocao/bc7{qs}"))!.Data!;
        Assert.Contains(bc7.DoiChieuDuTruThucDung, x => x.PhieuXuatId == pxDto.PhieuXuatId && x.SoLuongDuTru == 2m && x.SoLuongThucDung == 2m && x.ChenhLech == 0m);
        Assert.Contains(bc7.BienDongTheoPhuTung, x => x.PhuTungId == "PT-VB-6205" && x.TongXuatDung == 2m && x.TonCuoiKyHienCo == 8m);
    }
}

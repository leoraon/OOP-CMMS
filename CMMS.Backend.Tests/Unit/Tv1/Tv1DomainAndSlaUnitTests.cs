using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Services.Contracts;
using CMMS.Backend.Services.Events;
using CMMS.Backend.Services.Implementations;
using CMMS.Backend.Tests.Fixtures;
using CMMS.Backend.Tests.Unit.Tv2;
using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.DTOs;
using CMMS.Shared.Enums;
using CMMS.Shared.Policies;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.FileProviders;
using Xunit;

namespace CMMS.Backend.Tests.Unit.Tv1;

public sealed class Tv1DomainAndSlaUnitTests
{
    private sealed class DummyWebHostEnvironment : IWebHostEnvironment
    {
        public string ApplicationName { get; set; } = "CMMS.Tests";
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public string WebRootPath { get; set; } = Path.GetTempPath();
        public string EnvironmentName { get; set; } = "Testing";
        public string ContentRootPath { get; set; } = Path.GetTempPath();
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    // 1. CriticalMachineStopSlaPolicy: CanHandle (MayDangDung = true/false) & boundary cases (base < 15, base = 30, base = 60)
    [Trait("Category", "Unit")]
    [Theory]
    [InlineData(false, 60, false)]
    [InlineData(true, 60, true)]
    public void CriticalMachineStopSlaPolicy_CanHandle_MatchesMachineStopFlag(
        bool mayDangDung, int baseMinutes, bool expectedCanHandle)
    {
        var policy = new CriticalMachineStopSlaPolicy();
        var ctx = new IncidentSlaContext(1, baseMinutes, mayDangDung, "NHOM-CNC", new DateTime(2026, 6, 1, 8, 0, 0));

        Assert.Equal(expectedCanHandle, policy.CanHandle(ctx));
    }

    [Trait("Category", "Unit")]
    [Theory]
    [InlineData(10, 10)] // Ca biên base < 15: không được đẩy lên 15 phút
    [InlineData(14, 14)] // Ca biên base < 15: giữ nguyên base
    [InlineData(15, 15)] // Ca biên base == 15: giữ nguyên 15 phút
    [InlineData(20, 15)] // 50% = 10 -> nâng tối thiểu 15 nhưng không vượt base (20)
    [InlineData(30, 15)] // Ca biên base = 30 -> 50% = 15 phút
    [InlineData(60, 30)] // Ca biên base = 60 -> 50% = 30 phút
    public void CriticalMachineStopSlaPolicy_CalculateResponseDeadline_HandlesBoundariesCorrectly(
        int baseMinutes, int expectedMinutes)
    {
        var policy = new CriticalMachineStopSlaPolicy();
        var submittedAt = new DateTime(2026, 6, 1, 8, 0, 0);
        var ctx = new IncidentSlaContext(1, baseMinutes, true, "NHOM-CNC", submittedAt);

        var deadline = policy.CalculateResponseDeadline(ctx);

        Assert.Equal(submittedAt.AddMinutes(expectedMinutes), deadline);
    }

    // 2. PHU_TUNG invariants: ValidateInvariants, AdjustStock, Consume never allow negative available stock or over-release
    [Trait("Category", "Unit")]
    [Fact]
    public void PhuTung_Create_BlocksReservedExceedingStock()
    {
        Assert.Throws<BusinessRuleException>(() =>
            PHU_TUNG.Create(
                "PT-TEST-01", "Vòng bi 6205", CmmsConstants.LoaiPhuTung.CoKhi,
                "25x52x15", "Cái", soLuongTonHienCo: 5, mucTonToiThieu: 2,
                soLuongDangDuTru: 6));
    }

    [Trait("Category", "Unit")]
    [Fact]
    public void PhuTung_AdjustStock_BlocksReducingBelowReservedQuantity()
    {
        var part = PHU_TUNG.Create(
            "PT-TEST-02", "Dây đai thang", CmmsConstants.LoaiPhuTung.CoKhi,
            "B-65", "Sợi", soLuongTonHienCo: 10, mucTonToiThieu: 2);
        part.Reserve(8);

        // Giảm 5 -> tồn còn 5 < đang giữ chỗ 8 -> phải chặn để TonKhoKhaDung không âm
        Assert.Throws<BusinessRuleException>(() => part.AdjustStock(-5));
        Assert.Equal(10, part.SoLuongTonHienCo);
        Assert.Equal(2, part.TonKhoKhaDung);

        // Giảm 2 -> tồn còn 8 == đang giữ chỗ 8 -> hợp lệ (khả dụng = 0)
        part.AdjustStock(-2);
        Assert.Equal(8, part.SoLuongTonHienCo);
        Assert.Equal(0, part.TonKhoKhaDung);
    }

    [Trait("Category", "Unit")]
    [Fact]
    public void PhuTung_Consume_BlocksOverReleaseAndNegativeAvailableStock()
    {
        var part = PHU_TUNG.Create(
            "PT-TEST-03", "Phớt chắn dầu", CmmsConstants.LoaiPhuTung.CoKhi,
            "TC 30x50x8", "Cái", soLuongTonHienCo: 10, mucTonToiThieu: 2);
        part.Reserve(6);

        // Giải phóng quá số đang giữ chỗ (7 > 6) -> phải ném BusinessRuleException thay vì âm thầm ép về 0
        Assert.Throws<BusinessRuleException>(() => part.Consume(actualUsed: 4, reservedToRelease: 7));
        Assert.Equal(10, part.SoLuongTonHienCo);
        Assert.Equal(6, part.SoLuongDangDuTru);

        // Xuất dùng 8 nhưng chỉ giải phóng 2 -> tồn còn 2 < giữ chỗ còn lại 4 -> phải chặn
        Assert.Throws<BusinessRuleException>(() => part.Consume(actualUsed: 8, reservedToRelease: 2));
        Assert.Equal(10, part.SoLuongTonHienCo);
        Assert.Equal(6, part.SoLuongDangDuTru);

        // Xuất dùng hợp lệ: thực dùng 4, giải phóng 4 -> tồn còn 6, giữ chỗ còn 2, khả dụng 4
        part.Consume(actualUsed: 4, reservedToRelease: 4);
        Assert.Equal(6, part.SoLuongTonHienCo);
        Assert.Equal(2, part.SoLuongDangDuTru);
        Assert.Equal(4, part.TonKhoKhaDung);
    }

    // 3. YeuCauService DI order independence: StandardSlaPolicy registered BEFORE CriticalMachineStopSlaPolicy
    [Fact]
    public async Task YeuCauService_UsesStandardSlaPolicyAsFinalFallback_RegardlessOfDiOrder()
    {
        using var handle = new TestDbContextHandle();
        var now = new DateTime(2026, 6, 1, 8, 0, 0);
        var files = new FileStorageHelper(new DummyWebHostEnvironment());

        // Cố tình đặt StandardSlaPolicy ĐỨNG TRƯỚC CriticalMachineStopSlaPolicy
        var svc = new YeuCauService(
            handle.Db,
            files,
            new FixedTimeProvider(now),
            [new StandardSlaPolicy(), new CriticalMachineStopSlaPolicy()]);

        // Mức ưu tiên 2 (Cao) trong seed có ThoiHanPhanHoiPhut = 120 phút
        var stopRes = await svc.TaoYeuCauAsync(new TaoSuaYeuCauReq
        {
            ThietBiId = "TB-CNC-01",
            MoTaTrieuChung = "Trục chính dừng khẩn cấp do quá tải",
            MayDangDung = true,
            MucUuTienDeXuatId = 2
        }, "NV013");

        Assert.True(stopRes.Success);
        // CriticalMachineStopSlaPolicy rút ngắn 120 -> 60 phút (không bị StandardSlaPolicy nuốt mất)
        Assert.Equal(now.AddMinutes(60), stopRes.Data!.HanPhanHoi);

        var normalRes = await svc.TaoYeuCauAsync(new TaoSuaYeuCauReq
        {
            ThietBiId = "TB-CNC-01",
            MoTaTrieuChung = "Rung nhẹ khi cắt tinh, máy vẫn chạy được",
            MayDangDung = false,
            MucUuTienDeXuatId = 2
        }, "NV013");

        Assert.True(normalRes.Success);
        // MayDangDung = false -> rơi về fallback StandardSlaPolicy = 120 phút
        Assert.Equal(now.AddMinutes(120), normalRes.Data!.HanPhanHoi);
    }

    // 4. YEU_CAU_BAO_TRI invariants: MarkCompleted blocks ChoTiepNhan & Approve blocks thoiDiemDuyet < ThoiDiemGui
    [Trait("Category", "Unit")]
    [Fact]
    public void YeuCauBaoTri_StateAndTimeInvariants_Enforced()
    {
        var submittedAt = new DateTime(2026, 6, 1, 10, 0, 0);
        var yc = YEU_CAU_BAO_TRI.Create(
            "YC-TEST-01", "TB-CNC-01", "NV013", submittedAt,
            "Kẹt trục", null, false, 2, submittedAt.AddMinutes(60));

        // Không được nhảy cóc từ ChoTiepNhan -> HoanThanh
        Assert.Throws<InvalidStateTransitionException>(() => yc.MarkCompleted());

        // Không được duyệt với thời điểm trước ThoiDiemGui
        Assert.Throws<ValidationException>(() => yc.Approve(
            "NV002", submittedAt.AddMinutes(-5), 2, CmmsConstants.HuongXuLy.SuaChuaKhanCap, null, null));

        // Duyệt hợp lệ -> MarkInProgress -> MarkCompleted thành công
        yc.Approve("NV002", submittedAt.AddMinutes(10), 2, CmmsConstants.HuongXuLy.SuaChuaKhanCap, null, null);
        yc.MarkInProgress();
        yc.MarkCompleted();
        Assert.Equal(CmmsConstants.TrangThaiYeuCau.HoanThanh, yc.TrangThaiYeuCau);
    }

    // 5. PHIEU_CAP_NHAT_TON_KHO requires at least 1 detail line
    [Trait("Category", "Unit")]
    [Fact]
    public void PhieuCapNhatTonKho_Create_BlocksEmptyDetails()
    {
        Assert.Throws<ValidationException>(() => PHIEU_CAP_NHAT_TON_KHO.Create(
            "CNK-TEST-01",
            CmmsConstants.LoaiCapNhatKho.DieuChinhKiemKe,
            null,
            new DateTime(2026, 6, 1, 8, 0, 0),
            "NV002",
            "Kiểm kê đầu tháng",
            []));
    }

    // 6. PHU_TUNG.UpdateInfo vẫn cho sửa metadata sau backorder hoặc kiểm kê giảm tồn dưới mức giữ chỗ
    [Trait("Category", "Unit")]
    [Fact]
    public void PhuTung_UpdateInfo_SucceedsAfterBackorderOrStockCountReduction()
    {
        var partBackorder = PHU_TUNG.Create(
            "PT-TEST-04", "Vòng bi 6206", CmmsConstants.LoaiPhuTung.CoKhi,
            "30x62x16", "Cái", soLuongTonHienCo: 5, mucTonToiThieu: 2);
        partBackorder.Reserve(7, allowBackorder: true); // Ton = 5, DuTru = 7

        partBackorder.UpdateInfo("Vòng bi 6206 SKF", CmmsConstants.LoaiPhuTung.CoKhi, "30x62x16", "Cái", 3, "Đã cập nhật mô tả");
        Assert.Equal("Vòng bi 6206 SKF", partBackorder.TenPhuTung);
        Assert.Equal(3, partBackorder.MucTonToiThieu);
        Assert.Equal(5, partBackorder.SoLuongTonHienCo);
        Assert.Equal(7, partBackorder.SoLuongDangDuTru);

        var partAudit = PHU_TUNG.Create(
            "PT-TEST-05", "Dây curoa A45", CmmsConstants.LoaiPhuTung.CoKhi,
            "A-45", "Sợi", soLuongTonHienCo: 6, mucTonToiThieu: 2);
        partAudit.Reserve(5);
        partAudit.AdjustStock(-3, allowBelowReserved: true); // Ton = 3 < DuTru = 5

        partAudit.UpdateInfo("Dây curoa A45 Mitsuboshi", CmmsConstants.LoaiPhuTung.CoKhi, "A-45", "Sợi", 4, "Kiểm kê hụt");
        Assert.Equal("Dây curoa A45 Mitsuboshi", partAudit.TenPhuTung);
        Assert.Equal(3, partAudit.SoLuongTonHienCo);
        Assert.Equal(5, partAudit.SoLuongDangDuTru);
    }

    // 7. PHU_TUNG.Consume(allowBelowReserved: true) & KhoService.XacNhanXuatDungAsync không rollback khi duyệt vượt dự trù và phát cảnh báo tồn khả dụng âm
    [Fact]
    public async Task PhuTung_Consume_AllowBelowReserved_SucceedsAndKhoServiceWarnsNegativeAvailable()
    {
        // Domain-level check: Ton = 10, tổng giữ chỗ = 8 (Phiếu 1: 4, Phiếu 2: 4), xuất Phiếu 1 thực dùng 7 giải phóng 4
        var part = PHU_TUNG.Create(
            "PT-TEST-06", "Bạc đạn cầu", CmmsConstants.LoaiPhuTung.CoKhi,
            "6305", "Cái", soLuongTonHienCo: 10, mucTonToiThieu: 2);
        part.Reserve(4);
        part.Reserve(4);

        part.Consume(actualUsed: 7, reservedToRelease: 4, allowBelowReserved: true);
        Assert.Equal(3, part.SoLuongTonHienCo);
        Assert.Equal(4, part.SoLuongDangDuTru);
        Assert.Equal(-1, part.TonKhoKhaDung);

        // Service-level check qua KhoService.XacNhanXuatDungAsync
        using var handle = new TestDbContextHandle();
        var now = new DateTime(2026, 6, 1, 9, 0, 0);
        var db = handle.Db;
        var ptDb = PHU_TUNG.Create(
            "PT-OVER-01", "Cảm biến tiệm cận", CmmsConstants.LoaiPhuTung.Dien,
            "M18 PNP", "Cái", soLuongTonHienCo: 10, mucTonToiThieu: 2);
        ptDb.Reserve(4);
        ptDb.Reserve(4);
        db.PHU_TUNG.Add(ptDb);

        var yc = YEU_CAU_BAO_TRI.Create(
            "YC-OVER-01", "TB-CNC-01", "NV013", now.AddHours(-3),
            "Cảm biến lỗi", null, false, 2, now.AddHours(-1));
        db.YEU_CAU_BAO_TRI.Add(yc);

        var wo = LENH_BAO_TRI.CreateIncident(
            "LBT-OVER-01", "TB-CNC-01", yc.YeuCauId, "Thay cảm biến",
            2, now.AddHours(-2), now.AddHours(2), "NV002");
        wo.ForceStateForAuditSeed(CmmsConstants.TrangThaiLenh.DaHoanThanh);
        db.LENH_BAO_TRI.Add(wo);

        var ktvId = db.NHAN_VIEN.Select(n => n.NhanVienId).First();
        var slip = PHIEU_DU_TRU_XUAT_DUNG.Create(
            "PX-OVER-01", wo.LenhBaoTriId, ktvId, now.AddHours(-1), "Dự trù thay cảm biến",
            [new CHI_TIET_PHIEU_XUAT { PhieuXuatId = "PX-OVER-01", PhuTungId = ptDb.PhuTungId, SoLuongDuTru = 4, SoLuongThucDung = 7, GhiChuGiaiTrinh = "Hỏng thêm cụm phụ" }]);
        slip.ForceStateForAuditSeed(CmmsConstants.TrangThaiPhieuXuat.DaKhaiBaoThucDung, ktvId, now.AddMinutes(-10));
        await db.SaveChangesAsync();
        db.PHIEU_DU_TRU_XUAT_DUNG.Add(slip);
        await db.SaveChangesAsync();

        var kho = new KhoService(db, new AuditLogHelper(db), new FixedTimeProvider(now));
        var res = await kho.XacNhanXuatDungAsync(slip.PhieuXuatId, "NV002", 3);

        Assert.True(res.Success, res.Message);
        Assert.Contains(res.Warnings, w => w.Contains("Cảnh báo tồn khả dụng âm"));
        Assert.Equal(3, ptDb.SoLuongTonHienCo);
        Assert.Equal(4, ptDb.SoLuongDangDuTru);
        Assert.Equal(-1, ptDb.TonKhoKhaDung);
    }

    // 8. PHIEU_CAP_NHAT_TON_KHO chặn thời điểm xác nhận / từ chối nhỏ hơn thời điểm lập phiếu
    [Trait("Category", "Unit")]
    [Fact]
    public void PhieuCapNhatTonKho_ConfirmAndReject_BlockTimestampBeforeCreated()
    {
        var createdAt = new DateTime(2026, 6, 1, 9, 0, 0);
        var slip = PHIEU_CAP_NHAT_TON_KHO.Create(
            "CNK-TEST-02",
            CmmsConstants.LoaiCapNhatKho.DieuChinhKiemKe,
            null,
            createdAt,
            "NV002",
            "Kiểm kê kho",
            [new CHI_TIET_CAP_NHAT_TON_KHO { PhuTungId = "PT-01", SoLuongThayDoi = 2 }]);

        Assert.Throws<ValidationException>(() => slip.Confirm("NV001", createdAt.AddMinutes(-1)));
        Assert.Throws<ValidationException>(() => slip.Reject("NV001", createdAt.AddMinutes(-1)));
    }

    // 9. PHU_TUNG.AdjustStock cho phép nhập bổ sung (+delta) ngay cả khi sau khi nhập tồn vẫn < đang giữ chỗ
    [Trait("Category", "Unit")]
    [Fact]
    public void PhuTung_AdjustStock_AllowsPositiveReplenishmentWhileStillBelowReserved()
    {
        var part = PHU_TUNG.Create(
            "PT-TEST-07", "Vòng bi 6208", CmmsConstants.LoaiPhuTung.CoKhi,
            "40x80x18", "Cái", soLuongTonHienCo: 2, mucTonToiThieu: 3);
        part.Reserve(10, allowBackorder: true); // Ton = 2, DuTru = 10

        // Nhập bổ sung đợt 1 (+5) -> Ton = 7 < DuTru = 10 vẫn phải thành công (không bị chặn)
        part.AdjustStock(5, allowBelowReserved: false);
        Assert.Equal(7, part.SoLuongTonHienCo);
        Assert.Equal(10, part.SoLuongDangDuTru);
        Assert.Equal(-3, part.TonKhoKhaDung);
    }

    private sealed class FakeKnowledgeBaseQueryPort : IKnowledgeBaseQueryPort
    {
        public string? LastQuery { get; private set; }
        public string? LastNhomThietBiId { get; private set; }

        public Task<IReadOnlyList<FaultCodeDetailDto>> SuggestFaultCodesAsync(
            string naturalQuery, string? nhomThietBiId = null, CancellationToken ct = default)
        {
            LastQuery = naturalQuery;
            LastNhomThietBiId = nhomThietBiId;
            IReadOnlyList<FaultCodeDetailDto> list =
            [
                new FaultCodeDetailDto
                {
                    MaLoiId = "LOI-QUA-NHIET",
                    TenLoaiSuCo = "Quá nhiệt động cơ",
                    MoTaDauHieu = "Nhiệt độ tăng cao bất thường"
                }
            ];
            return Task.FromResult(list);
        }
    }

    private sealed class CapturingDomainEventBus : IDomainEventBus
    {
        public List<IDomainEvent> PublishedEvents { get; } = [];

        public Task PublishAsync<TEvent>(TEvent domainEvent, CancellationToken ct = default)
            where TEvent : IDomainEvent
        {
            PublishedEvents.Add(domainEvent);
            return Task.CompletedTask;
        }
    }

    // 10. Cổng 4.5: YeuCauService.GoiYMaLoiAsync giao tiếp chéo TV2 qua IKnowledgeBaseQueryPort
    [Fact]
    public async Task YeuCauService_GoiYMaLoiAsync_DelegatesToKnowledgeBaseQueryPort()
    {
        using var handle = new TestDbContextHandle();
        var fakeKb = new FakeKnowledgeBaseQueryPort();
        var files = new FileStorageHelper(new DummyWebHostEnvironment());
        var svc = new YeuCauService(handle.Db, files, null, null, fakeKb);

        var res = await svc.GoiYMaLoiAsync("Động cơ nóng quá mức", "TB-CNC-01");

        Assert.True(res.Success);
        Assert.NotNull(res.Data);
        Assert.Single(res.Data!);
        Assert.Equal("LOI-QUA-NHIET", res.Data![0].MaLoiId);
        Assert.Equal("Động cơ nóng quá mức", fakeKb.LastQuery);
        Assert.False(string.IsNullOrWhiteSpace(fakeKb.LastNhomThietBiId));
    }

    // 11. Cổng 4.5: ThietBiService phát EquipmentDecommissionedEvent qua IDomainEventBus khi ngừng sử dụng
    [Fact]
    public async Task ThietBiService_UpdateTrangThaiToNgungSuDung_PublishesEquipmentDecommissionedEvent()
    {
        using var handle = new TestDbContextHandle();
        var eventBus = new CapturingDomainEventBus();
        var files = new FileStorageHelper(new DummyWebHostEnvironment());
        var svc = new ThietBiService(
            new EfThietBiRepository(handle.Db),
            new EfUnitOfWork(handle.Db),
            eventBus,
            files,
            []);

        var res = await svc.UpdateTrangThaiAsync("TB-CNC-01", CmmsConstants.TrangThaiThietBi.NgungSuDung);

        Assert.True(res.Success, res.Message);
        var ev = Assert.Single(eventBus.PublishedEvents.OfType<EquipmentDecommissionedEvent>());
        Assert.Equal("TB-CNC-01", ev.ThietBiId);
    }

    // 12. Hồi quy rollback giao dịch KhoService khi dòng thứ 2 lỗi (không rò rỉ transaction, không bẩn ChangeTracker)
    [Fact]
    public async Task KhoService_XacNhanCapNhatTonKhoAsync_RollsBackAndKeepsFirstPartClean_WhenSecondLineInvalid()
    {
        using var handle = new TestDbContextHandle();
        var now = new DateTime(2026, 6, 1, 9, 0, 0);
        var db = handle.Db;

        var slip = PHIEU_CAP_NHAT_TON_KHO.Create(
            "CNK-RB-01",
            CmmsConstants.LoaiCapNhatKho.DieuChinhKiemKe,
            null,
            now.AddMinutes(-10),
            "NV002",
            "Test rollback kiểm kê",
            [
                new CHI_TIET_CAP_NHAT_TON_KHO { PhuTungId = "PT-VB-6205", SoLuongThayDoi = -1 },
                new CHI_TIET_CAP_NHAT_TON_KHO { PhuTungId = "PT-DAU-VG68", SoLuongThayDoi = -999 }
            ]);
        db.PHIEU_CAP_NHAT_TON_KHO.Add(slip);
        await db.SaveChangesAsync();

        var kho = new KhoService(db, new AuditLogHelper(db), new FixedTimeProvider(now));
        var res = await kho.XacNhanCapNhatTonKhoAsync(slip.PhieuCapNhatId, true, "NV001", 1);

        Assert.False(res.Success);
        Assert.Null(db.Database.CurrentTransaction);
        Assert.Equal(10, db.PHU_TUNG.Find("PT-VB-6205")!.SoLuongTonHienCo);
        Assert.Equal(CmmsConstants.TrangThaiCapNhatKho.ChoXacNhan, slip.TrangThaiPhieu);

        db.ChangeTracker.Clear();
        Assert.Equal(10, db.PHU_TUNG.Find("PT-VB-6205")!.SoLuongTonHienCo);
        Assert.Equal(50, db.PHU_TUNG.Find("PT-DAU-VG68")!.SoLuongTonHienCo);
        Assert.Equal(CmmsConstants.TrangThaiCapNhatKho.ChoXacNhan, db.PHIEU_CAP_NHAT_TON_KHO.Find(slip.PhieuCapNhatId)!.TrangThaiPhieu);
    }

    [Theory]
    [InlineData(0, "PT-DAU-VG68")]
    [InlineData(2, "PT-KHONG-TON-TAI")]
    public async Task KhoService_TaoPhieuDuTruAsync_RollsBackAndKeepsFirstPartClean_WhenSecondLineInvalid(
        decimal secondQty, string secondPartId)
    {
        using var handle = new TestDbContextHandle();
        var now = new DateTime(2026, 6, 1, 9, 0, 0);
        var db = handle.Db;

        var yc = YEU_CAU_BAO_TRI.Create(
            "YC-RB-01", "TB-CNC-01", "NV013", now.AddHours(-2),
            "Test rollback dự trù", null, false, 2, now.AddHours(-1));
        db.YEU_CAU_BAO_TRI.Add(yc);

        var wo = LENH_BAO_TRI.CreateIncident(
            "LBT-RB-01", "TB-CNC-01", yc.YeuCauId, "Test rollback dự trù",
            2, now.AddHours(-1), now.AddHours(2), "NV002");
        db.LENH_BAO_TRI.Add(wo);
        await db.SaveChangesAsync();

        var kho = new KhoService(db, new AuditLogHelper(db), new FixedTimeProvider(now));
        var res = await kho.TaoPhieuDuTruAsync(new TaoPhieuDuTruReq
        {
            LenhBaoTriId = wo.LenhBaoTriId,
            GhiChu = "Phiếu 2 dòng có dòng 2 lỗi",
            ChiTiet =
            [
                new ChiTietDuTruItemReq { PhuTungId = "PT-VB-6205", SoLuongDuTru = 2 },
                new ChiTietDuTruItemReq { PhuTungId = secondPartId, SoLuongDuTru = secondQty }
            ]
        }, "NV002");

        Assert.False(res.Success);
        Assert.Null(db.Database.CurrentTransaction);
        Assert.Equal(0, db.PHU_TUNG.Find("PT-VB-6205")!.SoLuongDangDuTru);

        db.ChangeTracker.Clear();
        Assert.Equal(0, db.PHU_TUNG.Find("PT-VB-6205")!.SoLuongDangDuTru);
        Assert.Empty(db.PHIEU_DU_TRU_XUAT_DUNG.Where(p => p.LenhBaoTriId == wo.LenhBaoTriId));
    }

    [Fact]
    public async Task KhoService_XacNhanXuatDungAsync_RollsBackAndKeepsFirstPartClean_WhenSecondLineExceedsStock()
    {
        using var handle = new TestDbContextHandle();
        var now = new DateTime(2026, 6, 1, 9, 0, 0);
        var db = handle.Db;

        var p1 = db.PHU_TUNG.Find("PT-VB-6205")!;
        var p2 = db.PHU_TUNG.Find("PT-DAU-VG68")!;
        p1.Reserve(2);
        p2.Reserve(3);

        var yc = YEU_CAU_BAO_TRI.Create(
            "YC-RB-02", "TB-CNC-01", "NV013", now.AddHours(-3),
            "Test rollback xuất dùng", null, false, 2, now.AddHours(-1));
        db.YEU_CAU_BAO_TRI.Add(yc);

        var wo = LENH_BAO_TRI.CreateIncident(
            "LBT-RB-02", "TB-CNC-01", yc.YeuCauId, "Test rollback xuất dùng",
            2, now.AddHours(-2), now.AddHours(2), "NV002");
        wo.ForceStateForAuditSeed(CmmsConstants.TrangThaiLenh.DaHoanThanh);
        db.LENH_BAO_TRI.Add(wo);

        var ktvId = db.NHAN_VIEN.Select(n => n.NhanVienId).First();
        var slip = PHIEU_DU_TRU_XUAT_DUNG.Create(
            "PX-RB-01", wo.LenhBaoTriId, ktvId, now.AddHours(-1), "Test rollback xuất",
            [
                new CHI_TIET_PHIEU_XUAT { PhieuXuatId = "PX-RB-01", PhuTungId = p1.PhuTungId, SoLuongDuTru = 2, SoLuongThucDung = 2 },
                new CHI_TIET_PHIEU_XUAT { PhieuXuatId = "PX-RB-01", PhuTungId = p2.PhuTungId, SoLuongDuTru = 3, SoLuongThucDung = 999 }
            ]);
        slip.ForceStateForAuditSeed(CmmsConstants.TrangThaiPhieuXuat.DaKhaiBaoThucDung, ktvId, now.AddMinutes(-10));
        db.PHIEU_DU_TRU_XUAT_DUNG.Add(slip);
        await db.SaveChangesAsync();

        var kho = new KhoService(db, new AuditLogHelper(db), new FixedTimeProvider(now));
        var res = await kho.XacNhanXuatDungAsync(slip.PhieuXuatId, "NV002", 3);

        Assert.False(res.Success);
        Assert.Null(db.Database.CurrentTransaction);
        Assert.Equal(10, p1.SoLuongTonHienCo);
        Assert.Equal(2, p1.SoLuongDangDuTru);
        Assert.Equal(CmmsConstants.TrangThaiPhieuXuat.DaKhaiBaoThucDung, slip.TrangThaiPhieu);

        db.ChangeTracker.Clear();
        var p1After = db.PHU_TUNG.Find("PT-VB-6205")!;
        Assert.Equal(10, p1After.SoLuongTonHienCo);
        Assert.Equal(2, p1After.SoLuongDangDuTru);
        Assert.Equal(CmmsConstants.TrangThaiPhieuXuat.DaKhaiBaoThucDung, db.PHIEU_DU_TRU_XUAT_DUNG.Find(slip.PhieuXuatId)!.TrangThaiPhieu);
    }

    // 13. Regression B5 & S1: Sắp xếp hàng đợi quá hạn SLA + ưu tiên tăng dần ở Tier 0, và chặn chiếm dụng/xóa tệp ngoài /uploads/suco_anh/
    [Fact]
    public async Task YeuCauService_SortsOverdueAndPriorityFirst_AndBlocksCrossFolderOrHijackedAttachments()
    {
        var tempRoot = Path.Combine(Path.GetTempPath(), $"cmms-sec-test-{Guid.NewGuid():N}");
        Directory.CreateDirectory(Path.Combine(tempRoot, "uploads", "thietbi_pdf"));
        Directory.CreateDirectory(Path.Combine(tempRoot, "uploads", "suco_anh"));
        var protectedPdf = Path.Combine(tempRoot, "uploads", "thietbi_pdf", "manual.pdf");
        var victimPhoto = Path.Combine(tempRoot, "uploads", "suco_anh", "SC_victim.jpg");
        await File.WriteAllBytesAsync(protectedPdf, [0x25, 0x50, 0x44, 0x46]);
        await File.WriteAllBytesAsync(victimPhoto, [0xFF, 0xD8, 0xFF]);

        try
        {
            using var handle = new TestDbContextHandle();
            var now = new DateTime(2026, 6, 1, 12, 0, 0);
            var env = new TempWebHostEnvironment(tempRoot);
            var svc = new YeuCauService(handle.Db, new FileStorageHelper(env), new FixedTimeProvider(now));

            // S1a: Chặn trỏ sang thư mục ngoài suco_anh (như /uploads/thietbi_pdf/manual.pdf)
            var badPathRes = await svc.TaoYeuCauAsync(new TaoSuaYeuCauReq
            {
                ThietBiId = "TB-CNC-01",
                MoTaTrieuChung = "Thử trỏ sang PDF thiết bị",
                DuongDanAnhSuCo = "/uploads/thietbi_pdf/manual.pdf",
                MucUuTienDeXuatId = 3
            }, "NV013");
            Assert.False(badPathRes.Success);
            Assert.True(File.Exists(protectedPdf));

            // S1b: Tạo yêu cầu hợp lệ với ảnh /uploads/suco_anh/SC_victim.jpg -> chặn người khác gắn cùng ảnh để xóa trộm
            var ownerRes = await svc.TaoYeuCauAsync(new TaoSuaYeuCauReq
            {
                ThietBiId = "TB-CNC-01",
                MoTaTrieuChung = "Ảnh sự cố hợp lệ của chủ sở hữu",
                DuongDanAnhSuCo = "/uploads/suco_anh/SC_victim.jpg",
                MucUuTienDeXuatId = 3
            }, "NV013");
            Assert.True(ownerRes.Success, ownerRes.Message);

            var hijackRes = await svc.TaoYeuCauAsync(new TaoSuaYeuCauReq
            {
                ThietBiId = "TB-CNC-01",
                MoTaTrieuChung = "Thử chiếm dụng đường dẫn ảnh người khác",
                DuongDanAnhSuCo = "/uploads/suco_anh/SC_victim.jpg",
                MucUuTienDeXuatId = 3
            }, "NV002");
            Assert.False(hijackRes.Success);
            Assert.True(File.Exists(victimPhoto));

            // B5: Kiểm tra hàng đợi Trưởng BP ưu tiên: (1) Quá hạn SLA trước, (2) ThuTuUuTien nhỏ hơn (Khẩn cấp=1 trước Thấp=4)
            handle.Db.YEU_CAU_BAO_TRI.AddRange(
                YEU_CAU_BAO_TRI.Create("YC-SORT-LOW", "TB-CNC-01", "NV013", now.AddMinutes(-10), "Mức thấp mới gửi", null, false, 4, now.AddHours(10)),
                YEU_CAU_BAO_TRI.Create("YC-SORT-HIGH", "TB-CNC-01", "NV013", now.AddMinutes(-20), "Mức khẩn cấp còn hạn", null, false, 1, now.AddMinutes(10)),
                YEU_CAU_BAO_TRI.Create("YC-SORT-OVERDUE", "TB-CNC-01", "NV013", now.AddHours(-5), "Mức trung bình đã quá hạn SLA", null, false, 3, now.AddMinutes(-30)));
            await handle.Db.SaveChangesAsync();

            var queue = await svc.GetDanhSachAsync(null, null, false);
            Assert.True(queue.Success);
            var ids = queue.Data!.Select(x => x.YeuCauId).ToList();
            Assert.True(ids.IndexOf("YC-SORT-OVERDUE") < ids.IndexOf("YC-SORT-HIGH"), "Phiếu quá hạn SLA phải đứng đầu hàng đợi.");
            Assert.True(ids.IndexOf("YC-SORT-HIGH") < ids.IndexOf("YC-SORT-LOW"), "Phiếu ưu tiên cao hơn phải đứng trước mức thấp.");
        }
        finally
        {
            if (Directory.Exists(tempRoot))
                Directory.Delete(tempRoot, recursive: true);
        }
    }

    private sealed class TempWebHostEnvironment(string webRootPath) : IWebHostEnvironment
    {
        public string ApplicationName { get; set; } = "CMMS.Tests";
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public string WebRootPath { get; set; } = webRootPath;
        public string EnvironmentName { get; set; } = "Development";
        public string ContentRootPath { get; set; } = webRootPath;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}

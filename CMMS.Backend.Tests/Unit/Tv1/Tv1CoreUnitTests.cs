using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Services.Events;
using CMMS.Backend.Services.Implementations;
using CMMS.Backend.Tests.Fixtures;
using CMMS.Shared.Domain.Abstractions;
using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.DTOs;
using CMMS.Shared.Enums;
using CMMS.Shared.Policies;
using Xunit;

namespace CMMS.Backend.Tests.Unit.Tv1;

[Trait("Category", "Unit")]
public sealed class Tv1CoreUnitTests
{
    private sealed class SafetyHazardSlaPolicy : IIncidentSlaPolicy
    {
        public string PolicyCode => "SAFETY_HAZARD_SLA";

        public bool CanHandle(IncidentSlaContext context) => context.MucUuTienId == 1;

        public DateTime CalculateResponseDeadline(IncidentSlaContext context)
            => context.ThoiDiemGui.AddMinutes(Math.Min(10, Math.Max(1, context.BaseThoiHanPhanHoiPhut)));
    }

    private static THIET_BI CreateSampleEquipment(
        string id = "TB-CNC-01",
        string? parentId = null,
        string nhomId = "NHOM-CNC",
        string status = CmmsConstants.TrangThaiThietBi.DangHoatDong)
        => THIET_BI.Create(
            id, $"Máy {id}", parentId, nhomId, "PX-COKHI", "BP-BAOTRI",
            "FANUC-0i", $"SN-{id}", "Fanuc", new DateOnly(2025, 1, 15), 30,
            "Gia công cơ khí chính xác", "Ngắt nguồn trước khi bảo trì", status);

    private static FakeThietBiRepository CreateSeededThietBiRepo()
    {
        var repo = new FakeThietBiRepository();
        repo.Groups["NHOM-CNC"] = new NHOM_THIET_BI { NhomThietBiId = "NHOM-CNC", TenNhom = "Máy CNC", LaCumChiTiet = false };
        repo.Groups["NHOM-CUM"] = new NHOM_THIET_BI { NhomThietBiId = "NHOM-CUM", TenNhom = "Cụm chi tiết", LaCumChiTiet = true };
        repo.Units["PX-COKHI"] = new PHAN_XUONG_BO_PHAN { DonViId = "PX-COKHI", TenDonVi = "Phân xưởng Cơ khí", LoaiDonVi = CmmsConstants.LoaiDonVi.PhanXuong };
        repo.Units["BP-BAOTRI"] = new PHAN_XUONG_BO_PHAN { DonViId = "BP-BAOTRI", TenDonVi = "Bộ phận Bảo trì", LoaiDonVi = CmmsConstants.LoaiDonVi.BoPhanQuanLy };
        return repo;
    }

    private static FakeYeuCauRepository CreateSeededYeuCauRepo()
    {
        var repo = new FakeYeuCauRepository();
        repo.Priorities[1] = CAU_HINH_MUC_UU_TIEN.Create(1, "Khẩn cấp", 1, "#DC2626", 30);
        repo.Priorities[2] = CAU_HINH_MUC_UU_TIEN.Create(2, "Cao", 2, "#EA580C", 120);
        repo.Equipments["TB-CNC-01"] = CreateSampleEquipment("TB-CNC-01");
        repo.Employees["NV013"] = NHAN_VIEN.Create("NV013", "Nguyễn Văn Vận Hành", "0901000013", "nv13@cmms.local", "PX-COKHI", "Công nhân vận hành");
        return repo;
    }

    // =========================================================================
    // NHÓM A: PHU_TUNG (Reserve / Consume / Tồn khả dụng âm / ReleaseReservation)
    // =========================================================================

    // 1. PHU_TUNG: Reserve hợp lệ, chặn vượt tồn khả dụng (strict) và cho phép backorder gây tồn khả dụng âm
    [Fact]
    public void PhuTung_Reserve_EnforcesAvailableLimit_AndAllowsBackorderNegativeAvailable()
    {
        // Arrange
        var part = PHU_TUNG.Create(
            "PT-U01", "Vòng bi 6205", CmmsConstants.LoaiPhuTung.CoKhi,
            "25x52x15", "Cái", soLuongTonHienCo: 10, mucTonToiThieu: 3);

        // Act & Assert — giữ chỗ hợp lệ
        part.Reserve(6);
        Assert.Equal(6, part.SoLuongDangDuTru);
        Assert.Equal(4, part.TonKhoKhaDung);

        // Act & Assert — strict mode chặn giữ chỗ vượt tồn khả dụng (5 > 4) và chặn <= 0
        Assert.Throws<BusinessRuleException>(() => part.Reserve(5, allowBackorder: false));
        Assert.Throws<ValidationException>(() => part.Reserve(0));
        Assert.Equal(6, part.SoLuongDangDuTru);

        // Act & Assert — allowBackorder = true cho phép giữ chỗ dẫn tới TonKhoKhaDung âm
        part.Reserve(7, allowBackorder: true);
        Assert.Equal(13, part.SoLuongDangDuTru);
        Assert.Equal(-3, part.TonKhoKhaDung);
    }

    // 2. PHU_TUNG: Consume trừ tồn vật lý + nhả giữ chỗ, chặn xuất vượt tồn vật lý gây tồn âm
    [Fact]
    public void PhuTung_Consume_DeductsStockAndReservation_AndBlocksNegativePhysicalStock()
    {
        // Arrange
        var part = PHU_TUNG.Create(
            "PT-U02", "Dây đai thang B-65", CmmsConstants.LoaiPhuTung.CoKhi,
            "B-65", "Sợi", soLuongTonHienCo: 8, mucTonToiThieu: 2);
        part.Reserve(5);

        // Act & Assert — chặn xuất vượt tồn vật lý (9 > 8) và chặn số âm
        Assert.Throws<BusinessRuleException>(() => part.Consume(actualUsed: 9, reservedToRelease: 5));
        Assert.Throws<ValidationException>(() => part.Consume(actualUsed: -1, reservedToRelease: 2));
        Assert.Equal(8, part.SoLuongTonHienCo);
        Assert.Equal(5, part.SoLuongDangDuTru);

        // Act — xuất dùng đúng định mức dự trù
        part.Consume(actualUsed: 5, reservedToRelease: 5);

        // Assert
        Assert.Equal(3, part.SoLuongTonHienCo);
        Assert.Equal(0, part.SoLuongDangDuTru);
        Assert.Equal(3, part.TonKhoKhaDung);
    }

    // 3. PHU_TUNG: Xuất vượt dự trù — strict chặn tồn khả dụng âm, allowBelowReserved cho phép và cảnh báo dưới mức tối thiểu
    [Fact]
    public void PhuTung_Consume_OverReserve_BlockedInStrictMode_AllowedWithNegativeAvailableWhenFlagged()
    {
        // Arrange: tồn = 10, 2 phiếu giữ chỗ (4 + 4 = 8)
        var part = PHU_TUNG.Create(
            "PT-U03", "Phớt chắn dầu TC", CmmsConstants.LoaiPhuTung.CoKhi,
            "30x50x8", "Cái", soLuongTonHienCo: 10, mucTonToiThieu: 4);
        part.Reserve(4);
        part.Reserve(4);

        // Act & Assert — strict chặn vì tồn còn 3 < giữ chỗ còn lại 4
        Assert.Throws<BusinessRuleException>(() => part.Consume(actualUsed: 7, reservedToRelease: 4, allowBelowReserved: false));
        Assert.Equal(10, part.SoLuongTonHienCo);
        Assert.Equal(8, part.SoLuongDangDuTru);

        // Act — duyệt xuất vượt dự trù với allowBelowReserved = true
        part.Consume(actualUsed: 7, reservedToRelease: 4, allowBelowReserved: true);

        // Assert
        Assert.Equal(3, part.SoLuongTonHienCo);
        Assert.Equal(4, part.SoLuongDangDuTru);
        Assert.Equal(-1, part.TonKhoKhaDung);
        Assert.True(part.IsDuoiMucToiThieu);
    }

    // 4. PHU_TUNG: ReleaseReservation khôi phục tồn khả dụng khi hủy phiếu, chặn nhả quá mức trừ khi clampToZero
    [Fact]
    public void PhuTung_ReleaseReservation_RestoresAvailable_AndRespectsClampToZero()
    {
        // Arrange
        var part = PHU_TUNG.Create(
            "PT-U04", "Cảm biến tiệm cận M18", CmmsConstants.LoaiPhuTung.Dien,
            "M18 PNP", "Cái", soLuongTonHienCo: 12, mucTonToiThieu: 2);
        part.Reserve(5);

        // Act & Assert — chặn số âm và chặn giải phóng quá số đang giữ chỗ
        Assert.Throws<ValidationException>(() => part.ReleaseReservation(-1));
        Assert.Throws<BusinessRuleException>(() => part.ReleaseReservation(6, clampToZero: false));

        // Act — giải phóng 3, rồi clampToZero giải phóng 5 (nhiều hơn phần còn lại 2)
        part.ReleaseReservation(3);
        Assert.Equal(2, part.SoLuongDangDuTru);
        Assert.Equal(10, part.TonKhoKhaDung);

        part.ReleaseReservation(5, clampToZero: true);

        // Assert
        Assert.Equal(0, part.SoLuongDangDuTru);
        Assert.Equal(12, part.TonKhoKhaDung);
    }

    // =========================================================================
    // NHÓM B: THIET_BI (Cây 2 cấp / Chặn xóa / Ngừng sử dụng & Event)
    // =========================================================================

    // 5. THIET_BI: Invariants domain — chặn tự làm cha chính mình, chu kỳ <= 0, trạng thái không hợp lệ
    [Fact]
    public void ThietBi_Create_EnforcesSelfParentAndDomainInvariants()
    {
        // Arrange & Act & Assert
        Assert.Throws<BusinessRuleException>(() => THIET_BI.Create(
            "TB-SELF", "Máy tự tham chiếu", "TB-SELF", "NHOM-CUM", "PX-COKHI", "BP-BAOTRI",
            "M1", "SN-1", "NSX", new DateOnly(2025, 1, 1), 30, "Mô tả"));

        Assert.Throws<ValidationException>(() => THIET_BI.Create(
            "TB-CYCLE", "Máy chu kỳ 0", null, "NHOM-CNC", "PX-COKHI", "BP-BAOTRI",
            "M1", "SN-2", "NSX", new DateOnly(2025, 1, 1), 0, "Mô tả"));

        Assert.Throws<ValidationException>(() => THIET_BI.Create(
            "TB-STATUS", "Máy trạng thái lạ", null, "NHOM-CNC", "PX-COKHI", "BP-BAOTRI",
            "M1", "SN-3", "NSX", new DateOnly(2025, 1, 1), 30, "Mô tả",
            trangThaiVanHanh: "TrangThaiKhongTonTai"));
    }

    // 6. THIET_BI: Cây tối đa 2 cấp (Máy chính -> Cụm con), chặn cấp 3 & chặn gắn vào máy cha đã NgungSuDung (0 DB)
    [Fact]
    public async Task ThietBiService_CreateAsync_EnforcesMaxTwoLevelHierarchy_AndBlocksDecommissionedParent()
    {
        // Arrange
        var repo = CreateSeededThietBiRepo();
        repo.Equipments["TB-CHA"] = CreateSampleEquipment("TB-CHA", parentId: null, nhomId: "NHOM-CNC");
        repo.Equipments["TB-CON"] = CreateSampleEquipment("TB-CON", parentId: "TB-CHA", nhomId: "NHOM-CUM");
        repo.Equipments["TB-NGUNG"] = CreateSampleEquipment("TB-NGUNG", parentId: null, nhomId: "NHOM-CNC", status: CmmsConstants.TrangThaiThietBi.NgungSuDung);

        var uow = new FakeTv1UnitOfWork();
        var svc = new ThietBiService(
            repo, uow, new FakeTv1DomainEventBus(),
            new FileStorageHelper(new FakeTv1WebHostEnvironment()), [],
            new FixedTimeProvider(new DateTime(2026, 6, 1, 8, 0, 0)));

        // Act 1 — tạo cụm con cấp 2 hợp lệ
        var okChild = await svc.CreateAsync(new ThietBiUpsertReq
        {
            ThietBiId = "TB-CON-2",
            TenThietBi = "Trục chính số 2",
            ThietBiChaId = "TB-CHA",
            NhomThietBiId = "NHOM-CUM",
            ViTriLapDatId = "PX-COKHI",
            BoPhanQuanLyId = "BP-BAOTRI",
            Model = "SP-200",
            Serial = "SN-CON-2",
            NhaSanXuat = "Fanuc",
            NgayDuaVaoSuDung = new DateOnly(2025, 6, 1),
            ChuKyBaoTriKhuyenNghiNgay = 30,
            CongDungMoTa = "Cụm trục chính",
            TrangThaiVanHanh = CmmsConstants.TrangThaiThietBi.DangHoatDong
        });

        // Act 2 — cố gắn cấp 3 vào TB-CON
        var level3 = await svc.CreateAsync(new ThietBiUpsertReq
        {
            ThietBiId = "TB-CHAU",
            TenThietBi = "Bạc đạn cấp 3",
            ThietBiChaId = "TB-CON",
            NhomThietBiId = "NHOM-CUM",
            ViTriLapDatId = "PX-COKHI",
            BoPhanQuanLyId = "BP-BAOTRI",
            Model = "BR-3",
            Serial = "SN-CHAU",
            NhaSanXuat = "SKF",
            NgayDuaVaoSuDung = new DateOnly(2025, 6, 1),
            ChuKyBaoTriKhuyenNghiNgay = 30,
            CongDungMoTa = "Cấp 3 không hợp lệ",
            TrangThaiVanHanh = CmmsConstants.TrangThaiThietBi.DangHoatDong
        });

        // Act 3 — cố gắn cụm con vào thiết bị cha đã NgungSuDung
        var decommissionedParent = await svc.CreateAsync(new ThietBiUpsertReq
        {
            ThietBiId = "TB-CON-NGUNG",
            TenThietBi = "Cụm gắn máy ngừng",
            ThietBiChaId = "TB-NGUNG",
            NhomThietBiId = "NHOM-CUM",
            ViTriLapDatId = "PX-COKHI",
            BoPhanQuanLyId = "BP-BAOTRI",
            Model = "SP-300",
            Serial = "SN-CON-NGUNG",
            NhaSanXuat = "Fanuc",
            NgayDuaVaoSuDung = new DateOnly(2025, 6, 1),
            ChuKyBaoTriKhuyenNghiNgay = 30,
            CongDungMoTa = "Không được gắn máy đã ngừng",
            TrangThaiVanHanh = CmmsConstants.TrangThaiThietBi.DangHoatDong
        });

        // Assert
        Assert.True(okChild.Success, okChild.Message);
        Assert.Equal(1, uow.SaveChangesCount);
        Assert.False(level3.Success);
        Assert.Contains("2 cấp", level3.Message);
        Assert.False(decommissionedParent.Success);
        Assert.Contains("ngừng sử dụng", decommissionedParent.Message);
    }

    // 7. THIET_BI: Chặn xóa thiết bị còn cụm con trực thuộc hoặc đã phát sinh lịch sử bảo trì (0 DB)
    [Fact]
    public async Task ThietBiService_DeleteAsync_BlocksEquipmentWithChildrenOrMaintenanceHistory()
    {
        // Arrange
        var repo = CreateSeededThietBiRepo();
        repo.Equipments["TB-CHA"] = CreateSampleEquipment("TB-CHA", parentId: null, nhomId: "NHOM-CNC");
        repo.Equipments["TB-CON"] = CreateSampleEquipment("TB-CON", parentId: "TB-CHA", nhomId: "NHOM-CUM");
        repo.Equipments["TB-HIST"] = CreateSampleEquipment("TB-HIST", parentId: null, nhomId: "NHOM-CNC");
        repo.EquipmentsWithHistory.Add("TB-HIST");

        var uow = new FakeTv1UnitOfWork();
        var svc = new ThietBiService(
            repo, uow, new FakeTv1DomainEventBus(),
            new FileStorageHelper(new FakeTv1WebHostEnvironment()), []);

        // Act
        var deleteParentRes = await svc.DeleteAsync("TB-CHA");
        var deleteHistRes = await svc.DeleteAsync("TB-HIST");

        // Assert
        Assert.False(deleteParentRes.Success);
        Assert.Contains("cụm bộ phận con", deleteParentRes.Message);
        Assert.False(deleteHistRes.Success);
        Assert.Contains("NgungSuDung", deleteHistRes.Message);
        Assert.Equal(0, uow.SaveChangesCount);
    }

    // 8. THIET_BI: Chặn ngừng sử dụng khi còn lệnh đang chạy/tạm dừng; phát EquipmentDecommissionedEvent khi hợp lệ (0 DB)
    [Fact]
    public async Task ThietBiService_UpdateTrangThaiAsync_GuardsRunningWo_AndPublishesDecommissionedEvent()
    {
        // Arrange
        var now = new DateTime(2026, 6, 1, 10, 0, 0);
        var repo = CreateSeededThietBiRepo();
        repo.Equipments["TB-BUSY"] = CreateSampleEquipment("TB-BUSY");
        repo.EquipmentsWithRunningOrPausedWo.Add("TB-BUSY");
        repo.Equipments["TB-IDLE"] = CreateSampleEquipment("TB-IDLE");

        var uow = new FakeTv1UnitOfWork();
        var eventBus = new FakeTv1DomainEventBus();
        var svc = new ThietBiService(
            repo, uow, eventBus,
            new FileStorageHelper(new FakeTv1WebHostEnvironment()), [],
            new FixedTimeProvider(now));

        // Act 1 — máy đang có lệnh chạy -> phải chặn
        var blockedRes = await svc.UpdateTrangThaiAsync("TB-BUSY", CmmsConstants.TrangThaiThietBi.NgungSuDung);

        // Act 2 — máy rảnh -> cho phép chuyển NgungSuDung và phát Domain Event
        var okRes = await svc.UpdateTrangThaiAsync("TB-IDLE", CmmsConstants.TrangThaiThietBi.NgungSuDung);

        // Assert
        Assert.False(blockedRes.Success);
        Assert.Contains("NgungSuDung", blockedRes.Message);
        Assert.Equal(CmmsConstants.TrangThaiThietBi.DangHoatDong, repo.Equipments["TB-BUSY"].TrangThaiVanHanh);

        Assert.True(okRes.Success, okRes.Message);
        Assert.Equal(CmmsConstants.TrangThaiThietBi.NgungSuDung, repo.Equipments["TB-IDLE"].TrangThaiVanHanh);
        Assert.Equal(1, uow.SaveChangesCount);
        var ev = Assert.IsType<EquipmentDecommissionedEvent>(Assert.Single(eventBus.PublishedEvents));
        Assert.Equal("TB-IDLE", ev.ThietBiId);
        Assert.Equal(now, ev.OccurredOn);
    }

    // =========================================================================
    // NHÓM C: SLA STRATEGY (Standard vs Critical vs OCP) & YEU_CAU_BAO_TRI
    // =========================================================================

    // 9. SLA Strategy: So sánh StandardSlaPolicy vs CriticalMachineStopSlaPolicy và các ca biên
    [Fact]
    public void SlaPolicies_StandardVsCriticalMachineStop_CalculateExpectedDeadlines()
    {
        // Arrange
        var submittedAt = new DateTime(2026, 6, 1, 8, 0, 0);
        var standard = new StandardSlaPolicy();
        var critical = new CriticalMachineStopSlaPolicy();

        var runningCtx = new IncidentSlaContext(2, 120, MayDangDung: false, "NHOM-CNC", submittedAt);
        var stoppedCtx = new IncidentSlaContext(2, 120, MayDangDung: true, "NHOM-CNC", submittedAt);
        var shortBaseStoppedCtx = new IncidentSlaContext(1, 12, MayDangDung: true, "NHOM-CNC", submittedAt);

        // Act & Assert
        Assert.True(standard.CanHandle(runningCtx));
        Assert.False(critical.CanHandle(runningCtx));
        Assert.Equal(submittedAt.AddMinutes(120), standard.CalculateResponseDeadline(runningCtx));

        Assert.True(critical.CanHandle(stoppedCtx));
        Assert.Equal(submittedAt.AddMinutes(60), critical.CalculateResponseDeadline(stoppedCtx));

        // Ca biên base < 15: không đẩy ngược lên 15 phút
        Assert.Equal(submittedAt.AddMinutes(12), critical.CalculateResponseDeadline(shortBaseStoppedCtx));
    }

    // 10. SLA Strategy qua YeuCauService (0 DB): Bất biến thứ tự DI & mở rộng sống theo OCP (SafetyHazardSlaPolicy)
    [Fact]
    public async Task YeuCauService_TaoYeuCauAsync_ResolvesStrategyIndependentlyOfDiOrder_AndSupportsOcp()
    {
        // Arrange — cố tình đặt StandardSlaPolicy đứng TRƯỚC CriticalMachineStopSlaPolicy & SafetyHazardSlaPolicy
        var now = new DateTime(2026, 6, 1, 9, 0, 0);
        var repo = CreateSeededYeuCauRepo();
        var uow = new FakeTv1UnitOfWork();
        var svc = new YeuCauService(
            repo, uow, new FileStorageHelper(new FakeTv1WebHostEnvironment()),
            knowledgeBasePort: null,
            timeProvider: new FixedTimeProvider(now),
            slaPolicies: [new StandardSlaPolicy(), new SafetyHazardSlaPolicy(), new CriticalMachineStopSlaPolicy()]);

        // Act 1 — Mức 2 (120 phút), máy đang dừng -> CriticalMachineStopSlaPolicy rút còn 60 phút
        var stopRes = await svc.TaoYeuCauAsync(new TaoSuaYeuCauReq
        {
            ThietBiId = "TB-CNC-01",
            MoTaTrieuChung = "Trục chính kẹt cứng dừng máy",
            MayDangDung = true,
            MucUuTienDeXuatId = 2
        }, "NV013");

        // Act 2 — Mức 1 (30 phút), máy không dừng -> SafetyHazardSlaPolicy (OCP) siết còn 10 phút
        var ocpRes = await svc.TaoYeuCauAsync(new TaoSuaYeuCauReq
        {
            ThietBiId = "TB-CNC-01",
            MoTaTrieuChung = "Rò điện tủ điều khiển nguy hiểm",
            MayDangDung = false,
            MucUuTienDeXuatId = 1
        }, "NV013");

        // Assert
        Assert.True(stopRes.Success, stopRes.Message);
        Assert.Equal(now.AddMinutes(60), stopRes.Data!.HanPhanHoi);
        Assert.Equal(CmmsConstants.TrangThaiThietBi.DungDoSuCo, repo.Equipments["TB-CNC-01"].TrangThaiVanHanh);

        Assert.True(ocpRes.Success, ocpRes.Message);
        Assert.Equal(now.AddMinutes(10), ocpRes.Data!.HanPhanHoi);
        Assert.Equal(2, uow.CommitCount);
    }

    // 11. YEU_CAU_BAO_TRI: Khóa hủy yêu cầu đã gắn Lệnh bảo trì & cờ IsQuaHanPhanHoi phản ánh đúng quá hạn SLA (0 DB)
    [Fact]
    public async Task YeuCauService_BlocksCancellingLinkedRequest_AndFlagsOverdueSlaCorrectly()
    {
        // Arrange
        var submittedAt = new DateTime(2026, 6, 1, 8, 0, 0);
        var checkNow = new DateTime(2026, 6, 1, 11, 0, 0); // Đã quá hạn 10:00
        var repo = CreateSeededYeuCauRepo();
        var yc = YEU_CAU_BAO_TRI.Create(
            "YC-202606-0001", "TB-CNC-01", "NV013", submittedAt,
            "Quá nhiệt trục chính", null, false, 2, submittedAt.AddHours(2));
        repo.Requests[yc.YeuCauId] = yc;
        repo.LinkedWorkOrderRequestIds.Add(yc.YeuCauId);

        var uow = new FakeTv1UnitOfWork();
        var svc = new YeuCauService(
            repo, uow, new FileStorageHelper(new FakeTv1WebHostEnvironment()),
            timeProvider: new FixedTimeProvider(checkNow));

        // Act
        var detailRes = await svc.GetByIdAsync(yc.YeuCauId);
        var cancelRes = await svc.HuyYeuCauAsync(yc.YeuCauId, "NV013", laTruongBp: false);

        // Assert
        Assert.True(detailRes.Success);
        Assert.True(detailRes.Data!.IsQuaHanPhanHoi);

        Assert.False(cancelRes.Success);
        Assert.Contains("lệnh bảo trì", cancelRes.Message);
        Assert.Equal(CmmsConstants.TrangThaiYeuCau.ChoTiepNhan, yc.TrangThaiYeuCau);
        Assert.Equal(0, uow.SaveChangesCount);
    }

    // =========================================================================
    // NHÓM D: CROSS-MODULE LSP (CmmsDocumentBase & DocumentSubmissionValidator)
    // =========================================================================

    // 12. Cross-Module LSP: DocumentSubmissionValidator xử lý đa hình chứng từ TV1 + TV2 không cần ép kiểu
    [Fact]
    public void DocumentSubmissionValidator_ValidatesTv1AndTv2DocumentsPolymorphically_WithoutCasting()
    {
        // Arrange
        var now = new DateTime(2026, 6, 1, 9, 0, 0);
        CmmsDocumentBase yeuCauTv1 = YEU_CAU_BAO_TRI.Create(
            "YC-LSP-01", "TB-CNC-01", "NV013", now,
            "Mất áp suất thủy lực", null, true, 1, now.AddMinutes(15));
        CmmsDocumentBase phieuXuatTv1 = PHIEU_DU_TRU_XUAT_DUNG.Create(
            "PX-LSP-01", "LBT-LSP-01", "NV003", now, "Dự trù thay phớt",
            [new CHI_TIET_PHIEU_XUAT { PhieuXuatId = "PX-LSP-01", PhuTungId = "PT-U01", SoLuongDuTru = 2 }]);
        CmmsDocumentBase phieuKhoTv1 = PHIEU_CAP_NHAT_TON_KHO.Create(
            "CNK-LSP-01", CmmsConstants.LoaiCapNhatKho.BoSungTuKhoNgoai, "KN-01", now, "NV002", "Nhập bổ sung",
            [new CHI_TIET_CAP_NHAT_TON_KHO { PhuTungId = "PT-U01", SoLuongThayDoi = 5 }]);
        CmmsDocumentBase lenhTv2 = LENH_BAO_TRI.CreateIncident(
            "LBT-LSP-01", "TB-CNC-01", "YC-LSP-01", "Xử lý mất áp suất",
            1, now, now.AddHours(2), "NV002");

        var validator = new DocumentSubmissionValidator();

        // Act
        var auditLabels = validator.ValidateBatch([yeuCauTv1, phieuXuatTv1, phieuKhoTv1, lenhTv2]);

        // Assert
        Assert.Equal(4, auditLabels.Count);
        Assert.Contains("YC-LSP-01", auditLabels[0]);
        Assert.Contains("PX-LSP-01", auditLabels[1]);
        Assert.Contains("CNK-LSP-01", auditLabels[2]);
        Assert.Contains("LBT-LSP-01", auditLabels[3]);
    }

    // 13. Cross-Module LSP & Kiểm soát chéo: Chứng từ TV1 giữ đúng hợp đồng ValidateBeforeSubmit & chặn tự duyệt
    [Fact]
    public void Tv1Documents_EnforceCrossCheckAndPolymorphicContract()
    {
        // Arrange
        var now = new DateTime(2026, 6, 1, 9, 0, 0);
        var slip = PHIEU_CAP_NHAT_TON_KHO.Create(
            "CNK-CHECK-01", CmmsConstants.LoaiCapNhatKho.DieuChinhKiemKe, null, now, "NV002", "Kiểm kê định kỳ",
            [new CHI_TIET_CAP_NHAT_TON_KHO { PhuTungId = "PT-U01", SoLuongThayDoi = -1 }]);

        // Act & Assert — kiểm soát chéo: người lập không được tự xác nhận phiếu của mình
        Assert.Throws<BusinessRuleException>(() => slip.Confirm("NV002", now.AddMinutes(5)));

        // Act — người khác xác nhận hợp lệ -> trạng thái và nhãn audit cập nhật nhất quán qua lớp cha CmmsDocumentBase
        slip.Confirm("NV001", now.AddMinutes(10));
        CmmsDocumentBase asBase = slip;

        // Assert
        Assert.Equal("CNK-CHECK-01", asBase.DocumentCode);
        Assert.Equal(CmmsConstants.TrangThaiCapNhatKho.DaXacNhan, asBase.Status);
        Assert.Contains(CmmsConstants.TrangThaiCapNhatKho.DaXacNhan, asBase.GetAuditLabel());
    }

    // =========================================================================
    // NHÓM E: MOCK PORTS TV2 (IWorkOrderPort & IKnowledgeBaseQueryPort — 0 DB)
    // =========================================================================

    // 14. Mock IWorkOrderPort (TV2 -> TV1): KhoService chặn lập phiếu dự trù khi lệnh không tồn tại hoặc đã đóng/hủy
    [Theory]
    [InlineData(null, "Không tìm thấy lệnh bảo trì")]
    [InlineData(CmmsConstants.TrangThaiLenh.DaDong, "Không thể lập phiếu dự trù")]
    [InlineData(CmmsConstants.TrangThaiLenh.DaHuy, "Không thể lập phiếu dự trù")]
    public async Task KhoService_TaoPhieuDuTruAsync_UsesMockWorkOrderPort_BlocksMissingOrClosedWorkOrder(
        string? mockedStatus, string expectedMessagePart)
    {
        // Arrange
        var repo = new FakeKhoRepository();
        repo.Parts["PT-U01"] = PHU_TUNG.Create("PT-U01", "Vòng bi 6205", CmmsConstants.LoaiPhuTung.CoKhi, "25x52x15", "Cái", 10, 2);

        var uow = new FakeTv1UnitOfWork();
        var mockWoPort = new MockWorkOrderPort();
        if (mockedStatus != null)
            mockWoPort.SetStatus("LBT-MOCK-01", mockedStatus);

        var svc = new KhoService(
            repo, uow, new FakeTv1AuditWriter(),
            new FixedTimeProvider(new DateTime(2026, 6, 1, 9, 0, 0)),
            invOptions: null,
            workOrderPort: mockWoPort);

        // Act
        var res = await svc.TaoPhieuDuTruAsync(new TaoPhieuDuTruReq
        {
            LenhBaoTriId = "LBT-MOCK-01",
            GhiChu = "Thử lập phiếu trên lệnh không hợp lệ",
            ChiTiet = [new ChiTietDuTruItemReq { PhuTungId = "PT-U01", SoLuongDuTru = 2 }]
        }, "NV003");

        // Assert
        Assert.False(res.Success);
        Assert.Contains(expectedMessagePart, res.Message);
        Assert.Contains("LBT-MOCK-01", mockWoPort.QueriedIds);
        Assert.Equal(0, repo.Parts["PT-U01"].SoLuongDangDuTru);
        Assert.Equal(0, uow.CommitCount);
    }

    // 15. Mock IWorkOrderPort (TV2 -> TV1): KhoService cho phép lập phiếu dự trù và giữ chỗ khi lệnh đang thực hiện
    [Fact]
    public async Task KhoService_TaoPhieuDuTruAsync_UsesMockWorkOrderPort_ReservesStockForActiveWorkOrder()
    {
        // Arrange
        var now = new DateTime(2026, 6, 1, 9, 30, 0);
        var repo = new FakeKhoRepository();
        repo.Parts["PT-U01"] = PHU_TUNG.Create("PT-U01", "Vòng bi 6205", CmmsConstants.LoaiPhuTung.CoKhi, "25x52x15", "Cái", 10, 2);

        var wo = LENH_BAO_TRI.CreateIncident(
            "LBT-MOCK-OK", "TB-CNC-01", "YC-01", "Thay vòng bi trục chính",
            2, now, now.AddHours(2), "NV002");
        wo.AssignTechnician("NV003", "NV002", now, now.AddHours(2), CmmsConstants.VaiTroTrongLenh.ThoChinh, now);
        wo.StartOrResume(now);
        repo.WorkOrders[wo.LenhBaoTriId] = wo;

        var uow = new FakeTv1UnitOfWork();
        var mockWoPort = new MockWorkOrderPort();
        mockWoPort.SetStatus("LBT-MOCK-OK", CmmsConstants.TrangThaiLenh.DangThucHien);
        mockWoPort.AssignTechnician("LBT-MOCK-OK", "NV003");

        var svc = new KhoService(
            repo, uow, new FakeTv1AuditWriter(),
            new FixedTimeProvider(now),
            invOptions: null,
            workOrderPort: mockWoPort);

        // Act
        var res = await svc.TaoPhieuDuTruAsync(new TaoPhieuDuTruReq
        {
            LenhBaoTriId = "LBT-MOCK-OK",
            GhiChu = "Dự trù vòng bi trục chính",
            ChiTiet = [new ChiTietDuTruItemReq { PhuTungId = "PT-U01", SoLuongDuTru = 3 }]
        }, "NV003");

        // Assert
        Assert.True(res.Success, res.Message);
        Assert.Contains("LBT-MOCK-OK", mockWoPort.QueriedIds);
        Assert.Equal(3, repo.Parts["PT-U01"].SoLuongDangDuTru);
        Assert.Equal(7, repo.Parts["PT-U01"].TonKhoKhaDung);
        Assert.Equal(1, uow.CommitCount);
        Assert.Single(repo.IssueSlips);
    }

    // 16. Mock IKnowledgeBaseQueryPort (TV2 -> TV1): YeuCauService truyền đúng nhóm thiết bị và bỏ qua khi mô tả rỗng
    [Fact]
    public async Task YeuCauService_GoiYMaLoiAsync_UsesMockKnowledgeBaseQueryPort_PassesGroupAndSkipsBlankQuery()
    {
        // Arrange
        var repo = CreateSeededYeuCauRepo();
        var mockKbPort = new MockKnowledgeBaseQueryPort
        {
            CannedResults =
            [
                new FaultCodeDetailDto
                {
                    MaLoiId = "LOI-QUA-NHIET",
                    TenLoaiSuCo = "Quá nhiệt động cơ trục chính",
                    MoTaDauHieu = "Nhiệt độ vượt ngưỡng 80 độ C"
                }
            ]
        };

        var svc = new YeuCauService(
            repo, new FakeTv1UnitOfWork(),
            new FileStorageHelper(new FakeTv1WebHostEnvironment()),
            knowledgeBasePort: mockKbPort);

        // Act 1 — mô tả rỗng không gọi port
        var emptyRes = await svc.GoiYMaLoiAsync("   ", "TB-CNC-01");

        // Act 2 — mô tả hợp lệ -> gọi port với NhomThietBiId của TB-CNC-01
        var validRes = await svc.GoiYMaLoiAsync("  Động cơ nóng bất thường  ", "TB-CNC-01");

        // Assert
        Assert.True(emptyRes.Success);
        Assert.Empty(emptyRes.Data!);
        Assert.Equal(1, mockKbPort.CallCount);

        Assert.True(validRes.Success);
        var suggested = Assert.Single(validRes.Data!);
        Assert.Equal("LOI-QUA-NHIET", suggested.MaLoiId);
        Assert.Equal("Động cơ nóng bất thường", mockKbPort.LastQuery);
        Assert.Equal("NHOM-CNC", mockKbPort.LastNhomThietBiId);
    }
}

using System.Text;
using System.Text.RegularExpressions;
using CMMS.Backend.Domain.States.LenhBaoTri;
using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Helpers.Exporters;
using CMMS.Backend.Helpers.Search;
using CMMS.Backend.Repositories.Adapters;
using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Events;
using CMMS.Backend.Services.Implementations;
using CMMS.Backend.Services.Interfaces;
using CMMS.Backend.Tests.Fixtures;
using CMMS.Shared.Domain.Abstractions;
using CMMS.Shared.DTOs;
using CMMS.Shared.Enums;
using CMMS.Shared.Policies;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.FileProviders;
using Xunit;

namespace CMMS.Backend.Tests.Integration;

[Trait("Category", "Integration")]
public sealed class CrossModuleRollbackAndParityTests
{
    private static readonly DateTime SeedPeriodStart = new(2026, 1, 1, 0, 0, 0);
    private static readonly DateTime SeedPeriodEnd = new(2026, 11, 30, 23, 59, 59);

    // 1. Cross-Module Relational SQLite Rollback #1: WorkOrderClosed mutations across TV1 & TV2 revert completely on failure
    [Fact]
    public async Task CloseWorkOrder_FailureBeforeCommit_RollsBackCrossModuleTv1AndTv2Changes()
    {
        using var h = new TestDbContextHandle();
        var now = new DateTime(2026, 6, 15, 10, 0, 0);

        var tb = h.Db.THIET_BI.Single(t => t.ThietBiId == "TB-CNC-01");
        tb.UpdateStatus(CmmsConstants.TrangThaiThietBi.DangBaoTri);

        var yc = YEU_CAU_BAO_TRI.Create(
            "YC-ROLL-01", "TB-CNC-01", "NV013", now.AddHours(-3),
            "Kiểm tra trục chính", null, false, 2, now.AddHours(-1));
        yc.ForceStateForAuditSeed(
            CmmsConstants.TrangThaiYeuCau.DangXuLy,
            mucUuTienChinhThucId: 2,
            maLoiId: "LOI-QUA-NHIET",
            nguoiDuyetId: "NV002",
            thoiDiemDuyet: now.AddHours(-2));
        h.Db.YEU_CAU_BAO_TRI.Add(yc);

        var plan = KE_HOACH_BAO_TRI.Create(
            "KH-ROLL-01", "PM trục chính", "TB-CNC-01", "CK-CNC-01",
            CmmsConstants.DonViChuKy.Ngay, 30, 3, 60,
            new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 15), null);
        h.Db.KE_HOACH_BAO_TRI.Add(plan);

        var wo = LENH_BAO_TRI.CreateIncident(
            "WO-ROLL-01", "TB-CNC-01", "YC-ROLL-01", "Sửa chữa sự cố", 2,
            now.AddHours(-2), now.AddHours(1), "NV002");
        wo.AssignTechnician("NV003", "NV002", now.AddHours(-2), now.AddHours(1), "Chinh", now.AddHours(-2));
        wo.StartOrResume(now.AddHours(-2));
        wo.Complete(now.AddHours(-1));
        wo.AcceptHandover("NV003", "NV013", CmmsConstants.TinhTrangSauBaoTri.DatChuan, "OK", now.AddMinutes(-30));
        h.Db.LENH_BAO_TRI.Add(wo);
        h.Db.SaveChanges();

        await using var uow = new EfUnitOfWork(h.Db);
        var handler = new WorkOrderLifecycleCrossModuleHandler(
            h.Db, new EfEquipmentPort(h.Db), new EfKhoInventoryPort(h.Db));

        await uow.BeginTransactionAsync();
        wo.Close("NV002");
        await handler.HandleAsync(new WorkOrderClosedEvent(
            wo.LenhBaoTriId, wo.ThietBiId, wo.LoaiLenh, "DatChuan", yc.YeuCauId, plan.KeHoachId, now));
        await uow.SaveChangesAsync();

        // Simulate downstream failure (e.g., Audit/Notification exception) before commit
        await uow.RollbackAsync();

        // Reload via AsNoTracking from SQLite connection to confirm zero partial persistence
        h.Db.ChangeTracker.Clear();
        var reloadedWo = await h.Db.LENH_BAO_TRI.AsNoTracking().SingleAsync(w => w.LenhBaoTriId == "WO-ROLL-01");
        var reloadedTb = await h.Db.THIET_BI.AsNoTracking().SingleAsync(t => t.ThietBiId == "TB-CNC-01");
        var reloadedYc = await h.Db.YEU_CAU_BAO_TRI.AsNoTracking().SingleAsync(y => y.YeuCauId == "YC-ROLL-01");
        var reloadedPlan = await h.Db.KE_HOACH_BAO_TRI.AsNoTracking().SingleAsync(k => k.KeHoachId == "KH-ROLL-01");

        Assert.Equal(CmmsConstants.TrangThaiLenh.DaNghiemThu, reloadedWo.TrangThaiLenh);
        Assert.Equal(CmmsConstants.TrangThaiThietBi.DangBaoTri, reloadedTb.TrangThaiVanHanh);
        Assert.Equal(CmmsConstants.TrangThaiYeuCau.DangXuLy, reloadedYc.TrangThaiYeuCau);
        Assert.Null(reloadedPlan.NgayHoanThanhGanNhat);
    }

    // 1b. Real Service Rollback (kills mutation removing await _uow.RollbackAsync() in LenhBaoTriService.DongLenhAsync)
    [Fact]
    public async Task DongLenhAsync_AuditFailureBeforeCommit_RollsBackAllFourTables()
    {
        using var h = new TestDbContextHandle();
        var now = new DateTime(2026, 6, 15, 10, 0, 0);

        var tb = h.Db.THIET_BI.Single(t => t.ThietBiId == "TB-CNC-01");
        tb.UpdateStatus(CmmsConstants.TrangThaiThietBi.DangBaoTri);

        var yc = YEU_CAU_BAO_TRI.Create(
            "YC-ROLL-03", "TB-CNC-01", "NV013", now.AddHours(-3),
            "Kiểm tra trục chính (service rollback)", null, false, 2, now.AddHours(-1));
        yc.ForceStateForAuditSeed(
            CmmsConstants.TrangThaiYeuCau.DangXuLy,
            mucUuTienChinhThucId: 2,
            maLoiId: "LOI-QUA-NHIET",
            nguoiDuyetId: "NV002",
            thoiDiemDuyet: now.AddHours(-2));
        h.Db.YEU_CAU_BAO_TRI.Add(yc);

        var plan = KE_HOACH_BAO_TRI.Create(
            "KH-ROLL-03", "PM trục chính (service rollback)", "TB-CNC-01", "CK-CNC-01",
            CmmsConstants.DonViChuKy.Ngay, 30, 3, 60,
            new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 15), null);
        h.Db.KE_HOACH_BAO_TRI.Add(plan);

        var wo = LENH_BAO_TRI.CreateIncident(
            "WO-ROLL-03", "TB-CNC-01", "YC-ROLL-03", "Sửa chữa sự cố", 2,
            now.AddHours(-2), now.AddHours(1), "NV002");
        wo.AssignTechnician("NV003", "NV002", now.AddHours(-2), now.AddHours(1), "Chinh", now.AddHours(-2));
        wo.StartOrResume(now.AddHours(-2));
        wo.Complete(now.AddHours(-1));
        wo.AcceptHandover("NV003", "NV013", CmmsConstants.TinhTrangSauBaoTri.DatChuan, "OK", now.AddMinutes(-30));
        h.Db.LENH_BAO_TRI.Add(wo);
        h.Db.SaveChanges();

        var handler = new WorkOrderLifecycleCrossModuleHandler(
            h.Db, new EfEquipmentPort(h.Db), new EfKhoInventoryPort(h.Db));
        var service = new LenhBaoTriService(
            new EfLenhBaoTriRepository(h.Db),
            new EfUnitOfWork(h.Db),
            new EfKhoInventoryPort(h.Db),
            new EfEquipmentPort(h.Db),
            new DirectDomainEventBus(handler),
            new WorkOrderStateRegistry(),
            new DocumentSubmissionValidator(),
            new ThrowingAuditWriter());

        var result = await service.DongLenhAsync("WO-ROLL-03", "NV002", actorTaiKhoanId: 1);

        Assert.False(result.Success);
        Assert.Contains("Simulated audit failure", result.Message, StringComparison.Ordinal);

        // Reload via AsNoTracking on the same SQLite connection: if RollbackAsync() is removed,
        // the uncommitted writes flushed by SaveChangesAsync() remain visible and these assertions FAIL.
        h.Db.ChangeTracker.Clear();
        var reloadedWo = await h.Db.LENH_BAO_TRI.AsNoTracking().SingleAsync(w => w.LenhBaoTriId == "WO-ROLL-03");
        var reloadedTb = await h.Db.THIET_BI.AsNoTracking().SingleAsync(t => t.ThietBiId == "TB-CNC-01");
        var reloadedYc = await h.Db.YEU_CAU_BAO_TRI.AsNoTracking().SingleAsync(y => y.YeuCauId == "YC-ROLL-03");
        var reloadedPlan = await h.Db.KE_HOACH_BAO_TRI.AsNoTracking().SingleAsync(k => k.KeHoachId == "KH-ROLL-03");

        Assert.Equal(CmmsConstants.TrangThaiLenh.DaNghiemThu, reloadedWo.TrangThaiLenh);
        Assert.Equal(CmmsConstants.TrangThaiThietBi.DangBaoTri, reloadedTb.TrangThaiVanHanh);
        Assert.Equal(CmmsConstants.TrangThaiYeuCau.DangXuLy, reloadedYc.TrangThaiYeuCau);
        Assert.Null(reloadedPlan.NgayHoanThanhGanNhat);
    }

    private sealed class ThrowingAuditWriter : IAuditWriter
    {
        public Task WriteAsync(int? taiKhoanId, string loaiThaoTac, string? doiTuongTacDong, string moTaChiTiet)
            => throw new InvalidOperationException("Simulated audit failure before commit.");
    }

    // 2. Cross-Module Relational SQLite Rollback #2: Cancelling WO reverts reserved Kho stock & slip status on rollback
    [Fact]
    public async Task CancelWorkOrder_FailureBeforeCommit_RollsBackKhoReservationAndWorkOrder()
    {
        using var h = new TestDbContextHandle();
        var now = new DateTime(2026, 6, 15, 11, 0, 0);

        var part = h.Db.PHU_TUNG.Single(p => p.PhuTungId == "PT-VB-6205");
        part.Reserve(4);

        var plan = KE_HOACH_BAO_TRI.Create(
            "KH-ROLL-02", "PM vòng bi", "TB-CNC-01", "CK-CNC-01",
            CmmsConstants.DonViChuKy.Ngay, 30, 3, 60,
            new DateOnly(2026, 6, 1), new DateOnly(2026, 6, 15), null);
        h.Db.KE_HOACH_BAO_TRI.Add(plan);

        var wo = LENH_BAO_TRI.CreatePreventive(
            "WO-ROLL-02", "TB-CNC-01", plan.KeHoachId,
            "Thay vòng bi định kỳ", 2, now, now.AddHours(2), "NV002");
        wo.AssignTechnician("NV003", "NV002", now, now.AddHours(2), "Chinh", now);
        h.Db.LENH_BAO_TRI.Add(wo);

        var slip = PHIEU_DU_TRU_XUAT_DUNG.Create(
            "PX-ROLL-02", "WO-ROLL-02", "NV002", now, null,
            [
                new CHI_TIET_PHIEU_XUAT
                {
                    PhieuXuatId = "PX-ROLL-02",
                    PhuTungId = "PT-VB-6205",
                    SoLuongDuTru = 4
                }
            ]);
        h.Db.PHIEU_DU_TRU_XUAT_DUNG.Add(slip);
        h.Db.SaveChanges();

        await using var uow = new EfUnitOfWork(h.Db);
        var handler = new WorkOrderLifecycleCrossModuleHandler(
            h.Db, new EfEquipmentPort(h.Db), new EfKhoInventoryPort(h.Db));

        await uow.BeginTransactionAsync();
        wo.Cancel("Kiểm tra rollback liên phân hệ");
        await handler.HandleAsync(new WorkOrderCancelledEvent(wo.LenhBaoTriId, wo.ThietBiId, null, now));
        await uow.SaveChangesAsync();

        // Rollback before Commit -> both Kho slip/part reservation and WO cancel must undo cleanly
        await uow.RollbackAsync();

        h.Db.ChangeTracker.Clear();
        var reloadedPart = await h.Db.PHU_TUNG.AsNoTracking().SingleAsync(p => p.PhuTungId == "PT-VB-6205");
        var reloadedSlip = await h.Db.PHIEU_DU_TRU_XUAT_DUNG.AsNoTracking().SingleAsync(s => s.PhieuXuatId == "PX-ROLL-02");
        var reloadedWo = await h.Db.LENH_BAO_TRI.AsNoTracking().SingleAsync(w => w.LenhBaoTriId == "WO-ROLL-02");

        Assert.Equal(4m, reloadedPart.SoLuongDangDuTru);
        Assert.Equal(CmmsConstants.TrangThaiPhieuXuat.DangDuTru, reloadedSlip.TrangThaiPhieu);
        Assert.Equal(CmmsConstants.TrangThaiLenh.DaPhanCong, reloadedWo.TrangThaiLenh);
    }

    // 3. Cross-Module Event Handler verification: EquipmentDecommissionedEvent deactivates all active/paused PM plans
    [Fact]
    public async Task PublishEquipmentDecommissionedEvent_ViaDomainEventBus_DeactivatesActiveAndPausedPmPlans()
    {
        using var h = new TestDbContextHandle();
        var now = new DateTime(2026, 6, 15, 14, 0, 0);

        var p1 = KE_HOACH_BAO_TRI.Create(
            "KH-DECOM-01", "PM Đang áp dụng", "TB-CNC-01", "CK-CNC-01",
            CmmsConstants.DonViChuKy.Thang, 1, 3, 60,
            new DateOnly(2026, 6, 1), new DateOnly(2026, 7, 1), null,
            CmmsConstants.TrangThaiKeHoach.DangApDung);
        var p2 = KE_HOACH_BAO_TRI.Create(
            "KH-DECOM-02", "PM Tạm dừng", "TB-CNC-01", "CK-CNC-01",
            CmmsConstants.DonViChuKy.Thang, 3, 3, 60,
            new DateOnly(2026, 6, 1), new DateOnly(2026, 9, 1), null,
            CmmsConstants.TrangThaiKeHoach.TamDung);
        h.Db.KE_HOACH_BAO_TRI.AddRange(p1, p2);
        h.Db.SaveChanges();

        var handler = new WorkOrderLifecycleCrossModuleHandler(
            h.Db, new EfEquipmentPort(h.Db), new EfKhoInventoryPort(h.Db));
        var bus = new DirectDomainEventBus(handler);

        await bus.PublishAsync(new EquipmentDecommissionedEvent("TB-CNC-01", "NV002", now));
        await h.Db.SaveChangesAsync();

        h.Db.ChangeTracker.Clear();
        var plans = await h.Db.KE_HOACH_BAO_TRI.AsNoTracking()
            .Where(k => k.ThietBiId == "TB-CNC-01")
            .ToListAsync();

        Assert.Equal(2, plans.Count);
        Assert.All(plans, p => Assert.Equal(CmmsConstants.TrangThaiKeHoach.NgungApDung, p.TrangThaiKeHoach));
    }

    // 4. Full Seed Parity #1: Load entire Database/seed_data.sql into SQLite and assert BC1 metrics match bang-doi-chung-bao-cao.md
    [Fact]
    public async Task SeedData_Full1793Lines_Bc1SummaryMetrics_MatchAuditGroundTruth()
    {
        using var seeded = CreateFullSeededContext();
        var svc = new BaoCaoService(seeded.Db, [new ExcelReportExporter(), new PdfReportExporter()]);

        var res = await svc.GetBc1TongHopAsync(new ReportFilterReq
        {
            TuNgay = SeedPeriodStart,
            DenNgay = SeedPeriodEnd
        });

        Assert.True(res.Success);
        var bc1 = res.Data!;
        Assert.Equal(25, bc1.ThietBiTheoTrangThai.Sum(x => x.SoLuong));
        Assert.Equal(23, bc1.ThietBiTheoTrangThai.Single(x => x.TrangThai == CmmsConstants.TrangThaiThietBi.DangHoatDong).SoLuong);
        Assert.Equal(2, bc1.ThietBiTheoTrangThai.Single(x => x.TrangThai == CmmsConstants.TrangThaiThietBi.DungDoSuCo).SoLuong);

        Assert.Equal(90, bc1.YeuCauTheoTrangThai.Sum(x => x.SoLuong));
        Assert.Equal(88, bc1.YeuCauTheoTrangThai.Single(x => x.TrangThai == CmmsConstants.TrangThaiYeuCau.HoanThanh).SoLuong);

        Assert.Equal(218, bc1.LenhTheoTrangThai.Single(x => x.TrangThai == CmmsConstants.TrangThaiLenh.DaDong).SoLuong);
        Assert.Equal(130, bc1.LenhTheoLoai.Single(x => x.TrangThai == CmmsConstants.LoaiLenh.BaoTriPhongNgua).SoLuong);
        Assert.Equal(88, bc1.LenhTheoLoai.Single(x => x.TrangThai == CmmsConstants.LoaiLenh.BaoTriSuCo).SoLuong);

        Assert.Equal(130, bc1.SoKeHoachPmDungHan);
        Assert.Equal(0, bc1.SoKeHoachPmTreHan);
        Assert.Equal(100.0, bc1.TyLePmDungHanPhanTram, 1);
        Assert.Equal(291.94m, bc1.TongGioCongKtv);
        Assert.Equal(71.63, bc1.TongGioDungMaySuCo, 2);
        Assert.Equal(307m, bc1.TongSoLuongPhuTungXuat);
    }

    // 5. Full Seed Parity #2: Verify BC7 (16 parts, 114 slips, 299 reserved / 307 issued, 8 discrepancies) & KB (88 closed / 8 curated / 80 pending)
    [Fact]
    public async Task SeedData_Full1793Lines_Bc7AndKnowledgeBaseMetrics_MatchAuditGroundTruth()
    {
        using var seeded = CreateFullSeededContext();
        var bcSvc = new BaoCaoService(seeded.Db, [new ExcelReportExporter(), new PdfReportExporter()]);

        var bc7Res = await bcSvc.GetBc7XuatTonDoiChieuAsync(new ReportFilterReq
        {
            TuNgay = SeedPeriodStart,
            DenNgay = SeedPeriodEnd
        });

        Assert.True(bc7Res.Success);
        var bc7 = bc7Res.Data!;
        Assert.Equal(16, bc7.BienDongTheoPhuTung.Count);
        Assert.Equal(114, bc7.DoiChieuDuTruThucDung.Count);
        Assert.Equal(299m, bc7.DoiChieuDuTruThucDung.Sum(x => x.SoLuongDuTru));
        Assert.Equal(307m, bc7.DoiChieuDuTruThucDung.Sum(x => x.SoLuongThucDung));
        Assert.Equal(8, bc7.DoiChieuDuTruThucDung.Count(x => x.ChenhLech != 0));

        var kbSvc = new KnowledgeBaseService(
            new EfKnowledgeBaseRepository(seeded.Db),
            new EfUnitOfWork(seeded.Db),
            new WeightedNaturalSearchStrategy(),
            new DocumentSubmissionValidator(),
            new InProcessDomainEventBus(
                new FakeEmptyServiceProvider(),
                Microsoft.Extensions.Logging.Abstractions.NullLogger<InProcessDomainEventBus>.Instance),
            new FakeAuditWriterForParity(),
            [new ExcelReportExporter(), new PdfReportExporter()]);

        var curatedRes = await kbSvc.SearchKnowledgeBaseAsync(null);
        var pendingReviewRes = await kbSvc.ReviewClosedIncidentReportsAsync(null, curationStatus: "pending");
        var allClosedRes = await kbSvc.ReviewClosedIncidentReportsAsync(null, curationStatus: "all");
        var faultsRes = await kbSvc.SearchFaultCodesAsync(null);

        Assert.True(curatedRes.Success);
        Assert.Equal(8, curatedRes.Data!.TotalMatched);
        Assert.Equal(80, pendingReviewRes.Data!.TotalMatched);
        Assert.Equal(88, allClosedRes.Data!.TotalMatched);
        Assert.Equal(15, faultsRes.Data!.Count);
        Assert.Equal(13, faultsRes.Data.Count(f => f.TrangThaiDuyet == CmmsConstants.TrangThaiDuyetMaLoi.DaDuyet));
        Assert.Equal(2, faultsRes.Data.Count(f => f.TrangThaiDuyet == CmmsConstants.TrangThaiDuyetMaLoi.ChoDuyet));
    }

    // 6. CmmsDbContext mapping compatibility with ALL 7 TV1 private set entities from tv1-2212
    [Fact]
    public async Task CmmsDbContext_PrivateSetMappings_RoundTripAndTrackMutationsCorrectly()
    {
        using var h = new TestDbContextHandle();
        var now = new DateTime(2026, 12, 22, 10, 0, 0);

        // Verify [NotMapped] base/computed properties are excluded and shadow properties remain intact
        var ycMeta = h.Db.Model.FindEntityType(typeof(YEU_CAU_BAO_TRI))!;
        Assert.Null(ycMeta.FindProperty(nameof(CmmsDocumentBase.DocumentCode)));
        Assert.Null(ycMeta.FindProperty(nameof(CmmsDocumentBase.Status)));
        Assert.Null(ycMeta.FindProperty(nameof(CmmsDocumentBase.CreatedAt)));

        var ptMeta = h.Db.Model.FindEntityType(typeof(PHU_TUNG))!;
        Assert.Null(ptMeta.FindProperty(nameof(PHU_TUNG.TonKhoKhaDung)));
        Assert.Null(ptMeta.FindProperty(nameof(PHU_TUNG.IsDuoiMucToiThieu)));
        Assert.NotNull(ptMeta.FindProperty("RowVersion"));
        Assert.True(ptMeta.FindProperty("RowVersion")!.IsConcurrencyToken);

        var pxMeta = h.Db.Model.FindEntityType(typeof(PHIEU_DU_TRU_XUAT_DUNG))!;
        Assert.Null(pxMeta.FindProperty(nameof(CmmsDocumentBase.DocumentCode)));
        Assert.Null(pxMeta.FindProperty(nameof(CmmsDocumentBase.Status)));
        Assert.Null(pxMeta.FindProperty(nameof(CmmsDocumentBase.CreatedAt)));

        var cnkMeta = h.Db.Model.FindEntityType(typeof(PHIEU_CAP_NHAT_TON_KHO))!;
        Assert.Null(cnkMeta.FindProperty(nameof(CmmsDocumentBase.DocumentCode)));
        Assert.Null(cnkMeta.FindProperty(nameof(CmmsDocumentBase.Status)));
        Assert.Null(cnkMeta.FindProperty(nameof(CmmsDocumentBase.CreatedAt)));

        var bcscMeta = h.Db.Model.FindEntityType(typeof(BAO_CAO_SU_CO))!;
        Assert.Null(bcscMeta.FindProperty(nameof(BAO_CAO_SU_CO.DowntimeHours)));
        Assert.NotNull(bcscMeta.FindProperty("LaBaiHocTieuBieu"));

        // Insert all 7 TV1 private-set entities & TV2 LENH_BAO_TRI
        var tb = THIET_BI.Create(
            "TB-MAP-01", "Máy kiểm thử mapping", null, "NHOM-TIEN-CNC",
            "DC-CNC-01", "DC-CNC-01", "M-MAP", "SN-MAP-01", "Doosan",
            new DateOnly(2026, 1, 1), 30, "Kiểm thử EF Core");
        var yc = YEU_CAU_BAO_TRI.Create("YC-MAP-01", "TB-MAP-01", "NV013", now, "Lỗi cảm biến", null, true, 1, now.AddMinutes(30));
        var pt = PHU_TUNG.Create("PT-MAP-01", "Cảm biến tiệm cận", "Dien", "M12", "Cái", 10, 2, "Test mapping");
        var dm = DINH_MUC_LINH_KIEN.Create("TB-MAP-01", "PT-MAP-01", 2, true, "Trục chính");
        var cnk = PHIEU_CAP_NHAT_TON_KHO.Create(
            "CNK-MAP-01",
            CmmsConstants.LoaiCapNhatKho.BoSungTuKhoNgoai,
            "EXT-01",
            now,
            "NV002",
            "Nhập bổ sung",
            [new CHI_TIET_CAP_NHAT_TON_KHO { PhuTungId = "PT-MAP-01", SoLuongThayDoi = 5 }]);
        var wo = LENH_BAO_TRI.CreateIncident("WO-MAP-01", "TB-MAP-01", "YC-MAP-01", "Thay cảm biến", 1, now, now.AddHours(2), "NV002");
        var px = PHIEU_DU_TRU_XUAT_DUNG.Create(
            "PX-MAP-01",
            "WO-MAP-01",
            "NV002",
            now,
            "Giữ chỗ cảm biến",
            [new CHI_TIET_PHIEU_XUAT { PhieuXuatId = "PX-MAP-01", PhuTungId = "PT-MAP-01", SoLuongDuTru = 2 }]);
        var bcsc = BAO_CAO_SU_CO.Create(
            "WO-MAP-01", "LOI-QUA-NHIET", true, now, now.AddMinutes(45),
            "Cảm biến lỗi", "Đứt dây", 40, "Thay mới", "NV003");

        h.Db.THIET_BI.Add(tb);
        h.Db.YEU_CAU_BAO_TRI.Add(yc);
        h.Db.PHU_TUNG.Add(pt);
        h.Db.DINH_MUC_LINH_KIEN.Add(dm);
        h.Db.PHIEU_CAP_NHAT_TON_KHO.Add(cnk);
        h.Db.LENH_BAO_TRI.Add(wo);
        h.Db.PHIEU_DU_TRU_XUAT_DUNG.Add(px);
        h.Db.BAO_CAO_SU_CO.Add(bcsc);
        await h.Db.SaveChangesAsync();

        // Clear tracker -> verify EF Core materializes private-set properties & navigations cleanly
        h.Db.ChangeTracker.Clear();

        var loadedTb = await h.Db.THIET_BI.Include(t => t.DinhMucLinhKiens).SingleAsync(t => t.ThietBiId == "TB-MAP-01");
        var loadedYc = await h.Db.YEU_CAU_BAO_TRI.SingleAsync(y => y.YeuCauId == "YC-MAP-01");
        var loadedPt = await h.Db.PHU_TUNG.SingleAsync(p => p.PhuTungId == "PT-MAP-01");
        var loadedDm = await h.Db.DINH_MUC_LINH_KIEN.SingleAsync(d => d.ThietBiId == "TB-MAP-01" && d.PhuTungId == "PT-MAP-01");
        var loadedCnk = await h.Db.PHIEU_CAP_NHAT_TON_KHO.Include(p => p.ChiTiets).SingleAsync(p => p.PhieuCapNhatId == "CNK-MAP-01");
        var loadedPx = await h.Db.PHIEU_DU_TRU_XUAT_DUNG
            .Include(p => p.ChiTiets)
            .Include(p => p.LenhBaoTri)
            .SingleAsync(p => p.PhieuXuatId == "PX-MAP-01");
        var loadedBcsc = await h.Db.BAO_CAO_SU_CO.SingleAsync(b => b.LenhBaoTriId == "WO-MAP-01");

        Assert.Single(loadedTb.DinhMucLinhKiens);
        Assert.Equal("YC-MAP-01", loadedYc.YeuCauId);
        Assert.Equal(CmmsConstants.TrangThaiYeuCau.ChoTiepNhan, loadedYc.TrangThaiYeuCau);
        Assert.Equal(10m, loadedPt.SoLuongTonHienCo);
        Assert.Equal(1, h.Db.Entry(loadedPt).Property<int>("RowVersion").CurrentValue);
        Assert.Equal(2m, loadedDm.SoLuongDinhMuc);
        Assert.Single(loadedCnk.ChiTiets);
        Assert.Single(loadedPx.ChiTiets);
        Assert.Equal("WO-MAP-01", loadedPx.LenhBaoTri.LenhBaoTriId);
        Assert.False(h.Db.Entry(loadedBcsc).Property<bool>("LaBaiHocTieuBieu").CurrentValue);

        // Mutate through domain methods -> verify EF tracks changes & bumps shadow RowVersion on PHU_TUNG
        loadedTb.UpdateStatus(CmmsConstants.TrangThaiThietBi.DangBaoTri);
        loadedYc.Approve("NV002", now.AddMinutes(5), 1, CmmsConstants.HuongXuLy.SuaChuaKhanCap, "LOI-QUA-NHIET", "Duyệt");
        loadedPt.Reserve(2);
        loadedDm.Update(3, true, "Ổ trục chính");
        loadedCnk.Confirm("NV013", now.AddMinutes(10));
        loadedPx.SubmitActualUsage("NV003", now.AddMinutes(30), vuotDuTru: false);
        loadedBcsc.UpdateReport("LOI-QUA-NHIET", true, now, now.AddHours(1), "Hỏng cảm biến", "Đứt cáp", 50, "Thay mới", "NV003");
        h.Db.Entry(loadedBcsc).Property<bool>("LaBaiHocTieuBieu").CurrentValue = true;
        await h.Db.SaveChangesAsync();

        Assert.Equal(2, h.Db.Entry(loadedPt).Property<int>("RowVersion").CurrentValue);

        h.Db.ChangeTracker.Clear();
        var afterTb = await h.Db.THIET_BI.AsNoTracking().SingleAsync(t => t.ThietBiId == "TB-MAP-01");
        var afterYc = await h.Db.YEU_CAU_BAO_TRI.AsNoTracking().SingleAsync(y => y.YeuCauId == "YC-MAP-01");
        var afterPt = await h.Db.PHU_TUNG.AsNoTracking().SingleAsync(p => p.PhuTungId == "PT-MAP-01");
        var afterDm = await h.Db.DINH_MUC_LINH_KIEN.AsNoTracking().SingleAsync(d => d.ThietBiId == "TB-MAP-01" && d.PhuTungId == "PT-MAP-01");
        var afterCnk = await h.Db.PHIEU_CAP_NHAT_TON_KHO.AsNoTracking().SingleAsync(p => p.PhieuCapNhatId == "CNK-MAP-01");
        var afterPx = await h.Db.PHIEU_DU_TRU_XUAT_DUNG.AsNoTracking().SingleAsync(p => p.PhieuXuatId == "PX-MAP-01");
        var afterBcsc = await h.Db.BAO_CAO_SU_CO.AsNoTracking()
            .Where(b => b.LenhBaoTriId == "WO-MAP-01")
            .Select(b => new { b.MucDoAnhHuongPhanTram, LaBaiHocTieuBieu = EF.Property<bool>(b, "LaBaiHocTieuBieu") })
            .SingleAsync();

        Assert.Equal(CmmsConstants.TrangThaiThietBi.DangBaoTri, afterTb.TrangThaiVanHanh);
        Assert.Equal(CmmsConstants.TrangThaiYeuCau.DaPheDuyet, afterYc.TrangThaiYeuCau);
        Assert.Equal("NV002", afterYc.NguoiDuyetId);
        Assert.Equal(2m, afterPt.SoLuongDangDuTru);
        Assert.Equal(8m, afterPt.TonKhoKhaDung);
        Assert.Equal(3m, afterDm.SoLuongDinhMuc);
        Assert.Equal(CmmsConstants.TrangThaiCapNhatKho.DaXacNhan, afterCnk.TrangThaiPhieu);
        Assert.Equal(CmmsConstants.TrangThaiPhieuXuat.DaKhaiBaoThucDung, afterPx.TrangThaiPhieu);
        Assert.Equal(50, afterBcsc.MucDoAnhHuongPhanTram);
        Assert.True(afterBcsc.LaBaiHocTieuBieu);
    }

    // 7. Gate 4.3 (23/12 morning TV1 task): Program.cs DI resolves all 5 TV1 repositories, 5 TV1 services & SLA policies
    [Fact]
    public async Task Gate43_ProgramDiContainer_ResolvesAllTv1RepositoriesAndServices_Cleanly()
    {
        using var conn = new SqliteConnection("DataSource=:memory:");
        conn.Open();

        using var factory = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseSetting("JwtSettings:SecretKey", "CMMS_DI_Check_Secret_Key_Must_Be_Long_Enough_2026!");
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<IDbContextOptionsConfiguration<CmmsDbContext>>();
                services.RemoveAll<DbContextOptions<CmmsDbContext>>();
                services.RemoveAll<CmmsDbContext>();
                services.AddDbContext<CmmsDbContext>(opt => opt.UseSqlite(conn));
            });
        });

        await using var scope = factory.Services.CreateAsyncScope();
        var sp = scope.ServiceProvider;

        Assert.IsType<EfThietBiRepository>(sp.GetRequiredService<IThietBiRepository>());
        Assert.IsType<EfYeuCauRepository>(sp.GetRequiredService<IYeuCauRepository>());
        Assert.IsType<EfKhoRepository>(sp.GetRequiredService<IKhoRepository>());
        Assert.IsType<EfDanhMucRepository>(sp.GetRequiredService<IDanhMucRepository>());
        Assert.IsType<EfTv1ReportQueryRepository>(sp.GetRequiredService<ITv1ReportQueryRepository>());

        Assert.IsType<ThietBiService>(sp.GetRequiredService<IThietBiService>());
        Assert.IsType<YeuCauService>(sp.GetRequiredService<IYeuCauService>());
        Assert.IsType<KhoService>(sp.GetRequiredService<IKhoService>());
        Assert.IsType<DanhMucService>(sp.GetRequiredService<IDanhMucService>());
        Assert.IsType<BaoCaoService>(sp.GetRequiredService<IBaoCaoService>());

        var policies = sp.GetServices<IIncidentSlaPolicy>().ToList();
        Assert.Contains(policies, p => p is CriticalMachineStopSlaPolicy);
        Assert.Contains(policies, p => p is StandardSlaPolicy);
    }

    // 8. EquipmentDecommissionedEvent via ThietBiService.UpdateAsync deactivates active & paused PM plans atomically
    [Fact]
    public async Task ThietBiService_UpdateAsyncToNgungSuDung_DeactivatesActiveAndPausedPmPlans()
    {
        using var h = new TestDbContextHandle();
        var activePlan = KE_HOACH_BAO_TRI.Create(
            "KH-UPD-01", "PM đang chạy", "TB-CNC-01", "CK-CNC-01",
            CmmsConstants.DonViChuKy.Ngay, 30, 3, 60,
            new DateOnly(2026, 6, 1), new DateOnly(2026, 7, 1), null,
            CmmsConstants.TrangThaiKeHoach.DangApDung);
        var pausedPlan = KE_HOACH_BAO_TRI.Create(
            "KH-UPD-02", "PM tạm dừng", "TB-CNC-01", "CK-CNC-01",
            CmmsConstants.DonViChuKy.Ngay, 30, 3, 60,
            new DateOnly(2026, 6, 1), new DateOnly(2026, 7, 1), null,
            CmmsConstants.TrangThaiKeHoach.TamDung);
        h.Db.KE_HOACH_BAO_TRI.AddRange(activePlan, pausedPlan);
        await h.Db.SaveChangesAsync();

        var tbSvc = new ThietBiService(
            h.Db,
            new FileStorageHelper(new DummyWebHostEnv()),
            []);

        var res = await tbSvc.UpdateAsync("TB-CNC-01", new ThietBiUpsertReq
        {
            ThietBiId = "TB-CNC-01",
            TenThietBi = "Máy Tiện CNC Doosan",
            NhomThietBiId = "NHOM-TIEN-CNC",
            ViTriLapDatId = "DC-CNC-01",
            BoPhanQuanLyId = "DC-CNC-01",
            Model = "Lynx 220",
            Serial = "SN-001",
            NhaSanXuat = "Doosan",
            NgayDuaVaoSuDung = new DateOnly(2023, 1, 15),
            ChuKyBaoTriKhuyenNghiNgay = 30,
            CongDungMoTa = "Tiện trục chính xác",
            TrangThaiVanHanh = CmmsConstants.TrangThaiThietBi.NgungSuDung
        });

        Assert.True(res.Success, res.Message);
        h.Db.ChangeTracker.Clear();

        var plans = await h.Db.KE_HOACH_BAO_TRI.AsNoTracking()
            .Where(k => k.KeHoachId == "KH-UPD-01" || k.KeHoachId == "KH-UPD-02")
            .ToListAsync();
        Assert.Equal(2, plans.Count);
        Assert.All(plans, p => Assert.Equal(CmmsConstants.TrangThaiKeHoach.NgungApDung, p.TrangThaiKeHoach));
    }

    // 9. CAU_HINH_MUC_UU_TIEN private set round-trip through YeuCauService.UpdateMucUuTienAsync + EfYeuCauRepository + EfUnitOfWork
    [Fact]
    public async Task YeuCauService_UpdateMucUuTienAsync_PersistsPrivateSetChangesThroughRepositoryAndUow()
    {
        using var h = new TestDbContextHandle();
        var ycSvc = new YeuCauService(
            new EfYeuCauRepository(h.Db),
            new EfUnitOfWork(h.Db),
            new FileStorageHelper(new DummyWebHostEnv()));

        var res = await ycSvc.UpdateMucUuTienAsync(2, new MucUuTienDto
        {
            MucUuTienId = 2,
            TenMucUuTien = "Cao (SLA mới)",
            ThuTuUuTien = 2,
            MaMauHienThi = "#EA580C",
            ThoiHanPhanHoiPhut = 90
        });

        Assert.True(res.Success, res.Message);
        h.Db.ChangeTracker.Clear();

        var reloaded = await h.Db.CAU_HINH_MUC_UU_TIEN.AsNoTracking().SingleAsync(m => m.MucUuTienId == 2);
        Assert.Equal("Cao (SLA mới)", reloaded.TenMucUuTien);
        Assert.Equal("#EA580C", reloaded.MaMauHienThi);
        Assert.Equal(90, reloaded.ThoiHanPhanHoiPhut);
    }

    private sealed class DummyWebHostEnv : IWebHostEnvironment
    {
        public string ApplicationName { get; set; } = "CMMS.Tests";
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public string WebRootPath { get; set; } = Path.GetTempPath();
        public string EnvironmentName { get; set; } = "Testing";
        public string ContentRootPath { get; set; } = Path.GetTempPath();
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private sealed class FakeEmptyServiceProvider : IServiceProvider
    {
        public object? GetService(Type serviceType) => null;
    }

    private sealed class FakeAuditWriterForParity : CMMS.Backend.Repositories.Interfaces.IAuditWriter
    {
        public Task WriteAsync(int? taiKhoanId, string loaiThaoTac, string? doiTuongTacDong, string moTaChiTiet)
            => Task.CompletedTask;
    }

    private sealed class SeededSqliteHandle(SqliteConnection conn, CmmsDbContext db) : IDisposable
    {
        public SqliteConnection Conn { get; } = conn;
        public CmmsDbContext Db { get; } = db;
        public void Dispose()
        {
            Db.Dispose();
            Conn.Dispose();
        }
    }

    private static SeededSqliteHandle CreateFullSeededContext()
    {
        var repoRoot = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", ".."));
        var seedPath = Path.Combine(repoRoot, "Database", "seed_data.sql");
        Assert.True(File.Exists(seedPath), $"Missing seed_data.sql at {seedPath}");

        var conn = new SqliteConnection("DataSource=:memory:");
        conn.Open();

        var options = new DbContextOptionsBuilder<CmmsDbContext>().UseSqlite(conn).Options;
        var db = new CmmsDbContext(options);
        db.Database.EnsureCreated();

        using var pragmaOff = conn.CreateCommand();
        pragmaOff.CommandText = "PRAGMA foreign_keys = OFF;";
        pragmaOff.ExecuteNonQuery();

        var sqlText = File.ReadAllText(seedPath, Encoding.UTF8);
        // Strip single-line SQL comments, MySQL session directives, USE, and TRUNCATE statements,
        // then execute each semicolon-terminated INSERT statement inside a transaction.
        var cleanedLines = sqlText
            .Split('\n')
            .Select(l => l.TrimEnd('\r'))
            .Where(l =>
            {
                var t = l.TrimStart();
                return !t.StartsWith("--", StringComparison.Ordinal)
                    && !t.StartsWith("SET ", StringComparison.OrdinalIgnoreCase)
                    && !t.StartsWith("USE ", StringComparison.OrdinalIgnoreCase)
                    && !t.StartsWith("TRUNCATE ", StringComparison.OrdinalIgnoreCase);
            });

        var batchSql = string.Join('\n', cleanedLines).Replace("`", "\"");
        using var tx = conn.BeginTransaction();
        foreach (var stmt in SplitSqlStatements(batchSql))
        {
            if (string.IsNullOrWhiteSpace(stmt)) continue;
            using var cmd = conn.CreateCommand();
            cmd.Transaction = tx;
            cmd.CommandText = stmt;
            cmd.ExecuteNonQuery();
        }
        tx.Commit();

        using var pragmaOn = conn.CreateCommand();
        pragmaOn.CommandText = "PRAGMA foreign_keys = ON;";
        pragmaOn.ExecuteNonQuery();

        return new SeededSqliteHandle(conn, db);
    }

    private static IEnumerable<string> SplitSqlStatements(string sql)
    {
        var sb = new StringBuilder();
        bool inQuotes = false;
        for (int i = 0; i < sql.Length; i++)
        {
            char c = sql[i];
            if (c == '\'')
            {
                sb.Append(c);
                if (i + 1 < sql.Length && sql[i + 1] == '\'')
                {
                    sb.Append('\'');
                    i++;
                }
                else
                {
                    inQuotes = !inQuotes;
                }
            }
            else if (c == ';' && !inQuotes)
            {
                yield return sb.ToString();
                sb.Clear();
            }
            else
            {
                sb.Append(c);
            }
        }
        if (sb.Length > 0)
            yield return sb.ToString();
    }
}

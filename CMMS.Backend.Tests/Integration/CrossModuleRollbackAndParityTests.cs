using System.Text;
using System.Text.RegularExpressions;
using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Helpers.Exporters;
using CMMS.Backend.Helpers.Search;
using CMMS.Backend.Repositories.Adapters;
using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Services.Events;
using CMMS.Backend.Services.Implementations;
using CMMS.Backend.Tests.Fixtures;
using CMMS.Shared.Domain.Abstractions;
using CMMS.Shared.DTOs;
using CMMS.Shared.Enums;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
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
        tb.TrangThaiVanHanh = CmmsConstants.TrangThaiThietBi.DangBaoTri;

        var yc = new YEU_CAU_BAO_TRI
        {
            YeuCauId = "YC-ROLL-01",
            ThietBiId = "TB-CNC-01",
            NguoiBaoId = "NV013",
            ThoiDiemGui = now.AddHours(-3),
            MoTaTrieuChung = "Kiểm tra trục chính",
            MayDangDung = false,
            MucUuTienDeXuatId = 2,
            MucUuTienChinhThucId = 2,
            HanPhanHoi = now.AddHours(-1),
            TrangThaiYeuCau = CmmsConstants.TrangThaiYeuCau.DangXuLy,
            MaLoiId = "LOI-QUA-NHIET",
            NguoiDuyetId = "NV002",
            ThoiDiemDuyet = now.AddHours(-2)
        };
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

    // 2. Cross-Module Relational SQLite Rollback #2: Cancelling WO reverts reserved Kho stock & slip status on rollback
    [Fact]
    public async Task CancelWorkOrder_FailureBeforeCommit_RollsBackKhoReservationAndWorkOrder()
    {
        using var h = new TestDbContextHandle();
        var now = new DateTime(2026, 6, 15, 11, 0, 0);

        var part = h.Db.PHU_TUNG.Single(p => p.PhuTungId == "PT-VB-6205");
        part.SoLuongDangDuTru = 4;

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

        var slip = new PHIEU_DU_TRU_XUAT_DUNG
        {
            PhieuXuatId = "PX-ROLL-02",
            LenhBaoTriId = "WO-ROLL-02",
            NguoiLapDuTruId = "NV002",
            ThoiDiemLap = now,
            TrangThaiPhieu = CmmsConstants.TrangThaiPhieuXuat.DangDuTru,
            ChiTiets =
            [
                new CHI_TIET_PHIEU_XUAT
                {
                    PhieuXuatId = "PX-ROLL-02",
                    PhuTungId = "PT-VB-6205",
                    SoLuongDuTru = 4
                }
            ]
        };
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
        Assert.Equal(100.0, bc1.TyLePmDungHanPhanTram);
        Assert.Equal(291.94m, bc1.TongGioCongKtv);
        Assert.Equal(71.63, bc1.TongGioDungMaySuCo);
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
        Assert.Equal(14, faultsRes.Data!.Count);
        Assert.Equal(12, faultsRes.Data.Count(f => f.TrangThaiDuyet == CmmsConstants.TrangThaiDuyetMaLoi.DaDuyet));
        Assert.Equal(2, faultsRes.Data.Count(f => f.TrangThaiDuyet == CmmsConstants.TrangThaiDuyetMaLoi.ChoDuyet));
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

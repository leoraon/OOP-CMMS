using System.Reflection;
using CMMS.Backend.Entities;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Contracts;
using CMMS.Backend.Services.Events;
using CMMS.Shared.DTOs;
using CMMS.Shared.Enums;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.FileProviders;

namespace CMMS.Backend.Tests.Unit.Tv1;

internal static class Tv1EntityWiring
{
    public static void SetPrivateProp<T>(object target, string propName, T value)
        => target.GetType()
            .GetProperty(propName, BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic)!
            .SetValue(target, value);
}

internal sealed class FakeTv1WebHostEnvironment : IWebHostEnvironment
{
    public string ApplicationName { get; set; } = "CMMS.Tv1.UnitTests";
    public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
    public string WebRootPath { get; set; } = Path.GetTempPath();
    public string EnvironmentName { get; set; } = "Testing";
    public string ContentRootPath { get; set; } = Path.GetTempPath();
    public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
}

internal sealed class FakeTv1UnitOfWork : IUnitOfWork
{
    public int BeginCount { get; private set; }
    public int CommitCount { get; private set; }
    public int RollbackCount { get; private set; }
    public int SaveChangesCount { get; private set; }

    public Task BeginTransactionAsync(CancellationToken ct = default)
    {
        BeginCount++;
        return Task.CompletedTask;
    }

    public Task CommitAsync(CancellationToken ct = default)
    {
        CommitCount++;
        return Task.CompletedTask;
    }

    public Task RollbackAsync(CancellationToken ct = default)
    {
        RollbackCount++;
        return Task.CompletedTask;
    }

    public Task<int> SaveChangesAsync(CancellationToken ct = default)
    {
        SaveChangesCount++;
        return Task.FromResult(1);
    }

    public ValueTask DisposeAsync() => ValueTask.CompletedTask;
}

internal sealed class FakeTv1DomainEventBus : IDomainEventBus
{
    public List<IDomainEvent> PublishedEvents { get; } = [];

    public Task PublishAsync<TEvent>(TEvent domainEvent, CancellationToken ct = default)
        where TEvent : IDomainEvent
    {
        PublishedEvents.Add(domainEvent);
        return Task.CompletedTask;
    }
}

internal sealed class FakeTv1AuditWriter : IAuditWriter
{
    public List<(int? ActorId, string Action, string? Target, string Detail)> Entries { get; } = [];

    public Task WriteAsync(int? taiKhoanId, string loaiThaoTac, string? doiTuongTacDong, string moTaChiTiet)
    {
        Entries.Add((taiKhoanId, loaiThaoTac, doiTuongTacDong, moTaChiTiet));
        return Task.CompletedTask;
    }
}

internal sealed class MockWorkOrderPort : IWorkOrderPort
{
    private readonly Dictionary<string, string> _statuses = new(StringComparer.OrdinalIgnoreCase);
    private readonly HashSet<(string WorkOrderId, string TechnicianId)> _assignedTechnicians = [];

    public List<string> QueriedIds { get; } = [];

    public void SetStatus(string lenhBaoTriId, string status) => _statuses[lenhBaoTriId] = status;

    public void AssignTechnician(string lenhBaoTriId, string nhanVienId)
        => _assignedTechnicians.Add((lenhBaoTriId.ToUpperInvariant(), nhanVienId.ToUpperInvariant()));

    public Task<bool> WorkOrderExistsAsync(string lenhBaoTriId, CancellationToken ct = default)
    {
        QueriedIds.Add(lenhBaoTriId);
        return Task.FromResult(_statuses.ContainsKey(lenhBaoTriId));
    }

    public Task<string?> GetWorkOrderStatusAsync(string lenhBaoTriId, CancellationToken ct = default)
    {
        QueriedIds.Add(lenhBaoTriId);
        return Task.FromResult(_statuses.TryGetValue(lenhBaoTriId, out var status) ? status : null);
    }

    public Task<bool> IsTechnicianAssignedToWorkOrderAsync(string lenhBaoTriId, string nhanVienId, CancellationToken ct = default)
    {
        QueriedIds.Add(lenhBaoTriId);
        return Task.FromResult(_assignedTechnicians.Contains((lenhBaoTriId.ToUpperInvariant(), nhanVienId.ToUpperInvariant())));
    }
}

internal sealed class MockKnowledgeBaseQueryPort : IKnowledgeBaseQueryPort
{
    public int CallCount { get; private set; }
    public string? LastQuery { get; private set; }
    public string? LastNhomThietBiId { get; private set; }
    public IReadOnlyList<FaultCodeDetailDto> CannedResults { get; set; } = [];

    public Task<IReadOnlyList<FaultCodeDetailDto>> SuggestFaultCodesAsync(
        string naturalQuery,
        string? nhomThietBiId = null,
        CancellationToken ct = default)
    {
        CallCount++;
        LastQuery = naturalQuery;
        LastNhomThietBiId = nhomThietBiId;
        return Task.FromResult(CannedResults);
    }
}

internal sealed class FakeThietBiRepository : IThietBiRepository
{
    public Dictionary<string, THIET_BI> Equipments { get; } = new(StringComparer.OrdinalIgnoreCase);
    public Dictionary<string, NHOM_THIET_BI> Groups { get; } = new(StringComparer.OrdinalIgnoreCase);
    public Dictionary<string, PHAN_XUONG_BO_PHAN> Units { get; } = new(StringComparer.OrdinalIgnoreCase);
    public HashSet<string> EquipmentsWithHistory { get; } = new(StringComparer.OrdinalIgnoreCase);
    public HashSet<string> EquipmentsWithRunningOrPausedWo { get; } = new(StringComparer.OrdinalIgnoreCase);
    public HashSet<string> EquipmentsWithRunningWo { get; } = new(StringComparer.OrdinalIgnoreCase);
    public HashSet<string> EquipmentsWithActivePlanOrOpenWo { get; } = new(StringComparer.OrdinalIgnoreCase);

    public Task<List<THIET_BI>> QueryEquipmentsAsync(string? viTriId, string? boPhanId, string? nhomId, string? trangThai)
        => Task.FromResult(Equipments.Values.Select(WireRelations).ToList());

    public Task<THIET_BI?> GetDetailedAsync(string thietBiId)
        => Task.FromResult(Equipments.TryGetValue(thietBiId, out var e) ? WireRelations(e) : null);

    public Task<THIET_BI?> GetWithRelationsReadOnlyAsync(string thietBiId)
        => Task.FromResult(Equipments.TryGetValue(thietBiId, out var e) ? WireRelations(e) : null);

    public Task<THIET_BI?> GetReadOnlyAsync(string thietBiId)
        => Task.FromResult(Equipments.GetValueOrDefault(thietBiId));

    public Task<THIET_BI?> FindAsync(string thietBiId)
        => Task.FromResult(Equipments.GetValueOrDefault(thietBiId));

    public Task<bool> ExistsAsync(string thietBiId)
        => Task.FromResult(Equipments.ContainsKey(thietBiId));

    public Task<bool> SerialExistsOtherAsync(string serial, string excludeThietBiId)
        => Task.FromResult(Equipments.Values.Any(e =>
            !string.Equals(e.ThietBiId, excludeThietBiId, StringComparison.OrdinalIgnoreCase)
            && string.Equals(e.Serial, serial, StringComparison.OrdinalIgnoreCase)));

    public Task<bool> HasChildEquipmentsAsync(string thietBiId)
        => Task.FromResult(Equipments.Values.Any(e =>
            string.Equals(e.ThietBiChaId, thietBiId, StringComparison.OrdinalIgnoreCase)));

    public Task<bool> HasMaintenanceHistoryAsync(string thietBiId)
        => Task.FromResult(EquipmentsWithHistory.Contains(thietBiId));

    public Task<bool> HasOpenWorkOrdersAsync(string thietBiId)
        => Task.FromResult(EquipmentsWithActivePlanOrOpenWo.Contains(thietBiId));

    public Task<bool> HasActivePlanOrOpenWorkOrderAsync(string thietBiId)
        => Task.FromResult(EquipmentsWithActivePlanOrOpenWo.Contains(thietBiId));

    public Task<bool> HasRunningOrPausedWorkOrdersAsync(string thietBiId)
        => Task.FromResult(EquipmentsWithRunningOrPausedWo.Contains(thietBiId));

    public Task<bool> HasRunningWorkOrdersAsync(string thietBiId)
        => Task.FromResult(EquipmentsWithRunningWo.Contains(thietBiId));

    public Task<List<DinhMucLinhKienDto>> GetBomDtosAsync(string thietBiId) => Task.FromResult(new List<DinhMucLinhKienDto>());
    public Task<List<LichSuBaoTriThietBiDto>> GetClosedWorkOrderHistoryAsync(string thietBiId) => Task.FromResult(new List<LichSuBaoTriThietBiDto>());
    public Task<Dictionary<string, List<string>>> GetUsedPartsLabelsByWorkOrdersAsync(List<string> workOrderIds) => Task.FromResult(new Dictionary<string, List<string>>());
    public Task<List<ThongSoThietBiDto>> GetSpecsReadOnlyAsync(string thietBiId) => Task.FromResult(new List<ThongSoThietBiDto>());
    public Task<THONG_SO_THIET_BI?> FindSpecAsync(long thongSoId) => Task.FromResult<THONG_SO_THIET_BI?>(null);
    public Task AddSpecAsync(THONG_SO_THIET_BI entity) => Task.CompletedTask;
    public void RemoveSpec(THONG_SO_THIET_BI entity) { }

    public Task<NHOM_THIET_BI?> GetEquipmentGroupReadOnlyAsync(string nhomThietBiId)
        => Task.FromResult(Groups.GetValueOrDefault(nhomThietBiId));

    public Task<bool> UnitExistsAsync(string donViId)
        => Task.FromResult(Units.ContainsKey(donViId));

    public Task AddAsync(THIET_BI entity)
    {
        Equipments[entity.ThietBiId] = entity;
        return Task.CompletedTask;
    }

    public void Remove(THIET_BI entity) => Equipments.Remove(entity.ThietBiId);

    private THIET_BI WireRelations(THIET_BI tb)
    {
        if (Groups.TryGetValue(tb.NhomThietBiId, out var g))
            Tv1EntityWiring.SetPrivateProp(tb, nameof(THIET_BI.NhomThietBi), g);
        if (Units.TryGetValue(tb.ViTriLapDatId, out var vt))
            Tv1EntityWiring.SetPrivateProp(tb, nameof(THIET_BI.ViTriLapDat), vt);
        if (Units.TryGetValue(tb.BoPhanQuanLyId, out var bp))
            Tv1EntityWiring.SetPrivateProp(tb, nameof(THIET_BI.BoPhanQuanLy), bp);
        if (!string.IsNullOrEmpty(tb.ThietBiChaId) && Equipments.TryGetValue(tb.ThietBiChaId, out var parent))
            Tv1EntityWiring.SetPrivateProp(tb, nameof(THIET_BI.ThietBiCha), parent);
        return tb;
    }
}

internal sealed class FakeYeuCauRepository : IYeuCauRepository
{
    private int _seq;

    public Dictionary<int, CAU_HINH_MUC_UU_TIEN> Priorities { get; } = [];
    public Dictionary<string, THIET_BI> Equipments { get; } = new(StringComparer.OrdinalIgnoreCase);
    public Dictionary<string, YEU_CAU_BAO_TRI> Requests { get; } = new(StringComparer.OrdinalIgnoreCase);
    public Dictionary<string, NHAN_VIEN> Employees { get; } = new(StringComparer.OrdinalIgnoreCase);
    public HashSet<string> LinkedWorkOrderRequestIds { get; } = new(StringComparer.OrdinalIgnoreCase);
    public HashSet<string> ApprovedFaultCodes { get; } = new(StringComparer.OrdinalIgnoreCase);

    public Task<List<CAU_HINH_MUC_UU_TIEN>> GetAllPrioritiesOrderedAsync()
        => Task.FromResult(Priorities.Values.OrderBy(p => p.ThuTuUuTien).ToList());

    public Task<CAU_HINH_MUC_UU_TIEN?> FindPriorityAsync(int mucUuTienId)
        => Task.FromResult(Priorities.GetValueOrDefault(mucUuTienId));

    public Task<bool> PriorityExistsAsync(int mucUuTienId)
        => Task.FromResult(Priorities.ContainsKey(mucUuTienId));

    public Task<bool> PriorityConflictOtherAsync(int excludeId, string tenMucUuTien, int thuTuUuTien)
        => Task.FromResult(Priorities.Values.Any(p =>
            p.MucUuTienId != excludeId
            && (string.Equals(p.TenMucUuTien, tenMucUuTien, StringComparison.OrdinalIgnoreCase) || p.ThuTuUuTien == thuTuUuTien)));

    public Task<List<YEU_CAU_BAO_TRI>> QueryRequestsAsync(string? trangThai, string? nguoiBaoId, bool chiQuaHan, DateTime localNow)
    {
        IEnumerable<YEU_CAU_BAO_TRI> q = Requests.Values;
        if (!string.IsNullOrWhiteSpace(trangThai))
            q = q.Where(r => r.TrangThaiYeuCau == trangThai);
        if (!string.IsNullOrWhiteSpace(nguoiBaoId))
            q = q.Where(r => r.NguoiBaoId == nguoiBaoId);
        if (chiQuaHan)
            q = q.Where(r => r.TrangThaiYeuCau == CmmsConstants.TrangThaiYeuCau.ChoTiepNhan && localNow > r.HanPhanHoi);
        return Task.FromResult(q.Select(WireRelations).ToList());
    }

    public Task<YEU_CAU_BAO_TRI?> GetDetailedAsync(string yeuCauId)
        => Task.FromResult(Requests.TryGetValue(yeuCauId, out var r) ? WireRelations(r) : null);

    public Task<YEU_CAU_BAO_TRI?> GetWithEquipmentAsync(string yeuCauId)
        => Task.FromResult(Requests.TryGetValue(yeuCauId, out var r) ? WireRelations(r) : null);

    public Task<YEU_CAU_BAO_TRI?> GetReadOnlyAsync(string yeuCauId)
        => Task.FromResult(Requests.GetValueOrDefault(yeuCauId));

    public Task<YEU_CAU_BAO_TRI?> FindAsync(string yeuCauId)
        => Task.FromResult(Requests.GetValueOrDefault(yeuCauId));

    public Task<bool> HasLinkedWorkOrderAsync(string yeuCauId)
        => Task.FromResult(LinkedWorkOrderRequestIds.Contains(yeuCauId));

    public Task<string> NextMonthlyCodeAsync(DateTime now)
    {
        _seq++;
        return Task.FromResult($"YC-{now:yyyyMM}-{_seq:D4}");
    }

    public Task<THIET_BI?> FindEquipmentAsync(string thietBiId)
        => Task.FromResult(Equipments.GetValueOrDefault(thietBiId));

    public Task<bool> FaultCodeExistsAsync(string maLoiId)
        => Task.FromResult(ApprovedFaultCodes.Contains(maLoiId));

    public Task<bool> HasOtherStoppingRequestAsync(string thietBiId, string excludeYeuCauId)
        => Task.FromResult(Requests.Values.Any(r =>
            r.ThietBiId == thietBiId && r.YeuCauId != excludeYeuCauId && r.MayDangDung
            && r.TrangThaiYeuCau is CmmsConstants.TrangThaiYeuCau.ChoTiepNhan or CmmsConstants.TrangThaiYeuCau.DaPheDuyet or CmmsConstants.TrangThaiYeuCau.DangXuLy));

    public Task<bool> HasActiveWorkOrderAsync(string thietBiId) => Task.FromResult(false);

    public Task<bool> IsAttachmentReferencedByOtherAsync(string attachmentPath, string excludeYeuCauId)
        => Task.FromResult(Requests.Values.Any(r =>
            !string.Equals(r.YeuCauId, excludeYeuCauId, StringComparison.OrdinalIgnoreCase)
            && string.Equals(r.DuongDanAnhSuCo, attachmentPath, StringComparison.OrdinalIgnoreCase)));

    public Task AddAsync(YEU_CAU_BAO_TRI entity)
    {
        Requests[entity.YeuCauId] = entity;
        return Task.CompletedTask;
    }

    private YEU_CAU_BAO_TRI WireRelations(YEU_CAU_BAO_TRI r)
    {
        if (Equipments.TryGetValue(r.ThietBiId, out var tb))
            Tv1EntityWiring.SetPrivateProp(r, nameof(YEU_CAU_BAO_TRI.ThietBi), tb);
        if (Employees.TryGetValue(r.NguoiBaoId, out var nv))
            Tv1EntityWiring.SetPrivateProp(r, nameof(YEU_CAU_BAO_TRI.NguoiBao), nv);
        if (Priorities.TryGetValue(r.MucUuTienDeXuatId, out var p))
            Tv1EntityWiring.SetPrivateProp(r, nameof(YEU_CAU_BAO_TRI.MucUuTienDeXuat), p);
        if (r.MucUuTienChinhThucId.HasValue && Priorities.TryGetValue(r.MucUuTienChinhThucId.Value, out var pc))
            Tv1EntityWiring.SetPrivateProp(r, nameof(YEU_CAU_BAO_TRI.MucUuTienChinhThuc), pc);
        return r;
    }
}

internal sealed class FakeKhoRepository : IKhoRepository
{
    private int _issueSeq;

    public Dictionary<string, PHU_TUNG> Parts { get; } = new(StringComparer.OrdinalIgnoreCase);
    public Dictionary<string, LENH_BAO_TRI> WorkOrders { get; } = new(StringComparer.OrdinalIgnoreCase);
    public Dictionary<string, PHIEU_DU_TRU_XUAT_DUNG> IssueSlips { get; } = new(StringComparer.OrdinalIgnoreCase);
    public Dictionary<string, PHIEU_CAP_NHAT_TON_KHO> StockSlips { get; } = new(StringComparer.OrdinalIgnoreCase);

    public Task<List<PHU_TUNG>> QueryPartsAsync(bool chiDuoiToiThieu)
        => Task.FromResult(Parts.Values.Where(p => !chiDuoiToiThieu || p.IsDuoiMucToiThieu).ToList());

    public Task<List<PHU_TUNG>> QueryPartsFilteredAsync(string? keyword, string? loai, bool chiDuoiToiThieu)
        => QueryPartsAsync(chiDuoiToiThieu);

    public Task<PHU_TUNG?> FindPartAsync(string phuTungId) => Task.FromResult(Parts.GetValueOrDefault(phuTungId));

    public Task<Dictionary<string, PHU_TUNG>> FindPartsByIdsAsync(IEnumerable<string> phuTungIds)
    {
        var result = new Dictionary<string, PHU_TUNG>(StringComparer.OrdinalIgnoreCase);
        foreach (var rawId in phuTungIds)
        {
            if (string.IsNullOrWhiteSpace(rawId)) continue;
            var id = rawId.Trim();
            if (Parts.TryGetValue(id, out var part))
                result[id] = part;
        }
        return Task.FromResult(result);
    }
    public Task<bool> PartExistsAsync(string phuTungId) => Task.FromResult(Parts.ContainsKey(phuTungId));
    public Task<bool> IsPartInUseAsync(string phuTungId) => Task.FromResult(false);
    public Task AddPartAsync(PHU_TUNG entity) { Parts[entity.PhuTungId] = entity; return Task.CompletedTask; }
    public void RemovePart(PHU_TUNG entity) => Parts.Remove(entity.PhuTungId);

    public Task<List<DinhMucLinhKienDto>> GetBomDtosByEquipmentAsync(string thietBiId, bool chiThayTheDinhKy) => Task.FromResult(new List<DinhMucLinhKienDto>());
    public Task<bool> EquipmentExistsAsync(string thietBiId) => Task.FromResult(true);
    public Task<DINH_MUC_LINH_KIEN?> FindBomByKeyAsync(string thietBiId, string phuTungId) => Task.FromResult<DINH_MUC_LINH_KIEN?>(null);
    public Task<DINH_MUC_LINH_KIEN?> FindBomAsync(long dinhMucId) => Task.FromResult<DINH_MUC_LINH_KIEN?>(null);
    public Task AddBomAsync(DINH_MUC_LINH_KIEN entity) => Task.CompletedTask;
    public void RemoveBom(DINH_MUC_LINH_KIEN entity) { }

    public Task<List<PHIEU_CAP_NHAT_TON_KHO>> QueryStockAdjustmentsAsync(string? trangThai) => Task.FromResult(StockSlips.Values.ToList());
    public Task<bool> HasDuplicateExternalStockRefAsync(string maPhieuKhoNgoai) => Task.FromResult(false);
    public Task<string> NextStockAdjustmentCodeAsync(DateTime now) => Task.FromResult($"CNK-{now:yyyyMM}-0001");
    public Task<PHIEU_CAP_NHAT_TON_KHO?> GetStockAdjustmentWithDetailsAsync(string phieuId) => Task.FromResult(StockSlips.GetValueOrDefault(phieuId));
    public Task<PHIEU_CAP_NHAT_TON_KHO?> GetStockAdjustmentReadOnlyAsync(string phieuId) => Task.FromResult(StockSlips.GetValueOrDefault(phieuId));
    public Task AddStockAdjustmentAsync(PHIEU_CAP_NHAT_TON_KHO slip) { StockSlips[slip.PhieuCapNhatId] = slip; return Task.CompletedTask; }

    public Task<List<PHIEU_DU_TRU_XUAT_DUNG>> QueryIssueSlipsAsync(string? lenhBaoTriId, string? trangThai, string? ktvId)
        => Task.FromResult(IssueSlips.Values.Select(WireIssueSlip).ToList());

    public Task<LENH_BAO_TRI?> GetWorkOrderWithAssignmentsAsync(string lenhBaoTriId)
        => Task.FromResult(WorkOrders.GetValueOrDefault(lenhBaoTriId));

    public Task<string> NextIssueSlipCodeAsync(DateTime now)
    {
        _issueSeq++;
        return Task.FromResult($"PX-{now:yyyyMM}-{_issueSeq:D4}");
    }

    public Task<PHIEU_DU_TRU_XUAT_DUNG?> GetIssueSlipWithDetailsAsync(string phieuXuatId)
        => Task.FromResult(IssueSlips.TryGetValue(phieuXuatId, out var s) ? WireIssueSlip(s) : null);

    public Task<PHIEU_DU_TRU_XUAT_DUNG?> GetIssueSlipReadOnlyAsync(string phieuXuatId)
        => Task.FromResult(IssueSlips.TryGetValue(phieuXuatId, out var s) ? WireIssueSlip(s) : null);

    public Task AddIssueSlipAsync(PHIEU_DU_TRU_XUAT_DUNG slip)
    {
        IssueSlips[slip.PhieuXuatId] = slip;
        return Task.CompletedTask;
    }

    private PHIEU_DU_TRU_XUAT_DUNG WireIssueSlip(PHIEU_DU_TRU_XUAT_DUNG slip)
    {
        if (WorkOrders.TryGetValue(slip.LenhBaoTriId, out var wo))
            Tv1EntityWiring.SetPrivateProp(slip, nameof(PHIEU_DU_TRU_XUAT_DUNG.LenhBaoTri), wo);
        foreach (var ct in slip.ChiTiets)
        {
            if (Parts.TryGetValue(ct.PhuTungId, out var pt))
                ct.PhuTung = pt;
        }
        return slip;
    }
}

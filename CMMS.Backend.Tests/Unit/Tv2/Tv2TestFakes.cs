using System.Reflection;
using System.Text;
using CMMS.Backend.Entities;
using CMMS.Backend.Helpers.Exporters;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Contracts;
using CMMS.Backend.Services.Events;
using CMMS.Shared.DTOs;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Tests.Unit.Tv2;

internal static class UnitTestEntityWiring
{
    public static void SetPrivateProp<T>(object target, string propName, T value)
        => target.GetType().GetProperty(propName, BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic)!
            .SetValue(target, value);

    public static void WireAccountRelations(TAI_KHOAN acc, NHAN_VIEN emp, VAI_TRO role, params string[] permissions)
    {
        var permList = (List<VAI_TRO_QUYEN>)typeof(VAI_TRO)
            .GetField("_vaiTroQuyens", BindingFlags.Instance | BindingFlags.NonPublic)!
            .GetValue(role)!;

        foreach (var p in permissions)
            permList.Add(VAI_TRO_QUYEN.Create(role.VaiTroId, p));

        SetPrivateProp(acc, nameof(TAI_KHOAN.NhanVien), emp);
        SetPrivateProp(acc, nameof(TAI_KHOAN.VaiTro), role);
    }

    public static void WirePlanEquipment(KE_HOACH_BAO_TRI plan, THIET_BI tb)
        => SetPrivateProp(plan, nameof(KE_HOACH_BAO_TRI.ThietBi), tb);
}

internal sealed class FakeUnitOfWork : IUnitOfWork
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

internal sealed class FakeDomainEventBus : IDomainEventBus
{
    public List<IDomainEvent> PublishedEvents { get; } = [];

    public Task PublishAsync<TEvent>(TEvent domainEvent, CancellationToken ct = default) where TEvent : IDomainEvent
    {
        PublishedEvents.Add(domainEvent);
        return Task.CompletedTask;
    }
}

internal sealed class FakeAuditWriter : IAuditWriter
{
    public List<(int? ActorTaiKhoanId, string Action, string? Target, string Detail)> Entries { get; } = [];
    public bool ThrowOnWrite { get; set; }

    public Task WriteAsync(int? taiKhoanId, string loaiThaoTac, string? doiTuongTacDong, string moTaChiTiet)
    {
        if (ThrowOnWrite)
            throw new InvalidOperationException("Simulated audit log failure");

        Entries.Add((taiKhoanId, loaiThaoTac, doiTuongTacDong, moTaChiTiet));
        return Task.CompletedTask;
    }
}

internal sealed class FakeKhoInventoryPort : IKhoInventoryPort
{
    public bool HasPendingSlips { get; set; }
    public bool HasConfirmedSlips { get; set; }
    public List<string> ReleasedWorkOrders { get; } = [];

    public Task<bool> HasPendingOrUnconfirmedMaterialSlipAsync(string lenhBaoTriId, CancellationToken ct = default)
        => Task.FromResult(HasPendingSlips);

    public Task<bool> HasConfirmedMaterialSlipAsync(string lenhBaoTriId, CancellationToken ct = default)
        => Task.FromResult(HasConfirmedSlips);

    public Task ReleaseReservedPartsForCancelledWorkOrderAsync(string lenhBaoTriId, CancellationToken ct = default)
    {
        ReleasedWorkOrders.Add(lenhBaoTriId);
        return Task.CompletedTask;
    }
}

internal sealed class FakeEquipmentPort : IEquipmentPort
{
    public Dictionary<string, EquipmentBasicInfo> Map { get; } = new(StringComparer.OrdinalIgnoreCase);
    public List<(string ThietBiId, string NewStatus)> StatusUpdates { get; } = [];

    public Task<EquipmentBasicInfo?> GetEquipmentBasicAsync(string thietBiId, CancellationToken ct = default)
        => Task.FromResult(Map.GetValueOrDefault(thietBiId));

    public Task<IReadOnlyDictionary<string, EquipmentBasicInfo>> GetEquipmentMapAsync(IEnumerable<string> thietBiIds, CancellationToken ct = default)
        => Task.FromResult<IReadOnlyDictionary<string, EquipmentBasicInfo>>(
            thietBiIds.Where(Map.ContainsKey).Distinct().ToDictionary(id => id, id => Map[id]));

    public Task<EquipmentFleetSummary> GetFleetSummaryAsync(CancellationToken ct = default)
        => Task.FromResult(new EquipmentFleetSummary(Map.Count, Map.Count, 0, 0, 0, 0, 100.0));

    public Task UpdateOperatingStatusAsync(string thietBiId, string newStatus, CancellationToken ct = default)
    {
        StatusUpdates.Add((thietBiId, newStatus));
        return Task.CompletedTask;
    }
}

internal sealed class FakeReportExporter(string format = "excel") : IReportExporter
{
    public int CallCount { get; private set; }
    public string? LastTitle { get; private set; }
    public int LastRowCount { get; private set; }

    public string FormatName => format;
    public string ContentType => format == "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    public string FileExtension => format == "pdf" ? "pdf" : "xlsx";

    public byte[] Export(string title, string subtitle, List<string> headers, List<List<string>> rows)
    {
        CallCount++;
        LastTitle = title;
        LastRowCount = rows.Count;
        return Encoding.UTF8.GetBytes($"{format}:{title}:{rows.Count}");
    }
}

internal sealed class FakeAuthRepository : IAuthRepository
{
    public List<TAI_KHOAN> Accounts { get; } = [];
    public List<NHAN_VIEN> Employees { get; } = [];

    public Task<TAI_KHOAN?> GetAccountWithDetailsByUsernameAsync(string username)
        => Task.FromResult(Accounts.FirstOrDefault(a => a.TenDangNhap == username));

    public Task<TAI_KHOAN?> GetAccountWithDetailsByIdAsync(int taiKhoanId)
        => Task.FromResult(Accounts.FirstOrDefault(a => a.TaiKhoanId == taiKhoanId));

    public Task<TAI_KHOAN?> FindAccountAsync(int taiKhoanId)
        => Task.FromResult(Accounts.FirstOrDefault(a => a.TaiKhoanId == taiKhoanId));

    public Task<NHAN_VIEN?> FindEmployeeAsync(string nhanVienId)
        => Task.FromResult(Employees.FirstOrDefault(e => e.NhanVienId == nhanVienId));

    public Task<bool> EmailUsedByOtherAsync(string email, string excludeNhanVienId)
        => Task.FromResult(Employees.Any(e => e.Email == email && e.NhanVienId != excludeNhanVienId));
}

internal sealed class FakeLenhBaoTriRepository : ILenhBaoTriRepository
{
    public Dictionary<string, LENH_BAO_TRI> WorkOrders { get; } = new(StringComparer.OrdinalIgnoreCase);
    public Dictionary<string, DANH_MUC_MA_LOI> FaultCodes { get; } = new(StringComparer.OrdinalIgnoreCase);

    public Task<List<LENH_BAO_TRI>> QueryWorkOrdersAsync(string? loaiLenh, string? trangThai, string? thietBiId, string? ktvId, DateTime? tuNgay, DateTime? denNgay)
        => Task.FromResult(WorkOrders.Values.ToList());

    public Task<LENH_BAO_TRI?> GetDetailReadOnlyAsync(string lenhBaoTriId) => Task.FromResult(WorkOrders.GetValueOrDefault(lenhBaoTriId));
    public Task<LENH_BAO_TRI?> GetWithRescheduleInfoAsync(string lenhBaoTriId) => Task.FromResult(WorkOrders.GetValueOrDefault(lenhBaoTriId));
    public Task<LENH_BAO_TRI?> GetWithEquipmentAsync(string lenhBaoTriId) => Task.FromResult(WorkOrders.GetValueOrDefault(lenhBaoTriId));
    public Task<LENH_BAO_TRI?> GetWithAssignmentsAndEquipmentAsync(string lenhBaoTriId) => Task.FromResult(WorkOrders.GetValueOrDefault(lenhBaoTriId));
    public Task<LENH_BAO_TRI?> GetWithAssignmentsAndReportAsync(string lenhBaoTriId) => Task.FromResult(WorkOrders.GetValueOrDefault(lenhBaoTriId));
    public Task<LENH_BAO_TRI?> GetWithChecklistsAndAssignmentsAsync(string lenhBaoTriId) => Task.FromResult(WorkOrders.GetValueOrDefault(lenhBaoTriId));
    public Task<LENH_BAO_TRI?> GetWithAssignmentsAsync(string lenhBaoTriId) => Task.FromResult(WorkOrders.GetValueOrDefault(lenhBaoTriId));
    public Task<PHAN_CONG_KTV?> GetAssignmentWithWorkOrderAsync(long phanCongId) => Task.FromResult<PHAN_CONG_KTV?>(null);
    public Task<bool> ExistsWorkOrderAsync(string lenhBaoTriId) => Task.FromResult(WorkOrders.ContainsKey(lenhBaoTriId));
    public Task<string?> GetWorkOrderStatusAsync(string lenhBaoTriId) => Task.FromResult(WorkOrders.GetValueOrDefault(lenhBaoTriId)?.TrangThaiLenh);
    public Task<bool> IsTechnicianAssignedAsync(string lenhBaoTriId, string nhanVienId)
        => Task.FromResult(
            WorkOrders.TryGetValue(lenhBaoTriId, out var wo)
            && wo.PhanCongKtvs.Any(p =>
                string.Equals(p.KyThuatVienId, nhanVienId, StringComparison.OrdinalIgnoreCase)
                && p.TrangThaiPhanCong != CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen));

    public Task<(YEU_CAU_BAO_TRI? Request, string? EquipmentStatus, bool HasExistingActiveWo)> GetRequestForWorkOrderCreationAsync(string yeuCauId)
        => Task.FromResult<(YEU_CAU_BAO_TRI?, string?, bool)>((null, null, false));

    public void MarkRequestInProgress(YEU_CAU_BAO_TRI req) { }
    public Task<List<string>> GetWorkOrderCodesWithPrefixAsync(string prefix)
        => Task.FromResult(WorkOrders.Keys.Where(k => k.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)).ToList());
    public Task AddWorkOrderAsync(LENH_BAO_TRI lenh) { WorkOrders[lenh.LenhBaoTriId] = lenh; return Task.CompletedTask; }

    public Task<string?> GetEquipmentGroupIdAsync(string thietBiId) => Task.FromResult<string?>(null);
    public Task<List<NHAN_VIEN>> QueryTechniciansWithSkillsAsync(bool filterAvailableOnly, string? targetNhomId) => Task.FromResult(new List<NHAN_VIEN>());
    public Task<HashSet<string>> GetBusyTechnicianIdsInWindowAsync(DateTime start, DateTime end) => Task.FromResult(new HashSet<string>());
    public Task<NHAN_VIEN?> FindEmployeeAsync(string nhanVienId) => Task.FromResult<NHAN_VIEN?>(null);
    public Task<bool> EquipmentGroupExistsAsync(string nhomThietBiId) => Task.FromResult(true);
    public Task ReplaceTechnicianSkillsAsync(string nhanVienId, List<(string NhomId, string? GhiChu)> skills) => Task.CompletedTask;

    public Task<bool> HasSkillForGroupAsync(string ktvId, string nhomThietBiId) => Task.FromResult(true);
    public Task<bool> HasOverlappingAssignmentSameWoAsync(string lenhBaoTriId, string ktvId, DateTime start, DateTime end) => Task.FromResult(false);
    public Task<List<PHAN_CONG_KTV>> GetOverlappingAssignmentsOtherWosAsync(string excludeWoId, string ktvId, DateTime start, DateTime end) => Task.FromResult(new List<PHAN_CONG_KTV>());
    public Task<string?> FindOtherRunningWoForKtvAsync(string excludeWoId, string ktvId, HashSet<long> excludedAssignmentIds) => Task.FromResult<string?>(null);
    public Task<List<PHAN_CONG_KTV>> GetActiveAssignmentsByWoAsync(string lenhBaoTriId) => Task.FromResult(new List<PHAN_CONG_KTV>());
    public Task<DateTime> GetLastActiveSegmentStartAsync(string lenhBaoTriId, DateTime fallbackStart) => Task.FromResult(fallbackStart);
    public Task<bool> HasPauseHistoryAsync(string lenhBaoTriId) => Task.FromResult(false);
    public Task AddAssignmentAsync(PHAN_CONG_KTV assignment) => Task.CompletedTask;
    public Task RefreshTechnicianReadinessAsync(IEnumerable<string> ktvIds) => Task.CompletedTask;

    public Task<string?> GetChecklistTemplateIdForPlanAsync(string keHoachId) => Task.FromResult<string?>(null);
    public Task<Dictionary<int, HANG_MUC_CHECKLIST>> GetChecklistItemsByIdsAsync(List<int> hangMucIds) => Task.FromResult(new Dictionary<int, HANG_MUC_CHECKLIST>());
    public Task<List<int>> GetRequiredChecklistItemIdsAsync(string mauChecklistId) => Task.FromResult(new List<int>());
    public Task<List<int>> GetRecordedChecklistItemIdsAsync(string lenhBaoTriId) => Task.FromResult(new List<int>());
    public void ReplaceChecklistResults(LENH_BAO_TRI wo, IEnumerable<KET_QUA_CHECKLIST> newResults) { }

    public Task<DANH_MUC_MA_LOI?> FindFaultCodeAsync(string maLoiId) => Task.FromResult(FaultCodes.GetValueOrDefault(maLoiId));
    public Task<bool> HasIncidentReportAsync(string lenhBaoTriId) => Task.FromResult(WorkOrders.GetValueOrDefault(lenhBaoTriId)?.BaoCaoSuCo != null);
    public Task<bool> IsTypicalLessonAsync(long baoCaoSuCoId) => Task.FromResult(false);
    public void AttachIncidentReport(LENH_BAO_TRI wo, BAO_CAO_SU_CO report) { }
}

internal sealed class FakeKnowledgeBaseRepository : IKnowledgeBaseRepository
{
    public Dictionary<string, DANH_MUC_MA_LOI> FaultCodes { get; } = new(StringComparer.OrdinalIgnoreCase);
    public HashSet<string> EquipmentGroups { get; } = ["NHOM-TIEN-CNC", "NHOM-PHAY-CNC"];
    public HashSet<int> PriorityIds { get; } = [1, 2, 3, 4];
    public List<KnowledgeReportRow> ClosedKnowledgeRows { get; } = [];
    public Dictionary<long, (BAO_CAO_SU_CO Report, string WoStatus, bool IsTypical)> IncidentReports { get; } = [];

    public Task<List<DANH_MUC_MA_LOI>> QueryFaultCodesAsync(string? nhomThietBiId, string? phanHeKyThuat, string? trangThaiDuyet)
        => Task.FromResult(FaultCodes.Values
            .Where(m => string.IsNullOrWhiteSpace(nhomThietBiId) || m.NhomThietBiId == null || m.NhomThietBiId == nhomThietBiId)
            .Where(m => string.IsNullOrWhiteSpace(phanHeKyThuat) || m.PhanHeKyThuat == phanHeKyThuat)
            .Where(m => string.IsNullOrWhiteSpace(trangThaiDuyet) || m.TrangThaiDuyet == trangThaiDuyet)
            .ToList());

    public Task<DANH_MUC_MA_LOI?> GetFaultCodeDetailedAsync(string maLoiId)
        => Task.FromResult(FaultCodes.GetValueOrDefault(maLoiId));

    public Task<bool> FaultCodeExistsAsync(string maLoiId)
        => Task.FromResult(FaultCodes.ContainsKey(maLoiId));

    public Task<bool> EquipmentGroupExistsAsync(string nhomThietBiId)
        => Task.FromResult(EquipmentGroups.Contains(nhomThietBiId));

    public Task<bool> PriorityExistsAsync(int mucUuTienId)
        => Task.FromResult(PriorityIds.Contains(mucUuTienId));

    public Task AddFaultCodeAsync(DANH_MUC_MA_LOI entity)
    {
        FaultCodes[entity.MaLoiId] = entity;
        return Task.CompletedTask;
    }

    public Task<List<KnowledgeReportRow>> QueryClosedKnowledgeRowsAsync(
        string? nhomThietBiId,
        string? maLoiId,
        bool? curatedFilter,
        DateTime? fromDate = null,
        DateTime? toDate = null,
        bool includeNonClosedWorkOrders = false)
        => Task.FromResult(ClosedKnowledgeRows
            .Where(r => includeNonClosedWorkOrders ? r.TrangThaiLenh != "DaHuy" : r.TrangThaiLenh == "DaDong")
            .Where(r => string.IsNullOrWhiteSpace(nhomThietBiId) || r.NhomThietBiId == nhomThietBiId)
            .Where(r => string.IsNullOrWhiteSpace(maLoiId) || r.MaLoiId == maLoiId)
            .Where(r => !curatedFilter.HasValue || r.LaBaiHocTieuBieu == curatedFilter.Value)
            .Where(r => !fromDate.HasValue || (r.ThoiDiemHoanThanh ?? DateTime.MinValue) >= fromDate.Value.Date)
            .Where(r => !toDate.HasValue || (r.ThoiDiemHoanThanh ?? DateTime.MinValue) < toDate.Value.Date.AddDays(1))
            .ToList());

    public Task<int> CountUnclassifiedIncidentReportsAsync()
    {
        if (IncidentReports.Count > 0)
        {
            return Task.FromResult(IncidentReports.Values.Count(x =>
                string.Equals(x.Report.MaLoiChinhThucId, "LOI-CHUA-PHAN-LOAI", StringComparison.OrdinalIgnoreCase)
                && x.WoStatus != "DaHuy"));
        }

        return Task.FromResult(ClosedKnowledgeRows.Count(r =>
            string.Equals(r.MaLoiId, "LOI-CHUA-PHAN-LOAI", StringComparison.OrdinalIgnoreCase)
            && r.TrangThaiLenh != "DaHuy"));
    }

    public Task<(BAO_CAO_SU_CO? Report, string? WorkOrderStatus)> GetIncidentReportWithWoStatusAsync(long baoCaoSuCoId)
        => Task.FromResult(IncidentReports.TryGetValue(baoCaoSuCoId, out var x) ? (x.Report, x.WoStatus) : (null, null));

    public void SetTypicalLessonFlag(BAO_CAO_SU_CO report, bool isTypical)
    {
        if (IncidentReports.TryGetValue(report.BaoCaoSuCoId, out var x))
            IncidentReports[report.BaoCaoSuCoId] = (x.Report, x.WoStatus, isTypical);
    }
}

internal sealed class FakeKeHoachRepository : IKeHoachRepository
{
    public Dictionary<string, KE_HOACH_BAO_TRI> Plans { get; } = new(StringComparer.OrdinalIgnoreCase);
    public Dictionary<string, (bool Exists, string TrangThaiVanHanh, string NhomThietBiId, int ChuKyKhuyenNghiNgay)> EquipmentInfos { get; } = new();
    public Dictionary<string, MAU_CHECKLIST> Templates { get; } = new(StringComparer.OrdinalIgnoreCase);
    public Dictionary<string, List<string?>> ShiftsByGroup { get; } = new();
    public List<LENH_BAO_TRI> AddedWorkOrders { get; } = [];

    public Task<List<KE_HOACH_BAO_TRI>> QueryPlansAsync(string? thietBiId, string? mauChecklistId, string? trangThai)
        => Task.FromResult(Plans.Values.ToList());
    public Task<KE_HOACH_BAO_TRI?> GetPlanDetailedAsync(string keHoachId) => Task.FromResult(Plans.GetValueOrDefault(keHoachId));
    public Task<KE_HOACH_BAO_TRI?> GetPlanWithRelationsForStatusAsync(string keHoachId) => Task.FromResult(Plans.GetValueOrDefault(keHoachId));
    public Task<KE_HOACH_BAO_TRI?> FindPlanAsync(string keHoachId) => Task.FromResult(Plans.GetValueOrDefault(keHoachId));
    public Task<bool> PlanExistsAsync(string keHoachId) => Task.FromResult(Plans.ContainsKey(keHoachId));

    public Task<bool> DuplicateActivePlanExistsAsync(string excludeKeHoachId, string thietBiId, string mauChecklistId)
        => Task.FromResult(Plans.Values.Any(p => p.KeHoachId != excludeKeHoachId && p.ThietBiId == thietBiId && p.MauChecklistId == mauChecklistId && p.TrangThaiKeHoach == "DangApDung"));

    public Task<(bool Exists, string TrangThaiVanHanh, string NhomThietBiId, int ChuKyKhuyenNghiNgay)> GetEquipmentPlanInfoAsync(string thietBiId)
        => Task.FromResult(EquipmentInfos.TryGetValue(thietBiId, out var info) ? info : (false, "", "", 0));

    public Task<MAU_CHECKLIST?> FindChecklistTemplateAsync(string mauChecklistId)
        => Task.FromResult(Templates.GetValueOrDefault(mauChecklistId));

    public Task<bool> HasAnyWorkOrderForPlanAsync(string keHoachId) => Task.FromResult(false);
    public Task<List<LichSuBaoTriThietBiDto>> GetClosedPlanWorkOrdersAsync(string keHoachId) => Task.FromResult(new List<LichSuBaoTriThietBiDto>());
    public Task<Dictionary<string, List<string>>> GetUsedPartLabelsByWorkOrdersAsync(List<string> workOrderIds) => Task.FromResult(new Dictionary<string, List<string>>());
    public Task<List<KE_HOACH_BAO_TRI>> GetActivePlansForProjectionAsync(string? thietBiId, string? nhomThietBiId) => Task.FromResult(Plans.Values.Where(p => p.TrangThaiKeHoach == "DangApDung").ToList());
    public Task<List<KE_HOACH_BAO_TRI>> GetActivePlansForSyncAsync() => Task.FromResult(Plans.Values.Where(p => p.TrangThaiKeHoach == "DangApDung").ToList());
    public Task<Dictionary<string, List<string?>>> LoadQualifiedShiftsByGroupAsync() => Task.FromResult(ShiftsByGroup);
    public Task<bool> PriorityExistsAsync(int mucUuTienId) => Task.FromResult(true);
    public Task<List<string>> GetExistingWorkOrderCodesWithPrefixAsync(string prefix) => Task.FromResult(new List<string>());
    public Task AddPlanAsync(KE_HOACH_BAO_TRI plan) { Plans[plan.KeHoachId] = plan; return Task.CompletedTask; }
    public Task AddWorkOrdersAsync(IEnumerable<LENH_BAO_TRI> orders) { AddedWorkOrders.AddRange(orders); return Task.CompletedTask; }
    public void RemovePlan(KE_HOACH_BAO_TRI plan) => Plans.Remove(plan.KeHoachId);
}

internal sealed class FakeDashboardQueryRepository : IDashboardQueryRepository
{
    public List<THIET_BI> Equipments { get; set; } = [];
    public List<LENH_BAO_TRI> WorkOrders { get; set; } = [];
    public List<YEU_CAU_BAO_TRI> PendingRequests { get; set; } = [];
    public List<KE_HOACH_BAO_TRI> ActivePlans { get; set; } = [];
    public List<PHU_TUNG> Parts { get; set; } = [];
    public List<BAO_CAO_SU_CO> DowntimeReports { get; set; } = [];
    public decimal ConfirmedPartUsageTotal { get; set; }

    public List<(string Id, string LenhBaoTriId, decimal ActualHours, string? UnitId, string? UnitName, string? EmpName)> CompletedAssignments { get; set; } = [];
    public int UnclassifiedIncidentCount { get; set; }

    public Task<List<THIET_BI>> GetAllEquipmentsWithRelationsAsync() => Task.FromResult(Equipments);
    public Task<List<LENH_BAO_TRI>> GetAllWorkOrdersInRangeOrOpenAsync(DateTime monthStart) => Task.FromResult(WorkOrders);
    public Task<List<YEU_CAU_BAO_TRI>> GetPendingRequestsWithDetailsAsync() => Task.FromResult(PendingRequests);
    public Task<List<KE_HOACH_BAO_TRI>> GetActivePlansWithDetailsAsync() => Task.FromResult(ActivePlans);
    public Task<List<PHU_TUNG>> GetAllPartsAsync() => Task.FromResult(Parts);
    public Task<List<BAO_CAO_SU_CO>> GetStoppedDowntimeReportsAsync(DateTime start, DateTime end) => Task.FromResult(DowntimeReports);
    public Task<List<string>> GetEquipmentStatusesAsync() => Task.FromResult(Equipments.Select(e => e.TrangThaiVanHanh).ToList());
    public Task<List<string>> GetRequestStatusesInRangeAsync(DateTime start, DateTime end) => Task.FromResult(PendingRequests.Select(r => r.TrangThaiYeuCau).ToList());
    public Task<List<LENH_BAO_TRI>> GetWorkOrdersInRangeAsync(DateTime start, DateTime end) => Task.FromResult(WorkOrders);
    public Task<List<(string Id, string LenhBaoTriId, decimal ActualHours, string? UnitId, string? UnitName, string? EmpName)>> GetCompletedAssignmentsInRangeAsync(DateTime start, DateTime end) => Task.FromResult(CompletedAssignments);
    public Task<decimal> GetConfirmedPartUsageTotalInRangeAsync(DateTime start, DateTime end) => Task.FromResult(ConfirmedPartUsageTotal);
    public Task<List<KE_HOACH_BAO_TRI>> GetAllPlansWithEquipmentAndOrdersAsync() => Task.FromResult(ActivePlans);
    public Task<List<BAO_CAO_SU_CO>> GetIncidentReportsInRangeWithFaultAndWoAsync(DateTime start, DateTime end) => Task.FromResult(DowntimeReports);
    public Task<int> CountUnclassifiedIncidentReportsAsync() => Task.FromResult(UnclassifiedIncidentCount);
}

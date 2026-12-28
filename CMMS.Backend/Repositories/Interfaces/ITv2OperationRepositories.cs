using CMMS.Backend.Entities;
using CMMS.Shared.DTOs;

namespace CMMS.Backend.Repositories.Interfaces;

public interface IKeHoachRepository
{
    Task<List<KE_HOACH_BAO_TRI>> QueryPlansAsync(string? thietBiId, string? mauChecklistId, string? trangThai);
    Task<KE_HOACH_BAO_TRI?> GetPlanDetailedAsync(string keHoachId);
    Task<KE_HOACH_BAO_TRI?> GetPlanWithRelationsForStatusAsync(string keHoachId);
    Task<KE_HOACH_BAO_TRI?> FindPlanAsync(string keHoachId);
    Task<bool> PlanExistsAsync(string keHoachId);
    Task<bool> DuplicateActivePlanExistsAsync(string excludeKeHoachId, string thietBiId, string mauChecklistId);
    Task<(bool Exists, string TrangThaiVanHanh, string NhomThietBiId, int ChuKyKhuyenNghiNgay)> GetEquipmentPlanInfoAsync(string thietBiId);
    Task<MAU_CHECKLIST?> FindChecklistTemplateAsync(string mauChecklistId);
    Task<bool> HasAnyWorkOrderForPlanAsync(string keHoachId);
    Task<List<LichSuBaoTriThietBiDto>> GetClosedPlanWorkOrdersAsync(string keHoachId);
    Task<Dictionary<string, List<string>>> GetUsedPartLabelsByWorkOrdersAsync(List<string> workOrderIds);
    Task<List<KE_HOACH_BAO_TRI>> GetActivePlansForProjectionAsync(string? thietBiId, string? nhomThietBiId);
    Task<List<KE_HOACH_BAO_TRI>> GetActivePlansForSyncAsync();
    Task<Dictionary<string, List<string?>>> LoadQualifiedShiftsByGroupAsync();
    Task<bool> PriorityExistsAsync(int mucUuTienId);
    Task<List<string>> GetExistingWorkOrderCodesWithPrefixAsync(string prefix);
    Task AddPlanAsync(KE_HOACH_BAO_TRI plan);
    Task AddWorkOrdersAsync(IEnumerable<LENH_BAO_TRI> orders);
    void RemovePlan(KE_HOACH_BAO_TRI plan);
}

public interface ILenhBaoTriRepository
{
    Task<List<LENH_BAO_TRI>> QueryWorkOrdersAsync(string? loaiLenh, string? trangThai, string? thietBiId, string? ktvId, DateTime? tuNgay, DateTime? denNgay);
    Task<LENH_BAO_TRI?> GetDetailReadOnlyAsync(string lenhBaoTriId);
    Task<LENH_BAO_TRI?> GetWithRescheduleInfoAsync(string lenhBaoTriId);
    Task<LENH_BAO_TRI?> GetWithEquipmentAsync(string lenhBaoTriId);
    Task<LENH_BAO_TRI?> GetWithAssignmentsAndEquipmentAsync(string lenhBaoTriId);
    Task<LENH_BAO_TRI?> GetWithAssignmentsAndReportAsync(string lenhBaoTriId);
    Task<LENH_BAO_TRI?> GetWithChecklistsAndAssignmentsAsync(string lenhBaoTriId);
    Task<LENH_BAO_TRI?> GetWithAssignmentsAsync(string lenhBaoTriId);
    Task<PHAN_CONG_KTV?> GetAssignmentWithWorkOrderAsync(long phanCongId);
    Task<bool> ExistsWorkOrderAsync(string lenhBaoTriId);
    Task<string?> GetWorkOrderStatusAsync(string lenhBaoTriId);
    Task<bool> IsTechnicianAssignedAsync(string lenhBaoTriId, string nhanVienId);

    Task<(YEU_CAU_BAO_TRI? Request, string? EquipmentStatus, bool HasExistingActiveWo)> GetRequestForWorkOrderCreationAsync(string yeuCauId);
    void MarkRequestInProgress(YEU_CAU_BAO_TRI req);
    Task<List<string>> GetWorkOrderCodesWithPrefixAsync(string prefix);
    Task AddWorkOrderAsync(LENH_BAO_TRI lenh);

    Task<string?> GetEquipmentGroupIdAsync(string thietBiId);
    Task<List<NHAN_VIEN>> QueryTechniciansWithSkillsAsync(bool filterAvailableOnly, string? targetNhomId);
    Task<HashSet<string>> GetBusyTechnicianIdsInWindowAsync(DateTime start, DateTime end);
    Task<NHAN_VIEN?> FindEmployeeAsync(string nhanVienId);
    Task<bool> EquipmentGroupExistsAsync(string nhomThietBiId);
    Task ReplaceTechnicianSkillsAsync(string nhanVienId, List<(string NhomId, string? GhiChu)> skills);

    Task<bool> HasSkillForGroupAsync(string ktvId, string nhomThietBiId);
    Task<bool> HasOverlappingAssignmentSameWoAsync(string lenhBaoTriId, string ktvId, DateTime start, DateTime end);
    Task<List<PHAN_CONG_KTV>> GetOverlappingAssignmentsOtherWosAsync(string excludeWoId, string ktvId, DateTime start, DateTime end);
    Task<string?> FindOtherRunningWoForKtvAsync(string excludeWoId, string ktvId, HashSet<long> excludedAssignmentIds);
    Task<List<PHAN_CONG_KTV>> GetActiveAssignmentsByWoAsync(string lenhBaoTriId);
    Task<DateTime> GetLastActiveSegmentStartAsync(string lenhBaoTriId, DateTime fallbackStart);
    Task<bool> HasPauseHistoryAsync(string lenhBaoTriId);
    Task AddAssignmentAsync(PHAN_CONG_KTV assignment);
    Task RefreshTechnicianReadinessAsync(IEnumerable<string> ktvIds);

    Task<string?> GetChecklistTemplateIdForPlanAsync(string keHoachId);
    Task<Dictionary<int, HANG_MUC_CHECKLIST>> GetChecklistItemsByIdsAsync(List<int> hangMucIds);
    Task<List<int>> GetRequiredChecklistItemIdsAsync(string mauChecklistId);
    Task<List<int>> GetRecordedChecklistItemIdsAsync(string lenhBaoTriId);
    void ReplaceChecklistResults(LENH_BAO_TRI wo, IEnumerable<KET_QUA_CHECKLIST> newResults);

    Task<DANH_MUC_MA_LOI?> FindFaultCodeAsync(string maLoiId);
    Task<bool> HasIncidentReportAsync(string lenhBaoTriId);
    Task<bool> IsTypicalLessonAsync(long baoCaoSuCoId);
    void AttachIncidentReport(LENH_BAO_TRI wo, BAO_CAO_SU_CO report);
}

public sealed record KnowledgeReportRow(
    long BaoCaoSuCoId,
    string LenhBaoTriId,
    string ThietBiId,
    string TenThietBi,
    string? NhomThietBiId,
    string? TenNhomThietBi,
    string MaLoiId,
    string TenLoaiSuCo,
    string PhanHeKyThuat,
    bool CoDungMay,
    DateTime? ThoiDiemXayRa,
    DateTime? ThoiDiemKhoiPhuc,
    string MoTaHuHong,
    string NguyenNhanGocRe,
    string BienPhapKhacPhuc,
    string? HuongDanXuLyNhanh,
    string? BienPhapPhongNguaChuan,
    string NguoiLapBaoCaoId,
    string? TenNguoiLapBaoCao,
    DateTime? ThoiDiemHoanThanh,
    bool LaBaiHocTieuBieu,
    string TrangThaiLenh = "DaDong");

public interface IKnowledgeBaseRepository
{
    Task<List<DANH_MUC_MA_LOI>> QueryFaultCodesAsync(string? nhomThietBiId, string? phanHeKyThuat, string? trangThaiDuyet);
    Task<DANH_MUC_MA_LOI?> GetFaultCodeDetailedAsync(string maLoiId);
    Task<bool> FaultCodeExistsAsync(string maLoiId);
    Task<bool> EquipmentGroupExistsAsync(string nhomThietBiId);
    Task<bool> PriorityExistsAsync(int mucUuTienId);
    Task AddFaultCodeAsync(DANH_MUC_MA_LOI entity);
    Task<List<KnowledgeReportRow>> QueryClosedKnowledgeRowsAsync(
        string? nhomThietBiId,
        string? maLoiId,
        bool? curatedFilter,
        DateTime? fromDate = null,
        DateTime? toDate = null,
        bool includeNonClosedWorkOrders = false);
    Task<int> CountUnclassifiedIncidentReportsAsync();
    Task<(BAO_CAO_SU_CO? Report, string? WorkOrderStatus)> GetIncidentReportWithWoStatusAsync(long baoCaoSuCoId);
    void SetTypicalLessonFlag(BAO_CAO_SU_CO report, bool isTypical);
}

public interface IDashboardQueryRepository
{
    Task<List<THIET_BI>> GetAllEquipmentsWithRelationsAsync();
    Task<List<LENH_BAO_TRI>> GetAllWorkOrdersInRangeOrOpenAsync(DateTime monthStart);
    Task<List<YEU_CAU_BAO_TRI>> GetPendingRequestsWithDetailsAsync();
    Task<List<KE_HOACH_BAO_TRI>> GetActivePlansWithDetailsAsync();
    Task<List<PHU_TUNG>> GetAllPartsAsync();
    Task<List<BAO_CAO_SU_CO>> GetStoppedDowntimeReportsAsync(DateTime start, DateTime end);

    // BC1 / BC3 / BC4 / BC5 queries
    Task<List<string>> GetEquipmentStatusesAsync();
    Task<List<string>> GetRequestStatusesInRangeAsync(DateTime start, DateTime end);
    Task<List<LENH_BAO_TRI>> GetWorkOrdersInRangeAsync(DateTime start, DateTime end);
    Task<List<(string Id, string LenhBaoTriId, decimal ActualHours, string? UnitId, string? UnitName, string? EmpName)>> GetCompletedAssignmentsInRangeAsync(DateTime start, DateTime end);
    Task<decimal> GetConfirmedPartUsageTotalInRangeAsync(DateTime start, DateTime end);
    Task<List<KE_HOACH_BAO_TRI>> GetAllPlansWithEquipmentAndOrdersAsync();
    Task<List<BAO_CAO_SU_CO>> GetIncidentReportsInRangeWithFaultAndWoAsync(DateTime start, DateTime end);
    Task<int> CountUnclassifiedIncidentReportsAsync();
}

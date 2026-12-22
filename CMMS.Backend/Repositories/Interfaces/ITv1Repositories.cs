using CMMS.Backend.Entities;
using CMMS.Shared.DTOs;

namespace CMMS.Backend.Repositories.Interfaces;

/// <summary>
/// Bộ hợp đồng Repository dành riêng cho TV1 (Thiết bị, Yêu cầu sự cố, Kho phụ tùng, Danh mục &amp; Báo cáo Phần B)
/// nhằm tách bỏ phụ thuộc trực tiếp vào CmmsDbContext khỏi tầng Service TV1.
/// </summary>
public interface IThietBiRepository
{
    Task<List<THIET_BI>> QueryEquipmentsAsync(string? viTriId, string? boPhanId, string? nhomId, string? trangThai);
    Task<THIET_BI?> GetDetailedAsync(string thietBiId);
    Task<THIET_BI?> GetWithRelationsReadOnlyAsync(string thietBiId);
    Task<THIET_BI?> GetReadOnlyAsync(string thietBiId);
    Task<THIET_BI?> FindAsync(string thietBiId);
    Task<bool> ExistsAsync(string thietBiId);
    Task<bool> SerialExistsOtherAsync(string serial, string excludeThietBiId);
    Task<bool> HasChildEquipmentsAsync(string thietBiId);
    Task<bool> HasMaintenanceHistoryAsync(string thietBiId);
    Task<bool> HasOpenWorkOrdersAsync(string thietBiId);
    Task<bool> HasActivePlanOrOpenWorkOrderAsync(string thietBiId);
    Task<bool> HasRunningOrPausedWorkOrdersAsync(string thietBiId);
    Task<bool> HasRunningWorkOrdersAsync(string thietBiId);
    Task<List<KE_HOACH_BAO_TRI>> GetActivePlansForDeviceAsync(string thietBiId);
    Task<List<DinhMucLinhKienDto>> GetBomDtosAsync(string thietBiId);
    Task<List<LichSuBaoTriThietBiDto>> GetClosedWorkOrderHistoryAsync(string thietBiId);
    Task<Dictionary<string, List<string>>> GetUsedPartsLabelsByWorkOrdersAsync(List<string> workOrderIds);
    Task<List<ThongSoThietBiDto>> GetSpecsReadOnlyAsync(string thietBiId);
    Task<THONG_SO_THIET_BI?> FindSpecAsync(long thongSoId);
    Task AddSpecAsync(THONG_SO_THIET_BI entity);
    void RemoveSpec(THONG_SO_THIET_BI entity);
    Task<NHOM_THIET_BI?> GetEquipmentGroupReadOnlyAsync(string nhomThietBiId);
    Task<bool> UnitExistsAsync(string donViId);
    Task AddAsync(THIET_BI entity);
    void Remove(THIET_BI entity);
}

public interface IYeuCauRepository
{
    Task<List<CAU_HINH_MUC_UU_TIEN>> GetAllPrioritiesOrderedAsync();
    Task<CAU_HINH_MUC_UU_TIEN?> FindPriorityAsync(int mucUuTienId);
    Task<bool> PriorityExistsAsync(int mucUuTienId);
    Task<bool> PriorityConflictOtherAsync(int excludeId, string tenMucUuTien, int thuTuUuTien);
    Task<List<YEU_CAU_BAO_TRI>> QueryRequestsAsync(string? trangThai, string? nguoiBaoId, bool chiQuaHan, DateTime localNow);
    Task<YEU_CAU_BAO_TRI?> GetDetailedAsync(string yeuCauId);
    Task<YEU_CAU_BAO_TRI?> GetWithEquipmentAsync(string yeuCauId);
    Task<YEU_CAU_BAO_TRI?> GetReadOnlyAsync(string yeuCauId);
    Task<YEU_CAU_BAO_TRI?> FindAsync(string yeuCauId);
    Task<bool> HasLinkedWorkOrderAsync(string yeuCauId);
    Task<string> NextMonthlyCodeAsync(DateTime now);
    Task<THIET_BI?> FindEquipmentAsync(string thietBiId);
    Task<bool> FaultCodeExistsAsync(string maLoiId);
    Task<bool> HasOtherStoppingRequestAsync(string thietBiId, string excludeYeuCauId);
    Task<bool> HasActiveWorkOrderAsync(string thietBiId);
    Task AddAsync(YEU_CAU_BAO_TRI entity);
}

public interface IKhoRepository
{
    Task<List<PHU_TUNG>> QueryPartsAsync(bool chiDuoiToiThieu);
    Task<List<PHU_TUNG>> QueryPartsFilteredAsync(string? keyword, string? loai, bool chiDuoiToiThieu);
    Task<PHU_TUNG?> FindPartAsync(string phuTungId);
    Task<bool> PartExistsAsync(string phuTungId);
    Task<bool> IsPartInUseAsync(string phuTungId);
    Task AddPartAsync(PHU_TUNG entity);
    void RemovePart(PHU_TUNG entity);

    Task<List<DinhMucLinhKienDto>> GetBomDtosByEquipmentAsync(string thietBiId, bool chiThayTheDinhKy);
    Task<bool> EquipmentExistsAsync(string thietBiId);
    Task<DINH_MUC_LINH_KIEN?> FindBomByKeyAsync(string thietBiId, string phuTungId);
    Task<DINH_MUC_LINH_KIEN?> FindBomAsync(long dinhMucId);
    Task AddBomAsync(DINH_MUC_LINH_KIEN entity);
    void RemoveBom(DINH_MUC_LINH_KIEN entity);

    Task<List<PHIEU_CAP_NHAT_TON_KHO>> QueryStockAdjustmentsAsync(string? trangThai);
    Task<bool> HasDuplicateExternalStockRefAsync(string maPhieuKhoNgoai);
    Task<string> NextStockAdjustmentCodeAsync(DateTime now);
    Task<PHIEU_CAP_NHAT_TON_KHO?> GetStockAdjustmentWithDetailsAsync(string phieuId);
    Task<PHIEU_CAP_NHAT_TON_KHO?> GetStockAdjustmentReadOnlyAsync(string phieuId);
    Task AddStockAdjustmentAsync(PHIEU_CAP_NHAT_TON_KHO slip);

    Task<List<PHIEU_DU_TRU_XUAT_DUNG>> QueryIssueSlipsAsync(string? lenhBaoTriId, string? trangThai, string? ktvId);
    Task<LENH_BAO_TRI?> GetWorkOrderWithAssignmentsAsync(string lenhBaoTriId);
    Task<string> NextIssueSlipCodeAsync(DateTime now);
    Task<PHIEU_DU_TRU_XUAT_DUNG?> GetIssueSlipWithDetailsAsync(string phieuXuatId);
    Task<PHIEU_DU_TRU_XUAT_DUNG?> GetIssueSlipReadOnlyAsync(string phieuXuatId);
    Task AddIssueSlipAsync(PHIEU_DU_TRU_XUAT_DUNG slip);
}

public interface IDanhMucRepository
{
    Task<List<DonViDto>> QueryUnitsAsync(string? loaiDonVi, string? keyword);
    Task<PHAN_XUONG_BO_PHAN?> FindUnitAsync(string donViId);
    Task<PHAN_XUONG_BO_PHAN?> GetUnitReadOnlyAsync(string donViId);
    Task<string?> GetParentUnitIdAsync(string donViId);
    Task<bool> UnitExistsAsync(string donViId);
    Task<bool> HasChildUnitsAsync(string donViId);
    Task<bool> HasUnitEmployeesAsync(string donViId);
    Task<bool> HasUnitEquipmentsAsync(string donViId);
    Task<bool> EmployeeExistsAsync(string nhanVienId);
    Task AddUnitAsync(PHAN_XUONG_BO_PHAN entity);
    void RemoveUnit(PHAN_XUONG_BO_PHAN entity);

    Task<List<NhomThietBiDto>> QueryEquipmentGroupsAsync(string? keyword);
    Task<NHOM_THIET_BI?> FindEquipmentGroupAsync(string id);
    Task<bool> EquipmentGroupExistsAsync(string id);
    Task<bool> HasGroupEquipmentsAsync(string id);
    Task<bool> IsEquipmentGroupInUseAsync(string id);
    Task AddEquipmentGroupAsync(NHOM_THIET_BI entity);
    void RemoveEquipmentGroup(NHOM_THIET_BI entity);

    Task<List<MaLoiDto>> QueryFaultCodesAsync(string? keyword);
    Task<DANH_MUC_MA_LOI?> FindFaultCodeAsync(string id);
    Task<bool> FaultCodeExistsAsync(string id);
    Task<bool> IsFaultCodeInUseAsync(string id);
    Task AddFaultCodeAsync(DANH_MUC_MA_LOI entity);
    void RemoveFaultCode(DANH_MUC_MA_LOI entity);
}

/// <summary>
/// Port truy vấn dữ liệu cho Báo cáo Phần B của TV1 (BC2, BC3, BC6, BC7),
/// giúp BaoCaoService.PartB.cs không còn giữ tham chiếu trực tiếp tới CmmsDbContext.
/// </summary>
public interface ITv1ReportQueryRepository
{
    Task<List<THIET_BI>> GetBc2EquipmentsAsync(ReportFilterReq filter);
    Task<List<KE_HOACH_BAO_TRI>> GetBc3ActiveAndPausedPlansAsync();
    Task<List<PHU_TUNG>> GetBc6PartsAsync(bool chiDuoiToiThieu);
    Task<List<PHU_TUNG>> GetAllPartsReadOnlyAsync();
    Task<List<(string PhuTungId, decimal SoLuongThayDoi)>> GetConfirmedStockAdditionsInRangeAsync(DateTime start, DateTime end);
    Task<List<CHI_TIET_PHIEU_XUAT>> GetConfirmedIssueDetailsInRangeAsync(DateTime start, DateTime end);
}

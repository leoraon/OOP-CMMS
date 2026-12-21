using CMMS.Backend.Entities;
using CMMS.Shared.DTOs;

namespace CMMS.Backend.Repositories.Interfaces;

/// <summary>
/// Bộ hợp đồng Repository dành riêng cho TV1 (Thiết bị, Yêu cầu sự cố, Kho phụ tùng &amp; Báo cáo Phần B)
/// nhằm tách bỏ phụ thuộc trực tiếp vào CmmsDbContext khỏi tầng Service TV1.
/// </summary>
public interface IThietBiRepository
{
    Task<List<THIET_BI>> QueryEquipmentsAsync(string? viTriId, string? boPhanId, string? nhomId, string? trangThai);
    Task<THIET_BI?> GetDetailedAsync(string thietBiId);
    Task<THIET_BI?> FindAsync(string thietBiId);
    Task<bool> ExistsAsync(string thietBiId);
    Task<bool> SerialExistsOtherAsync(string serial, string excludeThietBiId);
    Task<bool> HasChildEquipmentsAsync(string thietBiId);
    Task<bool> HasMaintenanceHistoryAsync(string thietBiId);
    Task<bool> HasOpenWorkOrdersAsync(string thietBiId);
    Task AddAsync(THIET_BI entity);
    void Remove(THIET_BI entity);
}

public interface IYeuCauRepository
{
    Task<List<CAU_HINH_MUC_UU_TIEN>> GetAllPrioritiesOrderedAsync();
    Task<CAU_HINH_MUC_UU_TIEN?> FindPriorityAsync(int mucUuTienId);
    Task<bool> PriorityConflictOtherAsync(int excludeId, string tenMucUuTien, int thuTuUuTien);
    Task<List<YEU_CAU_BAO_TRI>> QueryRequestsAsync(string? trangThai, string? nguoiBaoId, bool chiQuaHan, DateTime localNow);
    Task<YEU_CAU_BAO_TRI?> GetDetailedAsync(string yeuCauId);
    Task<YEU_CAU_BAO_TRI?> FindAsync(string yeuCauId);
    Task<bool> HasLinkedWorkOrderAsync(string yeuCauId);
    Task AddAsync(YEU_CAU_BAO_TRI entity);
}

public interface IKhoRepository
{
    Task<List<PHU_TUNG>> QueryPartsAsync(bool chiDuoiToiThieu);
    Task<PHU_TUNG?> FindPartAsync(string phuTungId);
    Task<bool> PartExistsAsync(string phuTungId);
    Task AddPartAsync(PHU_TUNG entity);
    void RemovePart(PHU_TUNG entity);

    Task<List<PHIEU_CAP_NHAT_TON_KHO>> QueryStockAdjustmentsAsync(string? trangThai);
    Task<PHIEU_CAP_NHAT_TON_KHO?> GetStockAdjustmentWithDetailsAsync(string phieuId);
    Task AddStockAdjustmentAsync(PHIEU_CAP_NHAT_TON_KHO slip);

    Task<List<PHIEU_DU_TRU_XUAT_DUNG>> QueryIssueSlipsAsync(string? lenhBaoTriId, string? trangThai, string? ktvId);
    Task<PHIEU_DU_TRU_XUAT_DUNG?> GetIssueSlipWithDetailsAsync(string phieuXuatId);
    Task AddIssueSlipAsync(PHIEU_DU_TRU_XUAT_DUNG slip);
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

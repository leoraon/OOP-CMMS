using CMMS.Shared.DTOs;

namespace CMMS.Backend.Services.Contracts;

public sealed record EquipmentBasicInfo(
    string ThietBiId,
    string TenThietBi,
    string NhomThietBiId,
    string? TenNhomThietBi,
    string TrangThaiVanHanh,
    int? ChuKyBaoTriKhuyenNghiNgay);

public sealed record EquipmentFleetSummary(
    int TongThietBi,
    int DangHoatDong,
    int DungDoSuCo,
    int DangBaoTri,
    int DuPhong,
    int NgungSuDung,
    double TiLeSanSangPhanTram);

/// <summary>
/// Port TV1 cung cấp cho TV2: kiểm tra phiếu vật tư treo và giải phóng giữ chỗ khi hủy lệnh.
/// </summary>
public interface IKhoInventoryPort
{
    Task<bool> HasPendingOrUnconfirmedMaterialSlipAsync(string lenhBaoTriId, CancellationToken ct = default);
    Task<bool> HasConfirmedMaterialSlipAsync(string lenhBaoTriId, CancellationToken ct = default);
    Task ReleaseReservedPartsForCancelledWorkOrderAsync(string lenhBaoTriId, CancellationToken ct = default);
}

/// <summary>
/// Port TV1 cung cấp cho TV2: truy vấn thông tin thiết bị phục vụ điều phối/Dashboard và đồng bộ trạng thái vận hành.
/// </summary>
public interface IEquipmentPort
{
    Task<EquipmentBasicInfo?> GetEquipmentBasicAsync(string thietBiId, CancellationToken ct = default);
    Task<IReadOnlyDictionary<string, EquipmentBasicInfo>> GetEquipmentMapAsync(IEnumerable<string> thietBiIds, CancellationToken ct = default);
    Task<EquipmentFleetSummary> GetFleetSummaryAsync(CancellationToken ct = default);
    Task UpdateOperatingStatusAsync(string thietBiId, string newStatus, CancellationToken ct = default);
}

/// <summary>
/// Port TV2 cung cấp cho TV1: tra cứu sự tồn tại và trạng thái Lệnh bảo trì khi lập phiếu kho.
/// </summary>
public interface IWorkOrderPort
{
    Task<bool> WorkOrderExistsAsync(string lenhBaoTriId, CancellationToken ct = default);
    Task<string?> GetWorkOrderStatusAsync(string lenhBaoTriId, CancellationToken ct = default);
    Task<bool> IsTechnicianAssignedToWorkOrderAsync(string lenhBaoTriId, string nhanVienId, CancellationToken ct = default);
}

/// <summary>
/// Port TV2 cung cấp cho TV1: gợi ý mã lỗi chuẩn hóa từ mô tả tự nhiên khi tạo yêu cầu báo hỏng.
/// </summary>
public interface IKnowledgeBaseQueryPort
{
    Task<IReadOnlyList<FaultCodeDetailDto>> SuggestFaultCodesAsync(
        string naturalQuery,
        string? nhomThietBiId = null,
        CancellationToken ct = default);
}

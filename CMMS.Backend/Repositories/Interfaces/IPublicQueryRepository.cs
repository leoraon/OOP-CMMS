using CMMS.Backend.Entities;
using CMMS.Shared.DTOs;

namespace CMMS.Backend.Repositories.Interfaces;

public interface IPublicQueryRepository
{
    Task<List<string>> GetAllEquipmentStatusesAsync(CancellationToken ct = default);
    Task<int> CountPhanXuongAsync(CancellationToken ct = default);
    Task<int> CountNhomThietBiAsync(CancellationToken ct = default);
    Task<List<PublicDonViOptionDto>> GetDonViOptionsAsync(CancellationToken ct = default);
    Task<List<PublicNhomThietBiOptionDto>> GetNhomThietBiOptionsAsync(CancellationToken ct = default);
    Task<List<THIET_BI>> SearchEquipmentAsync(
        string? viTriId,
        string? nhomId,
        string? trangThai,
        CancellationToken ct = default);
    Task<THIET_BI?> GetEquipmentDetailAsync(string id, CancellationToken ct = default);
}

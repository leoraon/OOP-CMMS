using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;

namespace CMMS.Backend.Services.Interfaces;

public interface IPublicQueryService
{
    Task<ApiResponse<PublicOverviewDto>> GetOverviewAsync(string? diaChiIp, string nguonTruyCap, CancellationToken ct = default);
    Task<ApiResponse<PublicFiltersDto>> GetFiltersAsync(CancellationToken ct = default);
    Task<ApiResponse<List<PublicThietBiItemDto>>> SearchThietBiAsync(
        string? keyword,
        string? viTriId,
        string? nhomId,
        string? trangThai,
        bool tree = true,
        CancellationToken ct = default);
    Task<ApiResponse<PublicThietBiDetailDto>> GetDetailAsync(string id, CancellationToken ct = default);
}

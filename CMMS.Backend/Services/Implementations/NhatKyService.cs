using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.Extensions.DependencyInjection;

namespace CMMS.Backend.Services.Implementations;

public class NhatKyService : INhatKyService
{
    private readonly INhatKyRepository _repo;
    private readonly TimeProvider _timeProvider;

    [ActivatorUtilitiesConstructor]
    public NhatKyService(INhatKyRepository repo, TimeProvider? timeProvider = null)
    {
        _repo = repo;
        _timeProvider = timeProvider ?? TimeProvider.System;
    }

    internal NhatKyService(Entities.CmmsDbContext db, TimeProvider? timeProvider = null)
        : this(new EfNhatKyRepository(db), timeProvider) { }

    public async Task<ApiResponse<List<NhatKyDto>>> SearchAsync(NhatKyFilterReq filter)
    {
        if (filter.TuNgay.HasValue && filter.DenNgay.HasValue)
        {
            var denCheck = filter.DenNgay.Value.TimeOfDay == TimeSpan.Zero
                ? filter.DenNgay.Value.Date.AddDays(1).AddTicks(-1)
                : filter.DenNgay.Value;
            if (filter.TuNgay.Value.Date > filter.DenNgay.Value.Date || filter.TuNgay.Value > denCheck)
                return ApiResponse<List<NhatKyDto>>.Fail("Từ ngày không được lớn hơn đến ngày.");
        }

        var list = await _repo.QueryLogsAsync(filter);
        return ApiResponse<List<NhatKyDto>>.Ok(list);
    }

    public async Task<ApiResponse<NhatKySummaryDto>> GetSummaryAsync(string? currentIp, string currentSource)
    {
        var since24h = _timeProvider.GetLocalNow().DateTime.AddHours(-24);
        var logs = await _repo.QueryLogStatsAsync();

        return ApiResponse<NhatKySummaryDto>.Ok(new NhatKySummaryDto
        {
            TongSoBanGhi = logs.Count,
            SoTruyCapLan = logs.Count(l => l.NguonTruyCap == CmmsConstants.NguonTruyCap.Lan),
            SoTruyCapInternet = logs.Count(l => l.NguonTruyCap == CmmsConstants.NguonTruyCap.Internet),
            SoThaoTacInternet24h = logs.Count(l => l.NguonTruyCap == CmmsConstants.NguonTruyCap.Internet && l.ThoiDiem >= since24h),
            SoDangNhapThatBai24h = logs.Count(l => l.LoaiThaoTac == CmmsConstants.LoaiThaoTacLog.DangNhapThatBai && l.ThoiDiem >= since24h),
            NguonHienTai = currentSource,
            DiaChiIPHienTai = currentIp
        });
    }
}

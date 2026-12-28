using CMMS.Backend.Entities;
using CMMS.Backend.Repositories.Adapters;
using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Contracts;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.Extensions.DependencyInjection;

namespace CMMS.Backend.Services.Implementations;

public class DashboardService : IDashboardService
{
    private readonly IDashboardQueryRepository _repo;
    private readonly IEquipmentPort _equipmentPort;
    private readonly TimeProvider _timeProvider;

    [ActivatorUtilitiesConstructor]
    public DashboardService(
        IDashboardQueryRepository repo,
        IEquipmentPort equipmentPort,
        TimeProvider? timeProvider = null)
    {
        _repo = repo;
        _equipmentPort = equipmentPort;
        _timeProvider = timeProvider ?? TimeProvider.System;
    }

    internal DashboardService(CmmsDbContext db, TimeProvider? timeProvider = null)
        : this(new EfDashboardQueryRepository(db), new EfEquipmentPort(db), timeProvider) { }

    public async Task<ApiResponse<DashboardSummaryDto>> GetSummaryAsync()
    {
        var now = _timeProvider.GetLocalNow().DateTime;
        var today = DateOnly.FromDateTime(now);
        var monthStart = new DateTime(now.Year, now.Month, 1);
        var nextMonthStart = monthStart.AddMonths(1);

        var fleet = await _equipmentPort.GetFleetSummaryAsync();
        var equipments = await _repo.GetAllEquipmentsWithRelationsAsync();
        var wos = await _repo.GetAllWorkOrdersInRangeOrOpenAsync(monthStart);

        var coCauLenh = wos
            .GroupBy(w => w.TrangThaiLenh)
            .Select(g => new TrangThaiCountDto { TrangThai = g.Key, SoLuong = g.Count() })
            .OrderByDescending(x => x.SoLuong)
            .ToList();

        var pendingRequests = await _repo.GetPendingRequestsWithDetailsAsync();
        var overdueRequestsRaw = pendingRequests
            .Where(y => y.HanPhanHoi < now)
            .OrderBy(y => y.HanPhanHoi)
            .ToList();

        var activePlans = await _repo.GetActivePlansWithDetailsAsync();
        var overduePlans = activePlans
            .Select(k => KeHoachService.MapDto(k, today))
            .Where(dto => dto.TrangThaiHan is "QuaHan_DangCoLenh" or "QuaHan_ChuaCoLenh")
            .OrderBy(dto => dto.MocHanMoiNhat)
            .ToList();

        var parts = await _repo.GetAllPartsAsync();
        var lowStockParts = parts
            .Select(KhoService.MapPhuTungDto)
            .Where(p => p.IsDuoiMucToiThieu)
            .OrderBy(p => p.TonKhoKhaDung)
            .ToList();

        var downtimeReports = await _repo.GetStoppedDowntimeReportsAsync(monthStart, now);
        double totalDowntime = Math.Round(downtimeReports.Sum(b =>
            b.CoDungMay && b.ThoiDiemXayRa.HasValue && b.ThoiDiemKhoiPhuc.HasValue
                ? Math.Max(0, (b.ThoiDiemKhoiPhuc.Value - b.ThoiDiemXayRa.Value).TotalHours)
                : 0), 2);

        var maintainedDeviceIds = wos
            .Where(w => w.ThoiGianDuKienBatDau >= monthStart
                     && w.ThoiGianDuKienBatDau < nextMonthStart
                     && w.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaHuy
                     && w.TrangThaiLenh != CmmsConstants.TrangThaiLenh.MoiTao)
            .Select(w => w.ThietBiId)
            .Distinct()
            .ToHashSet();

        var stoppedMachines = equipments
            .Where(e => e.TrangThaiVanHanh == CmmsConstants.TrangThaiThietBi.DungDoSuCo)
            .OrderBy(e => e.ThietBiId)
            .Select(ThietBiService.MapDto)
            .ToList();

        var activeDevices = equipments
            .Where(e => e.TrangThaiVanHanh != CmmsConstants.TrangThaiThietBi.NgungSuDung)
            .ToList();

        var unclassifiedCount = await _repo.CountUnclassifiedIncidentReportsAsync();

        return ApiResponse<DashboardSummaryDto>.Ok(new DashboardSummaryDto
        {
            SoMayDaBaoTriTrongThang = activeDevices.Count(e => maintainedDeviceIds.Contains(e.ThietBiId)),
            SoMayChuaBaoTriTrongThang = activeDevices.Count(e => !maintainedDeviceIds.Contains(e.ThietBiId)),
            SoMayQuaHanPM = overduePlans.Select(k => k.ThietBiId).Distinct().Count(),
            TongSoThietBi = fleet.TongThietBi,
            TongPhuTung = parts.Count,
            SoPhuTungDuoiToiThieu = lowStockParts.Count,
            TongGioDungMayTrongThang = totalDowntime,
            SoBaoCaoChuaPhanLoai = unclassifiedCount,
            CoCauLenhTheoTrangThai = coCauLenh,
            MayDangDungSuCo = stoppedMachines,
            YeuCauQuaHanPhanHoi = overdueRequestsRaw.Select(y => YeuCauService.MapDto(y, now)).ToList(),
            KeHoachQuaHan = overduePlans,
            PhuTungDuoiToiThieu = lowStockParts
        });
    }
}

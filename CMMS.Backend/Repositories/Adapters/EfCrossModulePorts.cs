using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Services.Contracts;
using CMMS.Backend.Services.Events;
using CMMS.Shared.Enums;
using Microsoft.EntityFrameworkCore;

namespace CMMS.Backend.Repositories.Adapters;

/// <summary>
/// Bộ điều hợp EF Core cài đặt tạm thời các Port thuộc sở hữu TV1 (<see cref="IKhoInventoryPort"/>, <see cref="IEquipmentPort"/>)
/// và Observer cập nhật thiết bị khi lệnh bảo trì đổi trạng thái.
/// Giúp Service TV2 hoàn toàn sạch EF Core và chạy đồng bộ 100% trước khi TV1 nối trực tiếp Service TV1.
/// </summary>
public sealed class EfKhoInventoryPort(CmmsDbContext db) : IKhoInventoryPort
{
    public Task<bool> HasPendingOrUnconfirmedMaterialSlipAsync(string lenhBaoTriId, CancellationToken ct = default)
        => db.PHIEU_DU_TRU_XUAT_DUNG.AnyAsync(p =>
            p.LenhBaoTriId == lenhBaoTriId
            && p.TrangThaiPhieu != CmmsConstants.TrangThaiPhieuXuat.DaXacNhanTruTon
            && p.TrangThaiPhieu != CmmsConstants.TrangThaiPhieuXuat.DaHuy,
            ct);

    public async Task ReleaseReservedPartsForCancelledWorkOrderAsync(string lenhBaoTriId, CancellationToken ct = default)
    {
        var pendingSlips = await db.PHIEU_DU_TRU_XUAT_DUNG
            .Include(p => p.ChiTiets)
            .Where(p => p.LenhBaoTriId == lenhBaoTriId
                && (p.TrangThaiPhieu == CmmsConstants.TrangThaiPhieuXuat.DangDuTru
                    || p.TrangThaiPhieu == CmmsConstants.TrangThaiPhieuXuat.DaKhaiBaoThucDung
                    || p.TrangThaiPhieu == CmmsConstants.TrangThaiPhieuXuat.ChoDuyetVuotDuTru))
            .ToListAsync(ct);

        if (pendingSlips.Count == 0)
            return;

        var partIds = pendingSlips.SelectMany(s => s.ChiTiets.Select(c => c.PhuTungId)).Distinct().ToList();
        var parts = await db.PHU_TUNG
            .Where(pt => partIds.Contains(pt.PhuTungId))
            .ToDictionaryAsync(pt => pt.PhuTungId, ct);

        foreach (var slip in pendingSlips)
        {
            foreach (var ctLine in slip.ChiTiets)
            {
                if (parts.TryGetValue(ctLine.PhuTungId, out var part))
                {
                    part.SoLuongDangDuTru = Math.Max(0, part.SoLuongDangDuTru - ctLine.SoLuongDuTru);
                }
            }
            slip.TrangThaiPhieu = CmmsConstants.TrangThaiPhieuXuat.DaHuy;
            slip.GhiChu = string.IsNullOrWhiteSpace(slip.GhiChu)
                ? "Tự động hủy giữ chỗ do lệnh bảo trì bị hủy."
                : $"{slip.GhiChu} | Tự động hủy giữ chỗ do lệnh bảo trì bị hủy.";
        }
    }
}

public sealed class EfEquipmentPort(CmmsDbContext db) : IEquipmentPort
{
    public async Task<EquipmentBasicInfo?> GetEquipmentBasicAsync(string thietBiId, CancellationToken ct = default)
    {
        var tb = await db.THIET_BI
            .Include(t => t.NhomThietBi)
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.ThietBiId == thietBiId, ct);

        return tb is null
            ? null
            : new EquipmentBasicInfo(
                tb.ThietBiId,
                tb.TenThietBi,
                tb.NhomThietBiId,
                tb.NhomThietBi?.TenNhom,
                tb.TrangThaiVanHanh,
                tb.ChuKyBaoTriKhuyenNghiNgay);
    }

    public async Task<IReadOnlyDictionary<string, EquipmentBasicInfo>> GetEquipmentMapAsync(
        IEnumerable<string> thietBiIds,
        CancellationToken ct = default)
    {
        var ids = thietBiIds.Distinct().ToList();
        if (ids.Count == 0)
            return new Dictionary<string, EquipmentBasicInfo>();

        var items = await db.THIET_BI
            .Include(t => t.NhomThietBi)
            .AsNoTracking()
            .Where(t => ids.Contains(t.ThietBiId))
            .ToListAsync(ct);

        return items.ToDictionary(
            t => t.ThietBiId,
            t => new EquipmentBasicInfo(
                t.ThietBiId,
                t.TenThietBi,
                t.NhomThietBiId,
                t.NhomThietBi?.TenNhom,
                t.TrangThaiVanHanh,
                t.ChuKyBaoTriKhuyenNghiNgay));
    }

    public async Task<EquipmentFleetSummary> GetFleetSummaryAsync(CancellationToken ct = default)
    {
        var statuses = await db.THIET_BI
            .AsNoTracking()
            .Select(t => t.TrangThaiVanHanh)
            .ToListAsync(ct);

        int total = statuses.Count;
        int dangHoatDong = statuses.Count(s => s == CmmsConstants.TrangThaiThietBi.DangHoatDong);
        int dungSuCo = statuses.Count(s => s == CmmsConstants.TrangThaiThietBi.DungDoSuCo);
        int dangBaoTri = statuses.Count(s => s == CmmsConstants.TrangThaiThietBi.DangBaoTri);
        int duPhong = statuses.Count(s => s == CmmsConstants.TrangThaiThietBi.DuPhong);
        int ngungSuDung = statuses.Count(s => s == CmmsConstants.TrangThaiThietBi.NgungSuDung);

        double tiLe = total > 0 ? Math.Round((double)dangHoatDong / total * 100, 1) : 100.0;
        return new EquipmentFleetSummary(total, dangHoatDong, dungSuCo, dangBaoTri, duPhong, ngungSuDung, tiLe);
    }

    public async Task UpdateOperatingStatusAsync(string thietBiId, string newStatus, CancellationToken ct = default)
    {
        var tb = await db.THIET_BI.FirstOrDefaultAsync(t => t.ThietBiId == thietBiId, ct);
        if (tb is null) return;
        if (tb.TrangThaiVanHanh != CmmsConstants.TrangThaiThietBi.NgungSuDung)
            tb.TrangThaiVanHanh = newStatus;
    }
}

/// <summary>
/// Observer lắng nghe các sự kiện vòng đời Lệnh bảo trì để đồng bộ trạng thái Thiết bị &amp; Yêu cầu báo hỏng (TV1 ↔ TV2).
/// </summary>
public sealed class WorkOrderLifecycleCrossModuleHandler(
    CmmsDbContext db,
    IEquipmentPort equipmentPort,
    IKhoInventoryPort khoPort)
    : IDomainEventHandler<WorkOrderStartedEvent>,
      IDomainEventHandler<WorkOrderClosedEvent>,
      IDomainEventHandler<WorkOrderCancelledEvent>,
      IDomainEventHandler<EquipmentDecommissionedEvent>
{
    public async Task HandleAsync(WorkOrderStartedEvent ev, CancellationToken ct = default)
    {
        var current = await db.THIET_BI.FirstOrDefaultAsync(t => t.ThietBiId == ev.ThietBiId, ct);
        if (current != null && current.TrangThaiVanHanh != CmmsConstants.TrangThaiThietBi.NgungSuDung)
        {
            await equipmentPort.UpdateOperatingStatusAsync(
                ev.ThietBiId,
                CmmsConstants.TrangThaiThietBi.DangBaoTri,
                ct);
        }

        if (ev.LoaiLenh == CmmsConstants.LoaiLenh.BaoTriSuCo)
        {
            var req = await db.YEU_CAU_BAO_TRI
                .FirstOrDefaultAsync(y => db.LENH_BAO_TRI.Any(w => w.LenhBaoTriId == ev.LenhBaoTriId && w.YeuCauId == y.YeuCauId), ct);
            if (req != null && req.TrangThaiYeuCau == CmmsConstants.TrangThaiYeuCau.DaPheDuyet)
                req.TrangThaiYeuCau = CmmsConstants.TrangThaiYeuCau.DangXuLy;
        }
    }

    public async Task HandleAsync(WorkOrderClosedEvent ev, CancellationToken ct = default)
    {
        if (!string.IsNullOrWhiteSpace(ev.YeuCauId))
        {
            var req = await db.YEU_CAU_BAO_TRI.FirstOrDefaultAsync(y => y.YeuCauId == ev.YeuCauId, ct);
            if (req != null)
                req.TrangThaiYeuCau = CmmsConstants.TrangThaiYeuCau.HoanThanh;
        }

        if (!string.IsNullOrWhiteSpace(ev.KeHoachId))
        {
            var plan = await db.KE_HOACH_BAO_TRI.FirstOrDefaultAsync(k => k.KeHoachId == ev.KeHoachId, ct);
            if (plan != null)
            {
                var doneDate = DateOnly.FromDateTime(ev.OccurredOn);
                var nextDue = MaintenanceScheduleHelper.CalculateNextDueDateAfterCompletion(
                    plan.NgayDenHanTiepTheo,
                    doneDate,
                    plan.DonViChuKy,
                    plan.GiaTriChuKy,
                    plan.NgayBatDauApDung);
                plan.RecordWorkOrderClosed(doneDate, nextDue);
            }
        }

        await RecoverEquipmentOperatingStatusAsync(ev.ThietBiId, ev.LenhBaoTriId, ev.YeuCauId, ct);
    }

    private async Task RecoverEquipmentOperatingStatusAsync(
        string thietBiId,
        string excludedWorkOrderId,
        string? excludedRequestId,
        CancellationToken ct)
    {
        var current = await db.THIET_BI.AsNoTracking().FirstOrDefaultAsync(t => t.ThietBiId == thietBiId, ct);
        if (current == null || (current.TrangThaiVanHanh != CmmsConstants.TrangThaiThietBi.DangBaoTri
            && current.TrangThaiVanHanh != CmmsConstants.TrangThaiThietBi.DungDoSuCo))
        {
            return;
        }

        bool hasOtherRunningWo = await db.LENH_BAO_TRI.AnyAsync(l =>
            l.ThietBiId == thietBiId
            && l.LenhBaoTriId != excludedWorkOrderId
            && (l.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DangThucHien
                || l.TrangThaiLenh == CmmsConstants.TrangThaiLenh.TamDung), ct);

        if (hasOtherRunningWo)
        {
            await equipmentPort.UpdateOperatingStatusAsync(thietBiId, CmmsConstants.TrangThaiThietBi.DangBaoTri, ct);
            return;
        }

        bool hasPendingStoppageRequest = await db.YEU_CAU_BAO_TRI.AnyAsync(y =>
            y.ThietBiId == thietBiId
            && (excludedRequestId == null || y.YeuCauId != excludedRequestId)
            && y.MayDangDung
            && (y.TrangThaiYeuCau == CmmsConstants.TrangThaiYeuCau.ChoTiepNhan
                || y.TrangThaiYeuCau == CmmsConstants.TrangThaiYeuCau.DaPheDuyet
                || y.TrangThaiYeuCau == CmmsConstants.TrangThaiYeuCau.DangXuLy), ct);

        await equipmentPort.UpdateOperatingStatusAsync(
            thietBiId,
            hasPendingStoppageRequest ? CmmsConstants.TrangThaiThietBi.DungDoSuCo : CmmsConstants.TrangThaiThietBi.DangHoatDong,
            ct);
    }

    public async Task HandleAsync(WorkOrderCancelledEvent ev, CancellationToken ct = default)
    {
        await khoPort.ReleaseReservedPartsForCancelledWorkOrderAsync(ev.LenhBaoTriId, ct);

        if (!string.IsNullOrWhiteSpace(ev.YeuCauId))
        {
            var req = await db.YEU_CAU_BAO_TRI.FirstOrDefaultAsync(y => y.YeuCauId == ev.YeuCauId, ct);
            if (req != null && req.TrangThaiYeuCau == CmmsConstants.TrangThaiYeuCau.DangXuLy)
                req.TrangThaiYeuCau = CmmsConstants.TrangThaiYeuCau.DaPheDuyet;
        }

        await RecoverEquipmentOperatingStatusAsync(ev.ThietBiId, ev.LenhBaoTriId, null, ct);
    }

    public async Task HandleAsync(EquipmentDecommissionedEvent ev, CancellationToken ct = default)
    {
        var activePlans = await db.KE_HOACH_BAO_TRI
            .Where(k => k.ThietBiId == ev.ThietBiId
                     && (k.TrangThaiKeHoach == CmmsConstants.TrangThaiKeHoach.DangApDung
                         || k.TrangThaiKeHoach == CmmsConstants.TrangThaiKeHoach.TamDung))
            .ToListAsync(ct);

        foreach (var plan in activePlans)
            plan.Deactivate();
    }
}

/// <summary>
/// EventBus gọn dùng cho các test tích hợp khởi tạo Service trực tiếp không qua DI container.
/// </summary>
public sealed class DirectDomainEventBus(WorkOrderLifecycleCrossModuleHandler handler) : IDomainEventBus
{
    public Task PublishAsync<TEvent>(TEvent domainEvent, CancellationToken ct = default)
        where TEvent : IDomainEvent
        => domainEvent switch
        {
            WorkOrderStartedEvent started => handler.HandleAsync(started, ct),
            WorkOrderClosedEvent closed => handler.HandleAsync(closed, ct),
            WorkOrderCancelledEvent cancelled => handler.HandleAsync(cancelled, ct),
            EquipmentDecommissionedEvent decommissioned => handler.HandleAsync(decommissioned, ct),
            _ => Task.CompletedTask
        };
}

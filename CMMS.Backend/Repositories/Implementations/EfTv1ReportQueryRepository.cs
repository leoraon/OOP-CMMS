using CMMS.Backend.Entities;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.Enums;
using Microsoft.EntityFrameworkCore;

namespace CMMS.Backend.Repositories.Implementations;

public sealed class EfTv1ReportQueryRepository(CmmsDbContext db) : ITv1ReportQueryRepository
{
    public Task<List<THIET_BI>> GetBc2EquipmentsAsync(ReportFilterReq filter)
    {
        var q = db.THIET_BI.AsNoTracking()
            .Include(t => t.ThietBiCha)
            .Include(t => t.NhomThietBi)
            .Include(t => t.ViTriLapDat)
            .Include(t => t.BoPhanQuanLy)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(filter.ViTriLapDatId))
            q = q.Where(t => t.ViTriLapDatId == filter.ViTriLapDatId);
        if (!string.IsNullOrWhiteSpace(filter.BoPhanQuanLyId))
            q = q.Where(t => t.BoPhanQuanLyId == filter.BoPhanQuanLyId);
        if (!string.IsNullOrWhiteSpace(filter.NhomThietBiId))
            q = q.Where(t => t.NhomThietBiId == filter.NhomThietBiId);
        if (!string.IsNullOrWhiteSpace(filter.TrangThaiVanHanh))
            q = q.Where(t => t.TrangThaiVanHanh == filter.TrangThaiVanHanh);

        return q.OrderBy(t => t.ThietBiId).ToListAsync();
    }

    public Task<List<KE_HOACH_BAO_TRI>> GetBc3ActiveAndPausedPlansAsync()
        => db.KE_HOACH_BAO_TRI.AsNoTracking()
            .Include(k => k.ThietBi)
            .Include(k => k.LenhBaoTris)
            .Where(k => k.TrangThaiKeHoach != CmmsConstants.TrangThaiKeHoach.NgungApDung)
            .ToListAsync();

    public Task<List<PHU_TUNG>> GetBc6PartsAsync(bool chiDuoiToiThieu)
    {
        var q = db.PHU_TUNG.AsNoTracking().AsQueryable();
        if (chiDuoiToiThieu)
            q = q.Where(p => p.SoLuongTonHienCo <= p.MucTonToiThieu);

        return q.OrderBy(p => p.SoLuongTonHienCo - p.MucTonToiThieu).ToListAsync();
    }

    public Task<List<PHU_TUNG>> GetAllPartsReadOnlyAsync()
        => db.PHU_TUNG.AsNoTracking().ToListAsync();

    public async Task<List<(string PhuTungId, decimal SoLuongThayDoi)>> GetConfirmedStockAdditionsInRangeAsync(DateTime start, DateTime end)
    {
        var rows = await db.CHI_TIET_CAP_NHAT_TON_KHO.AsNoTracking()
            .Where(c => c.PhieuCapNhat.TrangThaiPhieu == CmmsConstants.TrangThaiCapNhatKho.DaXacNhan
                     && c.PhieuCapNhat.ThoiDiemXacNhan.HasValue
                     && c.PhieuCapNhat.ThoiDiemXacNhan.Value >= start
                     && c.PhieuCapNhat.ThoiDiemXacNhan.Value <= end)
            .Select(c => new { c.PhuTungId, c.SoLuongThayDoi })
            .ToListAsync();

        return rows.Select(x => (x.PhuTungId, x.SoLuongThayDoi)).ToList();
    }

    public Task<List<CHI_TIET_PHIEU_XUAT>> GetConfirmedIssueDetailsInRangeAsync(DateTime start, DateTime end)
        => db.CHI_TIET_PHIEU_XUAT.AsNoTracking()
            .Include(c => c.PhuTung)
            .Include(c => c.PhieuXuat).ThenInclude(p => p.NguoiKhaiBao)
            .Where(c => c.PhieuXuat.TrangThaiPhieu == CmmsConstants.TrangThaiPhieuXuat.DaXacNhanTruTon
                     && c.PhieuXuat.ThoiDiemXacNhan.HasValue
                     && c.PhieuXuat.ThoiDiemXacNhan.Value >= start
                     && c.PhieuXuat.ThoiDiemXacNhan.Value <= end)
            .ToListAsync();
}

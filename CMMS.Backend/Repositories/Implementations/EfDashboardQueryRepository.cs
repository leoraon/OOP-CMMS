using CMMS.Backend.Entities;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Shared.Enums;
using Microsoft.EntityFrameworkCore;

namespace CMMS.Backend.Repositories.Implementations;

public sealed class EfDashboardQueryRepository(CmmsDbContext db) : IDashboardQueryRepository
{
    public Task<List<THIET_BI>> GetAllEquipmentsWithRelationsAsync()
        => db.THIET_BI.AsNoTracking()
            .Include(t => t.ThietBiCha)
            .Include(t => t.NhomThietBi)
            .Include(t => t.ViTriLapDat)
            .Include(t => t.BoPhanQuanLy)
            .ToListAsync();

    public Task<List<LENH_BAO_TRI>> GetAllWorkOrdersInRangeOrOpenAsync(DateTime monthStart)
        => db.LENH_BAO_TRI.AsNoTracking()
            .Include(l => l.ThietBi)
            .Include(l => l.MucUuTien)
            .Where(l => l.ThoiGianDuKienBatDau >= monthStart
                     || (l.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaDong
                         && l.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaHuy))
            .ToListAsync();

    public Task<List<YEU_CAU_BAO_TRI>> GetPendingRequestsWithDetailsAsync()
        => db.YEU_CAU_BAO_TRI.AsNoTracking()
            .Include(y => y.ThietBi)
            .Include(y => y.NguoiBao)
            .Include(y => y.NguoiDuyet)
            .Include(y => y.MaLoi)
            .Include(y => y.MucUuTienDeXuat)
            .Include(y => y.MucUuTienChinhThuc)
            .Where(y => y.TrangThaiYeuCau == CmmsConstants.TrangThaiYeuCau.ChoTiepNhan)
            .ToListAsync();

    public Task<List<KE_HOACH_BAO_TRI>> GetActivePlansWithDetailsAsync()
        => db.KE_HOACH_BAO_TRI.AsNoTracking()
            .Include(k => k.ThietBi)
            .Include(k => k.MauChecklist)
            .Include(k => k.LenhBaoTris)
            .Where(k => k.TrangThaiKeHoach == CmmsConstants.TrangThaiKeHoach.DangApDung
                     && k.ThietBi.TrangThaiVanHanh != CmmsConstants.TrangThaiThietBi.NgungSuDung)
            .ToListAsync();

    public Task<List<PHU_TUNG>> GetAllPartsAsync()
        => db.PHU_TUNG.AsNoTracking().ToListAsync();

    public Task<List<BAO_CAO_SU_CO>> GetStoppedDowntimeReportsAsync(DateTime start, DateTime end)
        => db.BAO_CAO_SU_CO.AsNoTracking()
            .Include(b => b.LenhBaoTri)
            .Where(b => b.CoDungMay
                     && b.LenhBaoTri.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaHuy
                     && b.ThoiDiemXayRa.HasValue
                     && b.ThoiDiemKhoiPhuc.HasValue
                     && b.ThoiDiemXayRa.Value >= start
                     && b.ThoiDiemXayRa.Value <= end)
            .ToListAsync();

    public Task<List<string>> GetEquipmentStatusesAsync()
        => db.THIET_BI.AsNoTracking().Select(t => t.TrangThaiVanHanh).ToListAsync();

    public Task<List<string>> GetRequestStatusesInRangeAsync(DateTime start, DateTime end)
        => db.YEU_CAU_BAO_TRI.AsNoTracking()
            .Where(y => y.ThoiDiemGui >= start && y.ThoiDiemGui <= end)
            .Select(y => y.TrangThaiYeuCau)
            .ToListAsync();

    public Task<List<LENH_BAO_TRI>> GetWorkOrdersInRangeAsync(DateTime start, DateTime end)
        => db.LENH_BAO_TRI.AsNoTracking()
            .Where(l => l.ThoiGianDuKienBatDau >= start && l.ThoiGianDuKienBatDau <= end)
            .ToListAsync();

    public async Task<List<(string Id, string LenhBaoTriId, decimal ActualHours, string? UnitId, string? UnitName, string? EmpName)>> GetCompletedAssignmentsInRangeAsync(DateTime start, DateTime end)
    {
        var list = await db.PHAN_CONG_KTV.AsNoTracking()
            .Include(p => p.KyThuatVien).ThenInclude(n => n.DonVi)
            .Include(p => p.LenhBaoTri)
            .Where(p => (p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.HoanThanh
                         || (p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen && p.SoGioCongThucTe > 0))
                     && p.LenhBaoTri.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DaDong
                     && p.LenhBaoTri.ThoiGianDuKienBatDau >= start
                     && p.LenhBaoTri.ThoiGianDuKienBatDau <= end)
            .Select(p => new
            {
                p.KyThuatVienId,
                p.LenhBaoTriId,
                p.SoGioCongThucTe,
                UnitId = p.KyThuatVien.DonViId,
                UnitName = p.KyThuatVien.DonVi.TenDonVi,
                EmpName = p.KyThuatVien.HoTen
            })
            .ToListAsync();

        return list.Select(x => (x.KyThuatVienId, x.LenhBaoTriId, x.SoGioCongThucTe, (string?)x.UnitId, (string?)x.UnitName, (string?)x.EmpName)).ToList();
    }

    public async Task<decimal> GetConfirmedPartUsageTotalInRangeAsync(DateTime start, DateTime end)
    {
        return await db.CHI_TIET_PHIEU_XUAT.AsNoTracking()
            .Where(c => c.PhieuXuat.TrangThaiPhieu == CmmsConstants.TrangThaiPhieuXuat.DaXacNhanTruTon
                     && c.PhieuXuat.ThoiDiemXacNhan.HasValue
                     && c.PhieuXuat.ThoiDiemXacNhan.Value >= start
                     && c.PhieuXuat.ThoiDiemXacNhan.Value <= end)
            .SumAsync(c => c.SoLuongThucDung ?? 0m);
    }

    public Task<List<KE_HOACH_BAO_TRI>> GetAllPlansWithEquipmentAndOrdersAsync()
        => db.KE_HOACH_BAO_TRI.AsNoTracking()
            .Include(k => k.ThietBi)
            .Include(k => k.LenhBaoTris)
            .ToListAsync();

    public Task<List<BAO_CAO_SU_CO>> GetIncidentReportsInRangeWithFaultAndWoAsync(DateTime start, DateTime end)
        => db.BAO_CAO_SU_CO.AsNoTracking()
            .Include(b => b.MaLoiChinhThuc)
            .Include(b => b.LenhBaoTri)
            .Where(b => b.LenhBaoTri.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaHuy
                     && (b.ThoiDiemXayRa ?? b.LenhBaoTri.ThoiGianDuKienBatDau) >= start
                     && (b.ThoiDiemXayRa ?? b.LenhBaoTri.ThoiGianDuKienBatDau) <= end)
            .ToListAsync();

    public Task<int> CountUnclassifiedIncidentReportsAsync()
        => db.BAO_CAO_SU_CO.AsNoTracking()
            .CountAsync(b => b.MaLoiChinhThucId == CmmsConstants.MaLoiHeThong.ChuaPhanLoai
                          && b.LenhBaoTri.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaHuy);
}

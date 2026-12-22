using CMMS.Backend.Entities;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.Enums;
using Microsoft.EntityFrameworkCore;

namespace CMMS.Backend.Repositories.Implementations;

public sealed class EfThietBiRepository(CmmsDbContext db) : IThietBiRepository
{
    public Task<List<THIET_BI>> QueryEquipmentsAsync(string? viTriId, string? boPhanId, string? nhomId, string? trangThai)
    {
        var q = db.THIET_BI.AsNoTracking()
            .Include(t => t.ThietBiCha)
            .Include(t => t.NhomThietBi)
            .Include(t => t.ViTriLapDat)
            .Include(t => t.BoPhanQuanLy)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(viTriId))
            q = q.Where(t => t.ViTriLapDatId == viTriId || t.ViTriLapDat.DonViChaId == viTriId);
        if (!string.IsNullOrWhiteSpace(boPhanId))
            q = q.Where(t => t.BoPhanQuanLyId == boPhanId);
        if (!string.IsNullOrWhiteSpace(nhomId))
            q = q.Where(t => t.NhomThietBiId == nhomId);
        if (!string.IsNullOrWhiteSpace(trangThai))
            q = q.Where(t => t.TrangThaiVanHanh == trangThai);

        return q.OrderBy(t => t.ThietBiChaId != null)
            .ThenBy(t => t.ThietBiId)
            .ToListAsync();
    }

    public Task<THIET_BI?> GetDetailedAsync(string thietBiId)
        => db.THIET_BI.AsNoTracking()
            .Include(t => t.ThietBiCha)
            .Include(t => t.NhomThietBi)
            .Include(t => t.ViTriLapDat)
            .Include(t => t.BoPhanQuanLy)
            .Include(t => t.CumCon).ThenInclude(c => c.NhomThietBi)
            .Include(t => t.CumCon).ThenInclude(c => c.ViTriLapDat)
            .Include(t => t.CumCon).ThenInclude(c => c.BoPhanQuanLy)
            .FirstOrDefaultAsync(t => t.ThietBiId == thietBiId);

    public Task<THIET_BI?> GetWithRelationsReadOnlyAsync(string thietBiId)
        => db.THIET_BI.AsNoTracking()
            .Include(t => t.ThietBiCha)
            .Include(t => t.NhomThietBi)
            .Include(t => t.ViTriLapDat)
            .Include(t => t.BoPhanQuanLy)
            .FirstOrDefaultAsync(t => t.ThietBiId == thietBiId);

    public Task<THIET_BI?> GetReadOnlyAsync(string thietBiId)
        => db.THIET_BI.AsNoTracking().FirstOrDefaultAsync(t => t.ThietBiId == thietBiId);

    public async Task<THIET_BI?> FindAsync(string thietBiId)
        => await db.THIET_BI.FindAsync(thietBiId);

    public Task<bool> ExistsAsync(string thietBiId)
        => db.THIET_BI.AnyAsync(t => t.ThietBiId == thietBiId);

    public Task<bool> SerialExistsOtherAsync(string serial, string excludeThietBiId)
        => db.THIET_BI.AnyAsync(t => t.Serial == serial && t.ThietBiId != excludeThietBiId);

    public Task<bool> HasChildEquipmentsAsync(string thietBiId)
        => db.THIET_BI.AnyAsync(t => t.ThietBiChaId == thietBiId);

    public async Task<bool> HasMaintenanceHistoryAsync(string thietBiId)
        => await db.YEU_CAU_BAO_TRI.AnyAsync(y => y.ThietBiId == thietBiId)
            || await db.LENH_BAO_TRI.AnyAsync(l => l.ThietBiId == thietBiId)
            || await db.KE_HOACH_BAO_TRI.AnyAsync(k => k.ThietBiId == thietBiId);

    public Task<bool> HasOpenWorkOrdersAsync(string thietBiId)
        => db.LENH_BAO_TRI.AnyAsync(l =>
            l.ThietBiId == thietBiId
            && l.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaDong
            && l.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaHuy);

    public async Task<bool> HasActivePlanOrOpenWorkOrderAsync(string thietBiId)
        => await db.KE_HOACH_BAO_TRI.AnyAsync(k =>
                k.ThietBiId == thietBiId
                && (k.TrangThaiKeHoach == CmmsConstants.TrangThaiKeHoach.DangApDung
                    || k.TrangThaiKeHoach == CmmsConstants.TrangThaiKeHoach.TamDung))
            || await HasOpenWorkOrdersAsync(thietBiId);

    public Task<bool> HasRunningOrPausedWorkOrdersAsync(string thietBiId)
        => db.LENH_BAO_TRI.AnyAsync(l =>
            l.ThietBiId == thietBiId
            && (l.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DangThucHien
                || l.TrangThaiLenh == CmmsConstants.TrangThaiLenh.TamDung));

    public Task<bool> HasRunningWorkOrdersAsync(string thietBiId)
        => db.LENH_BAO_TRI.AnyAsync(l =>
            l.ThietBiId == thietBiId
            && l.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DangThucHien);

    public Task<List<KE_HOACH_BAO_TRI>> GetActivePlansForDeviceAsync(string thietBiId)
        => db.KE_HOACH_BAO_TRI
            .Where(k => k.ThietBiId == thietBiId
                     && (k.TrangThaiKeHoach == CmmsConstants.TrangThaiKeHoach.DangApDung
                         || k.TrangThaiKeHoach == CmmsConstants.TrangThaiKeHoach.TamDung))
            .ToListAsync();

    public Task<List<DinhMucLinhKienDto>> GetBomDtosAsync(string thietBiId)
        => db.DINH_MUC_LINH_KIEN.AsNoTracking()
            .Include(d => d.PhuTung)
            .Where(d => d.ThietBiId == thietBiId)
            .Select(d => new DinhMucLinhKienDto
            {
                DinhMucId = d.DinhMucId,
                ThietBiId = d.ThietBiId,
                PhuTungId = d.PhuTungId,
                TenPhuTung = d.PhuTung.TenPhuTung,
                DonViTinh = d.PhuTung.DonViTinh,
                SoLuongDinhMuc = d.SoLuongDinhMuc,
                ThayTheDinhKy = d.ThayTheDinhKy,
                ViTriLapDat = d.ViTriLapDat,
                TonKhoKhaDung = d.PhuTung.SoLuongTonHienCo - d.PhuTung.SoLuongDangDuTru
            })
            .ToListAsync();

    public Task<List<LichSuBaoTriThietBiDto>> GetClosedWorkOrderHistoryAsync(string thietBiId)
        => db.LENH_BAO_TRI.AsNoTracking()
            .Include(l => l.BaoCaoSuCo)
            .Where(l => l.ThietBiId == thietBiId && l.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DaDong)
            .OrderByDescending(l => l.ThoiDiemThucTeKetThuc ?? l.ThoiGianDuKienKetThuc)
            .Select(l => new LichSuBaoTriThietBiDto
            {
                LenhBaoTriId = l.LenhBaoTriId,
                LoaiLenh = l.LoaiLenh,
                NoiDungCongViec = l.NoiDungCongViec,
                ThoiDiemThucTeBatDau = l.ThoiDiemThucTeBatDau,
                ThoiDiemThucTeKetThuc = l.ThoiDiemThucTeKetThuc,
                TrangThaiLenh = l.TrangThaiLenh,
                TinhTrangSauBaoTri = l.TinhTrangSauBaoTri,
                NhanXetNghiemThu = l.NhanXetNghiemThu,
                MaLoiChinhThucId = l.BaoCaoSuCo != null ? l.BaoCaoSuCo.MaLoiChinhThucId : null,
                BienPhapKhacPhuc = l.BaoCaoSuCo != null ? l.BaoCaoSuCo.BienPhapKhacPhuc : null
            })
            .ToListAsync();

    public async Task<Dictionary<string, List<string>>> GetUsedPartsLabelsByWorkOrdersAsync(List<string> workOrderIds)
    {
        if (workOrderIds.Count == 0)
            return [];

        var usedParts = await db.CHI_TIET_PHIEU_XUAT.AsNoTracking()
            .Include(c => c.PhuTung)
            .Where(c => workOrderIds.Contains(c.PhieuXuat.LenhBaoTriId)
                     && c.PhieuXuat.TrangThaiPhieu == CmmsConstants.TrangThaiPhieuXuat.DaXacNhanTruTon
                     && (c.SoLuongThucDung ?? 0) > 0)
            .Select(c => new
            {
                c.PhieuXuat.LenhBaoTriId,
                Label = $"{c.PhuTung.TenPhuTung} ({c.SoLuongThucDung:0.##} {c.PhuTung.DonViTinh})"
            })
            .ToListAsync();

        return usedParts
            .GroupBy(x => x.LenhBaoTriId)
            .ToDictionary(g => g.Key, g => g.Select(x => x.Label).ToList());
    }

    public Task<List<ThongSoThietBiDto>> GetSpecsReadOnlyAsync(string thietBiId)
        => db.THONG_SO_THIET_BI.AsNoTracking()
            .Where(s => s.ThietBiId == thietBiId)
            .OrderBy(s => s.ThongSoId)
            .Select(s => new ThongSoThietBiDto
            {
                ThongSoId = s.ThongSoId,
                ThietBiId = s.ThietBiId,
                TenThongSo = s.TenThongSo,
                GiaTri = s.GiaTri,
                DonViDo = s.DonViDo,
                MoTa = s.MoTa
            })
            .ToListAsync();

    public async Task<THONG_SO_THIET_BI?> FindSpecAsync(long thongSoId)
        => await db.THONG_SO_THIET_BI.FindAsync(thongSoId);

    public async Task AddSpecAsync(THONG_SO_THIET_BI entity)
        => await db.THONG_SO_THIET_BI.AddAsync(entity);

    public void RemoveSpec(THONG_SO_THIET_BI entity)
        => db.THONG_SO_THIET_BI.Remove(entity);

    public Task<NHOM_THIET_BI?> GetEquipmentGroupReadOnlyAsync(string nhomThietBiId)
        => db.NHOM_THIET_BI.AsNoTracking().FirstOrDefaultAsync(n => n.NhomThietBiId == nhomThietBiId);

    public Task<bool> UnitExistsAsync(string donViId)
        => db.PHAN_XUONG_BO_PHAN.AnyAsync(d => d.DonViId == donViId);

    public async Task AddAsync(THIET_BI entity)
        => await db.THIET_BI.AddAsync(entity);

    public void Remove(THIET_BI entity)
        => db.THIET_BI.Remove(entity);
}

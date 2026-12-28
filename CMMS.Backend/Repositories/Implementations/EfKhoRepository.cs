using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.Enums;
using Microsoft.EntityFrameworkCore;

namespace CMMS.Backend.Repositories.Implementations;

public sealed class EfKhoRepository(CmmsDbContext db) : IKhoRepository
{
    public Task<List<PHU_TUNG>> QueryPartsAsync(bool chiDuoiToiThieu)
        => QueryPartsFilteredAsync(null, null, chiDuoiToiThieu);

    public Task<List<PHU_TUNG>> QueryPartsFilteredAsync(string? keyword, string? loai, bool chiDuoiToiThieu)
    {
        var q = db.PHU_TUNG.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(keyword))
        {
            var kw = keyword.Trim();
            q = q.Where(p => p.PhuTungId.Contains(kw) || p.TenPhuTung.Contains(kw) || p.QuyCach.Contains(kw));
        }
        if (!string.IsNullOrWhiteSpace(loai))
            q = q.Where(p => p.LoaiPhuTung == loai);
        if (chiDuoiToiThieu)
            q = q.Where(p => p.SoLuongTonHienCo <= p.MucTonToiThieu);

        return q.OrderBy(p => p.PhuTungId).ToListAsync();
    }

    public async Task<PHU_TUNG?> FindPartAsync(string phuTungId)
        => await db.PHU_TUNG.FindAsync(phuTungId);

    public async Task<Dictionary<string, PHU_TUNG>> FindPartsByIdsAsync(IEnumerable<string> phuTungIds)
    {
        var ids = phuTungIds
            .Where(id => !string.IsNullOrWhiteSpace(id))
            .Select(id => id.Trim())
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        if (ids.Count == 0)
            return new Dictionary<string, PHU_TUNG>(StringComparer.OrdinalIgnoreCase);

        var parts = await db.PHU_TUNG
            .Where(p => ids.Contains(p.PhuTungId))
            .ToListAsync();
        return parts.ToDictionary(p => p.PhuTungId, StringComparer.OrdinalIgnoreCase);
    }

    public Task<bool> PartExistsAsync(string phuTungId)
        => db.PHU_TUNG.AnyAsync(p => p.PhuTungId == phuTungId);

    public async Task<bool> IsPartInUseAsync(string phuTungId)
        => await db.DINH_MUC_LINH_KIEN.AnyAsync(d => d.PhuTungId == phuTungId)
            || await db.CHI_TIET_CAP_NHAT_TON_KHO.AnyAsync(c => c.PhuTungId == phuTungId)
            || await db.CHI_TIET_PHIEU_XUAT.AnyAsync(c => c.PhuTungId == phuTungId);

    public async Task AddPartAsync(PHU_TUNG entity)
        => await db.PHU_TUNG.AddAsync(entity);

    public void RemovePart(PHU_TUNG entity)
        => db.PHU_TUNG.Remove(entity);

    public Task<List<DinhMucLinhKienDto>> GetBomDtosByEquipmentAsync(string thietBiId, bool chiThayTheDinhKy)
    {
        var q = db.DINH_MUC_LINH_KIEN.AsNoTracking()
            .Include(d => d.PhuTung)
            .Where(d => d.ThietBiId == thietBiId);

        if (chiThayTheDinhKy)
            q = q.Where(d => d.ThayTheDinhKy);

        return q.OrderByDescending(d => d.ThayTheDinhKy)
            .ThenBy(d => d.PhuTungId)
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
    }

    public Task<bool> EquipmentExistsAsync(string thietBiId)
        => db.THIET_BI.AnyAsync(t => t.ThietBiId == thietBiId);

    public Task<DINH_MUC_LINH_KIEN?> FindBomByKeyAsync(string thietBiId, string phuTungId)
        => db.DINH_MUC_LINH_KIEN.FirstOrDefaultAsync(d => d.ThietBiId == thietBiId && d.PhuTungId == phuTungId);

    public async Task<DINH_MUC_LINH_KIEN?> FindBomAsync(long dinhMucId)
        => await db.DINH_MUC_LINH_KIEN.FindAsync(dinhMucId);

    public async Task AddBomAsync(DINH_MUC_LINH_KIEN entity)
        => await db.DINH_MUC_LINH_KIEN.AddAsync(entity);

    public void RemoveBom(DINH_MUC_LINH_KIEN entity)
        => db.DINH_MUC_LINH_KIEN.Remove(entity);

    public Task<List<PHIEU_CAP_NHAT_TON_KHO>> QueryStockAdjustmentsAsync(string? trangThai)
    {
        var q = db.PHIEU_CAP_NHAT_TON_KHO.AsNoTracking()
            .Include(p => p.NguoiLap)
            .Include(p => p.NguoiXacNhan)
            .Include(p => p.ChiTiets).ThenInclude(c => c.PhuTung)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(trangThai))
            q = q.Where(p => p.TrangThaiPhieu == trangThai);

        return q.OrderByDescending(p => p.ThoiDiemLap).ToListAsync();
    }

    public Task<bool> HasDuplicateExternalStockRefAsync(string maPhieuKhoNgoai)
        => db.PHIEU_CAP_NHAT_TON_KHO.AnyAsync(p =>
            p.LoaiCapNhat == CmmsConstants.LoaiCapNhatKho.BoSungTuKhoNgoai
            && p.MaPhieuKhoNgoai == maPhieuKhoNgoai
            && (p.TrangThaiPhieu == CmmsConstants.TrangThaiCapNhatKho.ChoXacNhan
                || p.TrangThaiPhieu == CmmsConstants.TrangThaiCapNhatKho.DaXacNhan));

    public Task<string> NextStockAdjustmentCodeAsync(DateTime now)
        => CodeGeneratorHelper.NextMonthlyCodeAsync(
            db.PHIEU_CAP_NHAT_TON_KHO.Select(p => p.PhieuCapNhatId), "CNK", now);

    public Task<PHIEU_CAP_NHAT_TON_KHO?> GetStockAdjustmentWithDetailsAsync(string phieuId)
        => db.PHIEU_CAP_NHAT_TON_KHO
            .Include(p => p.ChiTiets)
            .FirstOrDefaultAsync(p => p.PhieuCapNhatId == phieuId);

    public Task<PHIEU_CAP_NHAT_TON_KHO?> GetStockAdjustmentReadOnlyAsync(string phieuId)
        => db.PHIEU_CAP_NHAT_TON_KHO.AsNoTracking()
            .Include(p => p.NguoiLap)
            .Include(p => p.NguoiXacNhan)
            .Include(p => p.ChiTiets).ThenInclude(c => c.PhuTung)
            .FirstOrDefaultAsync(p => p.PhieuCapNhatId == phieuId);

    public async Task AddStockAdjustmentAsync(PHIEU_CAP_NHAT_TON_KHO slip)
        => await db.PHIEU_CAP_NHAT_TON_KHO.AddAsync(slip);

    public Task<List<PHIEU_DU_TRU_XUAT_DUNG>> QueryIssueSlipsAsync(string? lenhBaoTriId, string? trangThai, string? ktvId)
    {
        var q = db.PHIEU_DU_TRU_XUAT_DUNG.AsNoTracking()
            .Include(p => p.LenhBaoTri).ThenInclude(l => l.ThietBi)
            .Include(p => p.LenhBaoTri).ThenInclude(l => l.PhanCongKtvs)
            .Include(p => p.NguoiLapDuTru)
            .Include(p => p.NguoiKhaiBao)
            .Include(p => p.NguoiDuyetVuot)
            .Include(p => p.NguoiXacNhanXuat)
            .Include(p => p.ChiTiets).ThenInclude(c => c.PhuTung)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(lenhBaoTriId))
            q = q.Where(p => p.LenhBaoTriId == lenhBaoTriId);
        if (!string.IsNullOrWhiteSpace(trangThai))
            q = q.Where(p => p.TrangThaiPhieu == trangThai);
        if (!string.IsNullOrWhiteSpace(ktvId))
        {
            q = q.Where(p => p.LenhBaoTri.PhanCongKtvs.Any(pc =>
                pc.KyThuatVienId == ktvId && pc.TrangThaiPhanCong != CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen));
        }

        return q.OrderByDescending(p => p.ThoiDiemLap).ToListAsync();
    }

    public Task<LENH_BAO_TRI?> GetWorkOrderWithAssignmentsAsync(string lenhBaoTriId)
        => db.LENH_BAO_TRI
            .Include(l => l.PhanCongKtvs)
            .FirstOrDefaultAsync(l => l.LenhBaoTriId == lenhBaoTriId);

    public Task<string> NextIssueSlipCodeAsync(DateTime now)
        => CodeGeneratorHelper.NextMonthlyCodeAsync(
            db.PHIEU_DU_TRU_XUAT_DUNG.Select(p => p.PhieuXuatId), "PX", now);

    public Task<PHIEU_DU_TRU_XUAT_DUNG?> GetIssueSlipWithDetailsAsync(string phieuXuatId)
        => db.PHIEU_DU_TRU_XUAT_DUNG
            .Include(p => p.ChiTiets)
            .Include(p => p.LenhBaoTri).ThenInclude(l => l.PhanCongKtvs)
            .FirstOrDefaultAsync(p => p.PhieuXuatId == phieuXuatId);

    public Task<PHIEU_DU_TRU_XUAT_DUNG?> GetIssueSlipReadOnlyAsync(string phieuXuatId)
        => db.PHIEU_DU_TRU_XUAT_DUNG.AsNoTracking()
            .Include(p => p.LenhBaoTri).ThenInclude(l => l.ThietBi)
            .Include(p => p.NguoiLapDuTru)
            .Include(p => p.NguoiKhaiBao)
            .Include(p => p.NguoiDuyetVuot)
            .Include(p => p.NguoiXacNhanXuat)
            .Include(p => p.ChiTiets).ThenInclude(c => c.PhuTung)
            .FirstOrDefaultAsync(p => p.PhieuXuatId == phieuXuatId);

    public async Task AddIssueSlipAsync(PHIEU_DU_TRU_XUAT_DUNG slip)
        => await db.PHIEU_DU_TRU_XUAT_DUNG.AddAsync(slip);
}

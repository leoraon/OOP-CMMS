using CMMS.Backend.Entities;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.Enums;
using Microsoft.EntityFrameworkCore;

namespace CMMS.Backend.Repositories.Implementations;

public sealed class EfKeHoachRepository(CmmsDbContext db) : IKeHoachRepository
{
    public Task<List<KE_HOACH_BAO_TRI>> QueryPlansAsync(string? thietBiId, string? mauChecklistId, string? trangThai)
    {
        var q = db.KE_HOACH_BAO_TRI.AsNoTracking()
            .Include(k => k.ThietBi)
            .Include(k => k.MauChecklist)
            .Include(k => k.LenhBaoTris)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(thietBiId)) q = q.Where(k => k.ThietBiId == thietBiId);
        if (!string.IsNullOrWhiteSpace(mauChecklistId)) q = q.Where(k => k.MauChecklistId == mauChecklistId);
        if (!string.IsNullOrWhiteSpace(trangThai)) q = q.Where(k => k.TrangThaiKeHoach == trangThai);

        return q.OrderBy(k => k.NgayDenHanTiepTheo).ThenBy(k => k.KeHoachId).ToListAsync();
    }

    public Task<KE_HOACH_BAO_TRI?> GetPlanDetailedAsync(string keHoachId)
        => db.KE_HOACH_BAO_TRI.AsNoTracking()
            .Include(k => k.ThietBi)
            .Include(k => k.MauChecklist)
            .Include(k => k.LenhBaoTris)
            .FirstOrDefaultAsync(k => k.KeHoachId == keHoachId);

    public Task<KE_HOACH_BAO_TRI?> GetPlanWithRelationsForStatusAsync(string keHoachId)
        => db.KE_HOACH_BAO_TRI
            .Include(k => k.ThietBi)
            .Include(k => k.MauChecklist)
            .FirstOrDefaultAsync(k => k.KeHoachId == keHoachId);

    public Task<KE_HOACH_BAO_TRI?> FindPlanAsync(string keHoachId)
        => db.KE_HOACH_BAO_TRI.FindAsync(keHoachId).AsTask();

    public Task<bool> PlanExistsAsync(string keHoachId)
        => db.KE_HOACH_BAO_TRI.AnyAsync(k => k.KeHoachId == keHoachId);

    public Task<bool> DuplicateActivePlanExistsAsync(string excludeKeHoachId, string thietBiId, string mauChecklistId)
        => db.KE_HOACH_BAO_TRI.AnyAsync(k =>
            k.KeHoachId != excludeKeHoachId
            && k.ThietBiId == thietBiId
            && k.MauChecklistId == mauChecklistId
            && k.TrangThaiKeHoach == CmmsConstants.TrangThaiKeHoach.DangApDung);

    public async Task<(bool Exists, string TrangThaiVanHanh, string NhomThietBiId, int ChuKyKhuyenNghiNgay)> GetEquipmentPlanInfoAsync(string thietBiId)
    {
        var tb = await db.THIET_BI.FindAsync(thietBiId);
        return tb is null
            ? (false, string.Empty, string.Empty, 30)
            : (true, tb.TrangThaiVanHanh, tb.NhomThietBiId, tb.ChuKyBaoTriKhuyenNghiNgay);
    }

    public Task<MAU_CHECKLIST?> FindChecklistTemplateAsync(string mauChecklistId)
        => db.MAU_CHECKLIST.FindAsync(mauChecklistId).AsTask();

    public Task<bool> HasAnyWorkOrderForPlanAsync(string keHoachId)
        => db.LENH_BAO_TRI.AnyAsync(l => l.KeHoachId == keHoachId);

    public Task<List<LichSuBaoTriThietBiDto>> GetClosedPlanWorkOrdersAsync(string keHoachId)
        => db.LENH_BAO_TRI.AsNoTracking()
            .Where(l => l.KeHoachId == keHoachId && l.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DaDong)
            .OrderByDescending(l => l.ThoiDiemThucTeKetThuc)
            .Select(l => new LichSuBaoTriThietBiDto
            {
                LenhBaoTriId = l.LenhBaoTriId,
                LoaiLenh = l.LoaiLenh,
                NoiDungCongViec = l.NoiDungCongViec,
                ThoiDiemThucTeBatDau = l.ThoiDiemThucTeBatDau,
                ThoiDiemThucTeKetThuc = l.ThoiDiemThucTeKetThuc,
                TrangThaiLenh = l.TrangThaiLenh,
                TinhTrangSauBaoTri = l.TinhTrangSauBaoTri,
                NhanXetNghiemThu = l.NhanXetNghiemThu
            })
            .ToListAsync();

    public async Task<Dictionary<string, List<string>>> GetUsedPartLabelsByWorkOrdersAsync(List<string> workOrderIds)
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

    public Task<List<KE_HOACH_BAO_TRI>> GetActivePlansForProjectionAsync(string? thietBiId, string? nhomThietBiId)
    {
        var q = db.KE_HOACH_BAO_TRI.AsNoTracking()
            .Include(k => k.ThietBi).ThenInclude(t => t.NhomThietBi)
            .Include(k => k.LenhBaoTris)
            .Where(k => k.TrangThaiKeHoach == CmmsConstants.TrangThaiKeHoach.DangApDung
                     && k.ThietBi.TrangThaiVanHanh != CmmsConstants.TrangThaiThietBi.NgungSuDung);

        if (!string.IsNullOrWhiteSpace(thietBiId)) q = q.Where(k => k.ThietBiId == thietBiId);
        if (!string.IsNullOrWhiteSpace(nhomThietBiId)) q = q.Where(k => k.ThietBi.NhomThietBiId == nhomThietBiId);

        return q.ToListAsync();
    }

    public Task<List<KE_HOACH_BAO_TRI>> GetActivePlansForSyncAsync()
        => db.KE_HOACH_BAO_TRI
            .Include(k => k.ThietBi)
            .Include(k => k.LenhBaoTris)
            .Where(k => k.TrangThaiKeHoach == CmmsConstants.TrangThaiKeHoach.DangApDung)
            .ToListAsync();

    public async Task<Dictionary<string, List<string?>>> LoadQualifiedShiftsByGroupAsync()
    {
        var rows = await db.CHUYEN_MON_KTV.AsNoTracking()
            .Include(c => c.NhanVien)
            .Where(c => c.NhanVien.TrangThai == CmmsConstants.TrangThaiNhanVien.DangLamViec
                     && c.NhanVien.TrangThaiSanSang != CmmsConstants.TrangThaiSanSang.NghiPhep)
            .Select(c => new { c.NhomThietBiId, c.NhanVien.CaLamViec })
            .ToListAsync();

        return rows
            .GroupBy(x => x.NhomThietBiId)
            .ToDictionary(g => g.Key, g => g.Select(x => x.CaLamViec).ToList());
    }

    public Task<bool> PriorityExistsAsync(int mucUuTienId)
        => db.CAU_HINH_MUC_UU_TIEN.AnyAsync(u => u.MucUuTienId == mucUuTienId);

    public Task<List<string>> GetExistingWorkOrderCodesWithPrefixAsync(string prefix)
        => db.LENH_BAO_TRI.Where(l => l.LenhBaoTriId.StartsWith(prefix)).Select(l => l.LenhBaoTriId).ToListAsync();

    public async Task AddPlanAsync(KE_HOACH_BAO_TRI plan) => await db.KE_HOACH_BAO_TRI.AddAsync(plan);

    public async Task AddWorkOrdersAsync(IEnumerable<LENH_BAO_TRI> orders)
        => await db.LENH_BAO_TRI.AddRangeAsync(orders);

    public void RemovePlan(KE_HOACH_BAO_TRI plan) => db.KE_HOACH_BAO_TRI.Remove(plan);
}

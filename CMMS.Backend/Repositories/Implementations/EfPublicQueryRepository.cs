using CMMS.Backend.Entities;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.Enums;
using Microsoft.EntityFrameworkCore;

namespace CMMS.Backend.Repositories.Implementations;

public sealed class EfPublicQueryRepository(CmmsDbContext db) : IPublicQueryRepository
{
    public Task<List<string>> GetAllEquipmentStatusesAsync(CancellationToken ct = default)
        => db.THIET_BI.AsNoTracking()
            .Select(t => t.TrangThaiVanHanh)
            .ToListAsync(ct);

    public Task<int> CountPhanXuongAsync(CancellationToken ct = default)
        => db.PHAN_XUONG_BO_PHAN.AsNoTracking()
            .CountAsync(d => d.LoaiDonVi == CmmsConstants.LoaiDonVi.PhanXuong, ct);

    public Task<int> CountNhomThietBiAsync(CancellationToken ct = default)
        => db.NHOM_THIET_BI.AsNoTracking().CountAsync(ct);

    public Task<List<PublicDonViOptionDto>> GetDonViOptionsAsync(CancellationToken ct = default)
        => db.PHAN_XUONG_BO_PHAN.AsNoTracking()
            .OrderBy(d => d.DonViId)
            .Select(d => new PublicDonViOptionDto
            {
                DonViId = d.DonViId,
                TenDonVi = d.TenDonVi,
                DonViChaId = d.DonViChaId,
                LoaiDonVi = d.LoaiDonVi
            })
            .ToListAsync(ct);

    public Task<List<PublicNhomThietBiOptionDto>> GetNhomThietBiOptionsAsync(CancellationToken ct = default)
        => db.NHOM_THIET_BI.AsNoTracking()
            .OrderBy(n => n.LaCumChiTiet)
            .ThenBy(n => n.NhomThietBiId)
            .Select(n => new PublicNhomThietBiOptionDto
            {
                NhomThietBiId = n.NhomThietBiId,
                TenNhom = n.TenNhom,
                LaCumChiTiet = n.LaCumChiTiet
            })
            .ToListAsync(ct);

    public Task<List<THIET_BI>> SearchEquipmentAsync(
        string? viTriId,
        string? nhomId,
        string? trangThai,
        CancellationToken ct = default)
    {
        var q = db.THIET_BI.AsNoTracking()
            .Include(t => t.ThietBiCha)
            .Include(t => t.NhomThietBi)
            .Include(t => t.ViTriLapDat)
            .Include(t => t.BoPhanQuanLy)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(viTriId))
            q = q.Where(t => t.ViTriLapDatId == viTriId || t.ViTriLapDat.DonViChaId == viTriId);
        if (!string.IsNullOrWhiteSpace(nhomId))
            q = q.Where(t => t.NhomThietBiId == nhomId);
        if (!string.IsNullOrWhiteSpace(trangThai))
            q = q.Where(t => t.TrangThaiVanHanh == trangThai);

        return q
            .OrderBy(t => t.ThietBiChaId != null)
            .ThenBy(t => t.ThietBiId)
            .ToListAsync(ct);
    }

    public Task<THIET_BI?> GetEquipmentDetailAsync(string id, CancellationToken ct = default)
        => db.THIET_BI.AsNoTracking()
            .Include(t => t.ThietBiCha)
            .Include(t => t.NhomThietBi)
            .Include(t => t.ViTriLapDat)
            .Include(t => t.BoPhanQuanLy)
            .Include(t => t.CumCon).ThenInclude(c => c.NhomThietBi)
            .Include(t => t.CumCon).ThenInclude(c => c.ViTriLapDat)
            .Include(t => t.CumCon).ThenInclude(c => c.BoPhanQuanLy)
            .Include(t => t.ThongSos)
            .FirstOrDefaultAsync(t => t.ThietBiId == id, ct);
}

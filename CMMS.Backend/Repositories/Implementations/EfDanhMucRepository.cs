using CMMS.Backend.Entities;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Shared.DTOs;
using Microsoft.EntityFrameworkCore;

namespace CMMS.Backend.Repositories.Implementations;

public sealed class EfDanhMucRepository(CmmsDbContext db) : IDanhMucRepository
{
    public Task<List<DonViDto>> QueryUnitsAsync(string? loaiDonVi, string? keyword)
    {
        var q = db.PHAN_XUONG_BO_PHAN.AsNoTracking()
            .Include(d => d.DonViCha)
            .Include(d => d.NguoiPhuTrach)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(loaiDonVi))
            q = q.Where(d => d.LoaiDonVi == loaiDonVi);
        if (!string.IsNullOrWhiteSpace(keyword))
        {
            var kw = keyword.Trim();
            q = q.Where(d => d.DonViId.Contains(kw) || d.TenDonVi.Contains(kw));
        }

        return q.OrderBy(d => d.DonViId)
            .Select(d => new DonViDto
            {
                DonViId = d.DonViId,
                TenDonVi = d.TenDonVi,
                DonViChaId = d.DonViChaId,
                TenDonViCha = d.DonViCha != null ? d.DonViCha.TenDonVi : null,
                LoaiDonVi = d.LoaiDonVi,
                NguoiPhuTrachId = d.NguoiPhuTrachId,
                TenNguoiPhuTrach = d.NguoiPhuTrach != null ? d.NguoiPhuTrach.HoTen : null,
                MoTa = d.MoTa
            })
            .ToListAsync();
    }

    public async Task<PHAN_XUONG_BO_PHAN?> FindUnitAsync(string donViId)
        => await db.PHAN_XUONG_BO_PHAN.FindAsync(donViId);

    public Task<PHAN_XUONG_BO_PHAN?> GetUnitReadOnlyAsync(string donViId)
        => db.PHAN_XUONG_BO_PHAN.AsNoTracking().FirstOrDefaultAsync(d => d.DonViId == donViId);

    public Task<string?> GetParentUnitIdAsync(string donViId)
        => db.PHAN_XUONG_BO_PHAN
            .Where(d => d.DonViId == donViId)
            .Select(d => d.DonViChaId)
            .FirstOrDefaultAsync();

    public Task<bool> UnitExistsAsync(string donViId)
        => db.PHAN_XUONG_BO_PHAN.AnyAsync(d => d.DonViId == donViId);

    public Task<bool> HasChildUnitsAsync(string donViId)
        => db.PHAN_XUONG_BO_PHAN.AnyAsync(d => d.DonViChaId == donViId);

    public Task<bool> HasUnitEmployeesAsync(string donViId)
        => db.NHAN_VIEN.AnyAsync(n => n.DonViId == donViId);

    public Task<bool> HasUnitEquipmentsAsync(string donViId)
        => db.THIET_BI.AnyAsync(t => t.ViTriLapDatId == donViId || t.BoPhanQuanLyId == donViId);

    public Task<bool> EmployeeExistsAsync(string nhanVienId)
        => db.NHAN_VIEN.AnyAsync(n => n.NhanVienId == nhanVienId);

    public async Task AddUnitAsync(PHAN_XUONG_BO_PHAN entity)
        => await db.PHAN_XUONG_BO_PHAN.AddAsync(entity);

    public void RemoveUnit(PHAN_XUONG_BO_PHAN entity)
        => db.PHAN_XUONG_BO_PHAN.Remove(entity);

    public Task<List<NhomThietBiDto>> QueryEquipmentGroupsAsync(string? keyword)
    {
        var q = db.NHOM_THIET_BI.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(keyword))
        {
            var kw = keyword.Trim();
            q = q.Where(n => n.NhomThietBiId.Contains(kw) || n.TenNhom.Contains(kw));
        }

        return q.OrderBy(n => n.LaCumChiTiet).ThenBy(n => n.NhomThietBiId)
            .Select(n => new NhomThietBiDto
            {
                NhomThietBiId = n.NhomThietBiId,
                TenNhom = n.TenNhom,
                LaCumChiTiet = n.LaCumChiTiet,
                MoTa = n.MoTa
            })
            .ToListAsync();
    }

    public async Task<NHOM_THIET_BI?> FindEquipmentGroupAsync(string id)
        => await db.NHOM_THIET_BI.FindAsync(id);

    public Task<bool> EquipmentGroupExistsAsync(string id)
        => db.NHOM_THIET_BI.AnyAsync(n => n.NhomThietBiId == id);

    public Task<bool> HasGroupEquipmentsAsync(string id)
        => db.THIET_BI.AnyAsync(t => t.NhomThietBiId == id);

    public async Task<bool> IsEquipmentGroupInUseAsync(string id)
        => await db.THIET_BI.AnyAsync(t => t.NhomThietBiId == id)
            || await db.MAU_CHECKLIST.AnyAsync(m => m.NhomThietBiId == id)
            || await db.CHUYEN_MON_KTV.AnyAsync(c => c.NhomThietBiId == id);

    public async Task AddEquipmentGroupAsync(NHOM_THIET_BI entity)
        => await db.NHOM_THIET_BI.AddAsync(entity);

    public void RemoveEquipmentGroup(NHOM_THIET_BI entity)
        => db.NHOM_THIET_BI.Remove(entity);

    public Task<List<MaLoiDto>> QueryFaultCodesAsync(string? keyword)
    {
        var q = db.DANH_MUC_MA_LOI.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(keyword))
        {
            var kw = keyword.Trim();
            q = q.Where(m => m.MaLoiId.Contains(kw) || m.TenLoaiSuCo.Contains(kw));
        }

        return q.OrderBy(m => m.MaLoiId)
            .Select(m => new MaLoiDto
            {
                MaLoiId = m.MaLoiId,
                TenLoaiSuCo = m.TenLoaiSuCo,
                MoTaDauHieu = m.MoTaDauHieu
            })
            .ToListAsync();
    }

    public async Task<DANH_MUC_MA_LOI?> FindFaultCodeAsync(string id)
        => await db.DANH_MUC_MA_LOI.FindAsync(id);

    public Task<bool> FaultCodeExistsAsync(string id)
        => db.DANH_MUC_MA_LOI.AnyAsync(m => m.MaLoiId == id);

    public async Task<bool> IsFaultCodeInUseAsync(string id)
        => await db.YEU_CAU_BAO_TRI.AnyAsync(y => y.MaLoiId == id)
            || await db.BAO_CAO_SU_CO.AnyAsync(b => b.MaLoiChinhThucId == id);

    public async Task AddFaultCodeAsync(DANH_MUC_MA_LOI entity)
        => await db.DANH_MUC_MA_LOI.AddAsync(entity);

    public void RemoveFaultCode(DANH_MUC_MA_LOI entity)
        => db.DANH_MUC_MA_LOI.Remove(entity);
}

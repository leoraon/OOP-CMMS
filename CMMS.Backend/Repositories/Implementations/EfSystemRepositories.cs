using CMMS.Backend.Entities;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.Enums;
using Microsoft.EntityFrameworkCore;

namespace CMMS.Backend.Repositories.Implementations;

public sealed class EfAuthRepository(CmmsDbContext db) : IAuthRepository
{
    public Task<TAI_KHOAN?> GetAccountWithDetailsByUsernameAsync(string username)
        => db.TAI_KHOAN
            .Include(t => t.NhanVien).ThenInclude(n => n.DonVi)
            .Include(t => t.VaiTro).ThenInclude(v => v.VAI_TRO_QUYEN)
            .FirstOrDefaultAsync(t => t.TenDangNhap == username);

    public Task<TAI_KHOAN?> GetAccountWithDetailsByIdAsync(int taiKhoanId)
        => db.TAI_KHOAN.AsNoTracking()
            .Include(t => t.NhanVien).ThenInclude(n => n.DonVi)
            .Include(t => t.VaiTro).ThenInclude(v => v.VAI_TRO_QUYEN)
            .FirstOrDefaultAsync(t => t.TaiKhoanId == taiKhoanId);

    public Task<TAI_KHOAN?> FindAccountAsync(int taiKhoanId)
        => db.TAI_KHOAN.FindAsync(taiKhoanId).AsTask();

    public Task<NHAN_VIEN?> FindEmployeeAsync(string nhanVienId)
        => db.NHAN_VIEN.FindAsync(nhanVienId).AsTask();

    public Task<bool> EmailUsedByOtherAsync(string email, string excludeNhanVienId)
        => db.NHAN_VIEN.AnyAsync(n => n.Email == email && n.NhanVienId != excludeNhanVienId);
}

public sealed class EfNhanSuRepository(CmmsDbContext db) : INhanSuRepository
{
    public Task<List<NHAN_VIEN>> QueryEmployeesAsync(string? donViId, string? trangThai)
    {
        var q = db.NHAN_VIEN.AsNoTracking()
            .Include(n => n.DonVi)
            .Include(n => n.TaiKhoan).ThenInclude(t => t!.VaiTro)
            .Include(n => n.ChuyenMonKtvs)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(donViId)) q = q.Where(n => n.DonViId == donViId);
        if (!string.IsNullOrWhiteSpace(trangThai)) q = q.Where(n => n.TrangThai == trangThai);

        return q.OrderBy(n => n.NhanVienId).ToListAsync();
    }

    public Task<List<NHAN_VIEN>> GetActiveTechniciansAsync()
        => db.NHAN_VIEN.AsNoTracking()
            .Include(n => n.DonVi)
            .Include(n => n.TaiKhoan).ThenInclude(t => t!.VaiTro)
            .Include(n => n.ChuyenMonKtvs)
            .Where(n => n.TrangThai == CmmsConstants.TrangThaiNhanVien.DangLamViec)
            .OrderBy(n => n.NhanVienId)
            .ToListAsync();

    public Task<NHAN_VIEN?> GetEmployeeWithAccountAsync(string nhanVienId)
        => db.NHAN_VIEN.Include(n => n.TaiKhoan).FirstOrDefaultAsync(n => n.NhanVienId == nhanVienId);

    public Task<bool> EmployeeExistsAsync(string nhanVienId)
        => db.NHAN_VIEN.AnyAsync(n => n.NhanVienId == nhanVienId);

    public Task<bool> EmailExistsOtherAsync(string email, string excludeNhanVienId)
        => db.NHAN_VIEN.AnyAsync(n => n.Email == email && n.NhanVienId != excludeNhanVienId);

    public Task<bool> DepartmentExistsAsync(string donViId)
        => db.PHAN_XUONG_BO_PHAN.AnyAsync(d => d.DonViId == donViId);

    public async Task<string?> GetDepartmentNameAsync(string donViId)
    {
        var dv = await db.PHAN_XUONG_BO_PHAN.FindAsync(donViId);
        return dv?.TenDonVi;
    }

    public async Task AddEmployeeAsync(NHAN_VIEN nv) => await db.NHAN_VIEN.AddAsync(nv);

    public Task<bool> HasActiveWorkOrderExecutionAsync(string nhanVienId)
        => db.PHAN_CONG_KTV.AnyAsync(p =>
            p.KyThuatVienId == nhanVienId
            && p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DangLam
            && p.LenhBaoTri.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DangThucHien);

    public Task<List<TAI_KHOAN>> QueryAccountsAsync(string? trangThai)
    {
        var q = db.TAI_KHOAN.AsNoTracking()
            .Include(t => t.NhanVien)
            .Include(t => t.VaiTro)
            .Include(t => t.NguoiDuyet)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(trangThai))
            q = q.Where(t => t.TrangThaiTaiKhoan == trangThai);

        return q.OrderBy(t => t.TaiKhoanId).ToListAsync();
    }

    public Task<TAI_KHOAN?> GetAccountWithEmployeeAsync(int taiKhoanId)
        => db.TAI_KHOAN.Include(t => t.NhanVien).FirstOrDefaultAsync(t => t.TaiKhoanId == taiKhoanId);

    public Task<bool> UsernameExistsAsync(string username, int? excludeTaiKhoanId = null)
        => excludeTaiKhoanId.HasValue
            ? db.TAI_KHOAN.AnyAsync(t => t.TenDangNhap == username && t.TaiKhoanId != excludeTaiKhoanId.Value)
            : db.TAI_KHOAN.AnyAsync(t => t.TenDangNhap == username);

    public Task<VAI_TRO?> FindRoleAsync(int vaiTroId)
        => db.VAI_TRO.FindAsync(vaiTroId).AsTask();

    public Task<bool> RoleHasPermissionAsync(int vaiTroId, string maQuyen)
        => db.VAI_TRO_QUYEN.AnyAsync(q => q.VaiTroId == vaiTroId && q.MaQuyen == maQuyen);

    public Task<bool> ExistsOtherActiveAdminWithPermissionAsync(int excludeTaiKhoanId, string maQuyen)
        => db.TAI_KHOAN.AnyAsync(t =>
            t.TaiKhoanId != excludeTaiKhoanId
            && t.TrangThaiTaiKhoan == CmmsConstants.TrangThaiTaiKhoan.DangHoatDong
            && t.NhanVien.TrangThai == CmmsConstants.TrangThaiNhanVien.DangLamViec
            && db.VAI_TRO_QUYEN.Any(q => q.VaiTroId == t.VaiTroId && q.MaQuyen == maQuyen));

    public async Task AddAccountAsync(TAI_KHOAN tk) => await db.TAI_KHOAN.AddAsync(tk);
}

public sealed class EfPhanQuyenRepository(CmmsDbContext db) : IPhanQuyenRepository
{
    public Task<List<VAI_TRO>> GetAllRolesWithPermissionsAsync()
        => db.VAI_TRO.AsNoTracking().Include(v => v.VAI_TRO_QUYEN).OrderBy(v => v.VaiTroId).ToListAsync();

    public Task<VAI_TRO?> GetRoleWithPermissionsAsync(int vaiTroId)
        => db.VAI_TRO.Include(v => v.VAI_TRO_QUYEN).FirstOrDefaultAsync(v => v.VaiTroId == vaiTroId);

    public Task<VAI_TRO?> FindRoleAsync(int vaiTroId)
        => db.VAI_TRO.FindAsync(vaiTroId).AsTask();

    public Task<bool> RoleExistsAsync(int vaiTroId, string tenVaiTro)
        => db.VAI_TRO.AnyAsync(v => v.VaiTroId == vaiTroId || v.TenVaiTro == tenVaiTro);

    public Task<bool> RoleNameExistsOtherAsync(string tenVaiTro, int excludeVaiTroId)
        => db.VAI_TRO.AnyAsync(v => v.TenVaiTro == tenVaiTro && v.VaiTroId != excludeVaiTroId);

    public async Task AddRoleAsync(VAI_TRO role) => await db.VAI_TRO.AddAsync(role);

    public Task<bool> OtherRoleHasPermissionAsync(int excludeVaiTroId, string maQuyen)
        => db.VAI_TRO_QUYEN.AnyAsync(q => q.VaiTroId != excludeVaiTroId && q.MaQuyen == maQuyen);

    public Task ReplaceRolePermissionsAsync(int vaiTroId, IEnumerable<string> maQuyens)
    {
        var oldPerms = db.VAI_TRO_QUYEN.Where(q => q.VaiTroId == vaiTroId);
        db.VAI_TRO_QUYEN.RemoveRange(oldPerms);
        foreach (var code in maQuyens)
            db.VAI_TRO_QUYEN.Add(VAI_TRO_QUYEN.Create(vaiTroId, code));
        return Task.CompletedTask;
    }

    public Task<TAI_KHOAN?> FindAccountAsync(int taiKhoanId)
        => db.TAI_KHOAN.FindAsync(taiKhoanId).AsTask();

    public Task<bool> RoleHasPermissionAsync(int vaiTroId, string maQuyen)
        => db.VAI_TRO_QUYEN.AnyAsync(q => q.VaiTroId == vaiTroId && q.MaQuyen == maQuyen);

    public Task<bool> ExistsOtherActiveAdminWithPermissionAsync(int excludeTaiKhoanId, string maQuyen)
        => db.TAI_KHOAN.AnyAsync(t =>
            t.TaiKhoanId != excludeTaiKhoanId
            && t.TrangThaiTaiKhoan == CmmsConstants.TrangThaiTaiKhoan.DangHoatDong
            && t.NhanVien.TrangThai == CmmsConstants.TrangThaiNhanVien.DangLamViec
            && db.VAI_TRO_QUYEN.Any(q => q.VaiTroId == t.VaiTroId && q.MaQuyen == maQuyen));
}

public sealed class EfNhatKyRepository(CmmsDbContext db) : INhatKyRepository
{
    public Task<List<NhatKyDto>> QueryLogsAsync(NhatKyFilterReq filter)
    {
        var q = db.NHAT_KY_HE_THONG.AsNoTracking()
            .Include(n => n.TaiKhoan).ThenInclude(t => t!.NhanVien)
            .AsQueryable();

        if (filter.TaiKhoanId.HasValue)
            q = q.Where(n => n.TaiKhoanId == filter.TaiKhoanId.Value);

        if (!string.IsNullOrWhiteSpace(filter.LoaiThaoTac))
            q = q.Where(n => n.LoaiThaoTac == filter.LoaiThaoTac.Trim());

        if (!string.IsNullOrWhiteSpace(filter.NguonTruyCap))
            q = q.Where(n => n.NguonTruyCap == filter.NguonTruyCap.Trim());

        if (!string.IsNullOrWhiteSpace(filter.DiaChiIP))
        {
            var ipKw = filter.DiaChiIP.Trim();
            q = q.Where(n => n.DiaChiIP != null && n.DiaChiIP.Contains(ipKw));
        }

        if (filter.TuNgay.HasValue)
            q = q.Where(n => n.ThoiDiem >= filter.TuNgay.Value);

        if (filter.DenNgay.HasValue)
        {
            var den = filter.DenNgay.Value.TimeOfDay == TimeSpan.Zero
                ? filter.DenNgay.Value.Date.AddDays(1).AddTicks(-1)
                : filter.DenNgay.Value;
            q = q.Where(n => n.ThoiDiem <= den);
        }

        if (!string.IsNullOrWhiteSpace(filter.Keyword))
        {
            var kw = filter.Keyword.Trim();
            q = q.Where(n => n.MoTaChiTiet.Contains(kw)
                          || (n.DoiTuongTacDong != null && n.DoiTuongTacDong.Contains(kw))
                          || (n.DiaChiIP != null && n.DiaChiIP.Contains(kw))
                          || n.LoaiThaoTac.Contains(kw)
                          || (n.TaiKhoan != null && (n.TaiKhoan.TenDangNhap.Contains(kw) || n.TaiKhoan.NhanVien.HoTen.Contains(kw))));
        }

        return q.OrderByDescending(n => n.ThoiDiem)
            .ThenByDescending(n => n.NhatKyId)
            .Take(500)
            .Select(n => new NhatKyDto
            {
                NhatKyId = n.NhatKyId,
                TaiKhoanId = n.TaiKhoanId,
                TenDangNhap = n.TaiKhoan != null ? n.TaiKhoan.TenDangNhap : null,
                HoTenNhanVien = n.TaiKhoan != null ? n.TaiKhoan.NhanVien.HoTen : null,
                ThoiDiem = n.ThoiDiem,
                DiaChiIP = n.DiaChiIP,
                NguonTruyCap = n.NguonTruyCap,
                LoaiThaoTac = n.LoaiThaoTac,
                DoiTuongTacDong = n.DoiTuongTacDong,
                MoTaChiTiet = n.MoTaChiTiet
            })
            .ToListAsync();
    }

    public async Task<List<(string NguonTruyCap, DateTime ThoiDiem, string LoaiThaoTac)>> QueryLogStatsAsync()
    {
        var list = await db.NHAT_KY_HE_THONG.AsNoTracking()
            .Select(n => new { n.NguonTruyCap, n.ThoiDiem, n.LoaiThaoTac })
            .ToListAsync();
        return list.Select(x => (x.NguonTruyCap, x.ThoiDiem, x.LoaiThaoTac)).ToList();
    }
}

public sealed class EfBieuMauRepository(CmmsDbContext db) : IBieuMauRepository
{
    public Task<List<THU_VIEN_BIEU_MAU>> GetAllAsync(string? loaiBieuMau)
    {
        var q = db.THU_VIEN_BIEU_MAU.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(loaiBieuMau))
            q = q.Where(b => b.LoaiBieuMau == loaiBieuMau);
        return q.OrderBy(b => b.BieuMauId).ToListAsync();
    }

    public Task<THU_VIEN_BIEU_MAU?> FindAsync(string bieuMauId)
        => db.THU_VIEN_BIEU_MAU.FindAsync(bieuMauId).AsTask();

    public async Task AddAsync(THU_VIEN_BIEU_MAU entity) => await db.THU_VIEN_BIEU_MAU.AddAsync(entity);
}

public sealed class EfChecklistRepository(CmmsDbContext db) : IChecklistRepository
{
    public Task<List<MAU_CHECKLIST>> QueryTemplatesAsync(string? nhomThietBiId, string? trangThaiHieuLuc)
    {
        var q = db.MAU_CHECKLIST.AsNoTracking()
            .Include(m => m.NhomThietBi)
            .Include(m => m.HangMucs)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(nhomThietBiId)) q = q.Where(m => m.NhomThietBiId == nhomThietBiId);
        if (!string.IsNullOrWhiteSpace(trangThaiHieuLuc)) q = q.Where(m => m.TrangThaiHieuLuc == trangThaiHieuLuc);
        return q.OrderBy(m => m.MauChecklistId).ToListAsync();
    }

    public Task<MAU_CHECKLIST?> GetTemplateWithDetailsAsync(string mauChecklistId)
        => db.MAU_CHECKLIST.AsNoTracking()
            .Include(m => m.NhomThietBi)
            .Include(m => m.HangMucs)
            .FirstOrDefaultAsync(m => m.MauChecklistId == mauChecklistId);

    public Task<MAU_CHECKLIST?> FindTemplateAsync(string mauChecklistId)
        => db.MAU_CHECKLIST.Include(m => m.HangMucs).FirstOrDefaultAsync(m => m.MauChecklistId == mauChecklistId);

    public Task<bool> TemplateExistsAsync(string mauChecklistId)
        => db.MAU_CHECKLIST.AnyAsync(m => m.MauChecklistId == mauChecklistId);

    public Task<bool> EquipmentGroupExistsAsync(string nhomThietBiId)
        => db.NHOM_THIET_BI.AnyAsync(n => n.NhomThietBiId == nhomThietBiId);

    public Task<HashSet<string>> GetTemplateIdsUsedByPlansAsync()
        => db.KE_HOACH_BAO_TRI.Select(k => k.MauChecklistId).Distinct().ToHashSetAsync();

    public Task<HashSet<string>> GetTemplateIdsUsedByResultsAsync()
        => db.KET_QUA_CHECKLIST.Select(k => k.HangMuc.MauChecklistId).Distinct().ToHashSetAsync();

    public async Task<bool> IsTemplateLockedAsync(string mauChecklistId)
    {
        if (await db.KE_HOACH_BAO_TRI.AnyAsync(k => k.MauChecklistId == mauChecklistId))
            return true;
        return await db.KET_QUA_CHECKLIST.AnyAsync(q => q.HangMuc.MauChecklistId == mauChecklistId);
    }

    public Task<int> CountActivePlansUsingTemplateAsync(string mauChecklistId)
        => db.KE_HOACH_BAO_TRI.CountAsync(k =>
            k.MauChecklistId == mauChecklistId && k.TrangThaiKeHoach == CmmsConstants.TrangThaiKeHoach.DangApDung);

    public async Task AddTemplateAsync(MAU_CHECKLIST template) => await db.MAU_CHECKLIST.AddAsync(template);

    public void ReplaceTemplateItems(MAU_CHECKLIST template, IEnumerable<HANG_MUC_CHECKLIST> newItems)
    {
        db.HANG_MUC_CHECKLIST.RemoveRange(template.HangMucs);
        var items = newItems.ToList();
        template.SetItems(items);
        db.HANG_MUC_CHECKLIST.AddRange(items);
    }

    public void RemoveTemplate(MAU_CHECKLIST template) => db.MAU_CHECKLIST.Remove(template);
}

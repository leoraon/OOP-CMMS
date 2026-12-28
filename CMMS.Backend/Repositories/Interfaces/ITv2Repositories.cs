using CMMS.Backend.Entities;
using CMMS.Shared.DTOs;

namespace CMMS.Backend.Repositories.Interfaces;

public interface IAuthRepository
{
    Task<TAI_KHOAN?> GetAccountWithDetailsByUsernameAsync(string username);
    Task<TAI_KHOAN?> GetAccountWithDetailsByIdAsync(int taiKhoanId);
    Task<TAI_KHOAN?> FindAccountAsync(int taiKhoanId);
    Task<NHAN_VIEN?> FindEmployeeAsync(string nhanVienId);
    Task<bool> EmailUsedByOtherAsync(string email, string excludeNhanVienId);
}

public interface INhanSuRepository
{
    Task<List<NHAN_VIEN>> QueryEmployeesAsync(string? donViId, string? trangThai);
    Task<List<NHAN_VIEN>> GetActiveTechniciansAsync();
    Task<NHAN_VIEN?> GetEmployeeWithAccountAsync(string nhanVienId);
    Task<bool> EmployeeExistsAsync(string nhanVienId);
    Task<bool> EmailExistsOtherAsync(string email, string excludeNhanVienId);
    Task<bool> DepartmentExistsAsync(string donViId);
    Task<string?> GetDepartmentNameAsync(string donViId);
    Task AddEmployeeAsync(NHAN_VIEN nv);
    Task<bool> HasActiveWorkOrderExecutionAsync(string nhanVienId);
    Task<List<TAI_KHOAN>> QueryAccountsAsync(string? trangThai);
    Task<TAI_KHOAN?> GetAccountWithEmployeeAsync(int taiKhoanId);
    Task<bool> UsernameExistsAsync(string username, int? excludeTaiKhoanId = null);
    Task<VAI_TRO?> FindRoleAsync(int vaiTroId);
    Task<bool> RoleHasPermissionAsync(int vaiTroId, string maQuyen);
    Task<bool> ExistsOtherActiveAdminWithPermissionAsync(int excludeTaiKhoanId, string maQuyen);
    Task AddAccountAsync(TAI_KHOAN tk);
}

public interface IPhanQuyenRepository
{
    Task<List<VAI_TRO>> GetAllRolesWithPermissionsAsync();
    Task<VAI_TRO?> GetRoleWithPermissionsAsync(int vaiTroId);
    Task<VAI_TRO?> FindRoleAsync(int vaiTroId);
    Task<bool> RoleExistsAsync(int vaiTroId, string tenVaiTro);
    Task<bool> RoleNameExistsOtherAsync(string tenVaiTro, int excludeVaiTroId);
    Task AddRoleAsync(VAI_TRO role);
    Task<bool> OtherRoleHasPermissionAsync(int excludeVaiTroId, string maQuyen);
    Task ReplaceRolePermissionsAsync(int vaiTroId, IEnumerable<string> maQuyens);
    Task<TAI_KHOAN?> FindAccountAsync(int taiKhoanId);
    Task<bool> RoleHasPermissionAsync(int vaiTroId, string maQuyen);
    Task<bool> ExistsOtherActiveAdminWithPermissionAsync(int excludeTaiKhoanId, string maQuyen);
}

public interface INhatKyRepository
{
    Task<List<NhatKyDto>> QueryLogsAsync(NhatKyFilterReq filter);
    Task<List<(string NguonTruyCap, DateTime ThoiDiem, string LoaiThaoTac)>> QueryLogStatsAsync();
}

public interface IBieuMauRepository
{
    Task<List<THU_VIEN_BIEU_MAU>> GetAllAsync(string? loaiBieuMau);
    Task<THU_VIEN_BIEU_MAU?> FindAsync(string bieuMauId);
    Task AddAsync(THU_VIEN_BIEU_MAU entity);
}

public interface IChecklistRepository
{
    Task<List<MAU_CHECKLIST>> QueryTemplatesAsync(string? nhomThietBiId, string? trangThaiHieuLuc);
    Task<MAU_CHECKLIST?> GetTemplateWithDetailsAsync(string mauChecklistId);
    Task<MAU_CHECKLIST?> FindTemplateAsync(string mauChecklistId);
    Task<bool> TemplateExistsAsync(string mauChecklistId);
    Task<bool> EquipmentGroupExistsAsync(string nhomThietBiId);
    Task<HashSet<string>> GetTemplateIdsUsedByPlansAsync();
    Task<HashSet<string>> GetTemplateIdsUsedByResultsAsync();
    Task<bool> IsTemplateLockedAsync(string mauChecklistId);
    Task<int> CountActivePlansUsingTemplateAsync(string mauChecklistId);
    Task AddTemplateAsync(MAU_CHECKLIST template);
    void ReplaceTemplateItems(MAU_CHECKLIST template, IEnumerable<HANG_MUC_CHECKLIST> newItems);
    void RemoveTemplate(MAU_CHECKLIST template);
}

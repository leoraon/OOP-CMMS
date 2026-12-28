using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Repositories.Adapters;
using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.Extensions.DependencyInjection;

namespace CMMS.Backend.Services.Implementations;

public class PhanQuyenService : IPhanQuyenService
{
    private readonly IPhanQuyenRepository _repo;
    private readonly IUnitOfWork _uow;
    private readonly IAuditWriter _audit;

    [ActivatorUtilitiesConstructor]
    public PhanQuyenService(IPhanQuyenRepository repo, IUnitOfWork uow, IAuditWriter audit)
    {
        _repo = repo;
        _uow = uow;
        _audit = audit;
    }

    internal PhanQuyenService(CmmsDbContext db, AuditLogHelper audit)
        : this(new EfPhanQuyenRepository(db), new EfUnitOfWork(db), new AuditHelperAdapter(audit)) { }

    public async Task<ApiResponse<List<VaiTroDto>>> GetAllVaiTrosAsync()
    {
        var roles = await _repo.GetAllRolesWithPermissionsAsync();
        var list = roles.Select(v => new VaiTroDto
        {
            VaiTroId = v.VaiTroId,
            TenVaiTro = v.TenVaiTro,
            MoTa = v.MoTa,
            DanhSachQuyen = v.VAI_TRO_QUYEN.Select(q => q.MaQuyen).OrderBy(x => x).ToList()
        }).ToList();

        return ApiResponse<List<VaiTroDto>>.Ok(list);
    }

    public async Task<ApiResponse<VaiTroDto>> CreateVaiTroAsync(VaiTroUpsertReq req)
    {
        if (req.VaiTroId <= 0 || string.IsNullOrWhiteSpace(req.TenVaiTro))
            return ApiResponse<VaiTroDto>.Fail("Mã vai trò và tên vai trò không hợp lệ.");

        if (await _repo.RoleExistsAsync(req.VaiTroId, req.TenVaiTro.Trim()))
            return ApiResponse<VaiTroDto>.Fail("Mã vai trò hoặc tên vai trò đã tồn tại.");

        var vt = VAI_TRO.Create(req.VaiTroId, req.TenVaiTro, req.MoTa);
        await _repo.AddRoleAsync(vt);
        await _uow.SaveChangesAsync();

        return ApiResponse<VaiTroDto>.Ok(
            new VaiTroDto { VaiTroId = vt.VaiTroId, TenVaiTro = vt.TenVaiTro, MoTa = vt.MoTa },
            "Thêm vai trò thành công.");
    }

    public async Task<ApiResponse<VaiTroDto>> UpdateVaiTroAsync(int vaiTroId, VaiTroUpsertReq req)
    {
        var vt = await _repo.GetRoleWithPermissionsAsync(vaiTroId);
        if (vt == null) return ApiResponse<VaiTroDto>.Fail("Không tìm thấy vai trò.");

        if (string.IsNullOrWhiteSpace(req.TenVaiTro))
            return ApiResponse<VaiTroDto>.Fail("Tên vai trò không được để trống.");

        if (await _repo.RoleNameExistsOtherAsync(req.TenVaiTro.Trim(), vaiTroId))
            return ApiResponse<VaiTroDto>.Fail("Tên vai trò đã tồn tại.");

        vt.UpdateInfo(req.TenVaiTro, req.MoTa);
        await _uow.SaveChangesAsync();

        return ApiResponse<VaiTroDto>.Ok(new VaiTroDto
        {
            VaiTroId = vt.VaiTroId,
            TenVaiTro = vt.TenVaiTro,
            MoTa = vt.MoTa,
            DanhSachQuyen = vt.VAI_TRO_QUYEN.Select(q => q.MaQuyen).ToList()
        }, "Cập nhật vai trò thành công.");
    }

    public IReadOnlyList<MaQuyen.QuyenInfo> GetDanhMucMaQuyen() => MaQuyen.All;

    public async Task<ApiResponse<bool>> CapNhatQuyenVaiTroAsync(int vaiTroId, CapNhatQuyenVaiTroReq req, int actorTaiKhoanId)
    {
        var vt = await _repo.FindRoleAsync(vaiTroId);
        if (vt == null) return ApiResponse<bool>.Fail("Không tìm thấy vai trò.");

        var codes = req.DanhSachQuyen.Select(c => c.Trim()).Where(c => c.Length > 0).Distinct().ToList();
        var invalid = codes.Where(c => !MaQuyen.IsValid(c)).ToList();
        if (invalid.Count > 0)
            return ApiResponse<bool>.Fail($"Mã quyền không hợp lệ theo Enum hệ thống: {string.Join(", ", invalid)}");

        if (vaiTroId == CmmsConstants.VaiTroIds.QuanTriHeThong && !codes.Contains(MaQuyen.ROLE_MANAGE))
        {
            if (!await _repo.OtherRoleHasPermissionAsync(vaiTroId, MaQuyen.ROLE_MANAGE))
                return ApiResponse<bool>.Fail("Không thể thu hồi quyền ROLE_MANAGE khỏi vai trò Quản trị hệ thống duy nhất.");
        }

        await _uow.BeginTransactionAsync();
        try
        {
            await _repo.ReplaceRolePermissionsAsync(vaiTroId, codes);
            await _uow.SaveChangesAsync();
            await _audit.WriteAsync(actorTaiKhoanId, CmmsConstants.LoaiThaoTacLog.ThayDoiPhanQuyen,
                $"VaiTro:{vaiTroId}", $"Cập nhật {codes.Count} quyền cho vai trò {vt.TenVaiTro}: {string.Join(", ", codes)}");

            await _uow.CommitAsync();
            return ApiResponse<bool>.Ok(true, "Đã cập nhật phân quyền cho vai trò.");
        }
        catch (ConcurrencyConflictException)
        {
            await _uow.RollbackAsync();
            throw;
        }
        catch (Exception ex)
        {
            await _uow.RollbackAsync();
            return ApiResponse<bool>.Fail($"Lỗi cập nhật phân quyền: {ex.Message}");
        }
    }

    private async Task<bool> IsPrivilegedAdminRoleAsync(int vaiTroId)
    {
        if (vaiTroId == CmmsConstants.VaiTroIds.QuanTriHeThong)
            return true;

        return await _repo.RoleHasPermissionAsync(vaiTroId, MaQuyen.ROLE_MANAGE)
            || await _repo.RoleHasPermissionAsync(vaiTroId, MaQuyen.USER_MANAGE)
            || await _repo.RoleHasPermissionAsync(vaiTroId, MaQuyen.SYSTEM_CONFIG)
            || await _repo.RoleHasPermissionAsync(vaiTroId, MaQuyen.BACKUP_EXECUTE);
    }

    public async Task<ApiResponse<bool>> GanVaiTroTaiKhoanAsync(
        int taiKhoanId,
        int vaiTroId,
        int actorTaiKhoanId,
        bool callerHasRoleManage = true)
    {
        var tk = await _repo.FindAccountAsync(taiKhoanId);
        if (tk == null) return ApiResponse<bool>.Fail("Không tìm thấy tài khoản.");

        var vt = await _repo.FindRoleAsync(vaiTroId);
        if (vt == null) return ApiResponse<bool>.Fail("Vai trò không tồn tại.");

        if (!callerHasRoleManage)
        {
            if (taiKhoanId == actorTaiKhoanId)
                return ApiResponse<bool>.Fail("Tài khoản không có quyền ROLE_MANAGE không thể tự thay đổi vai trò của chính mình.");
            if (await IsPrivilegedAdminRoleAsync(tk.VaiTroId))
                return ApiResponse<bool>.Fail("Chỉ tài khoản có quyền ROLE_MANAGE mới được thay đổi vai trò của tài khoản quản trị.");
            if (await IsPrivilegedAdminRoleAsync(vaiTroId))
                return ApiResponse<bool>.Fail("Bạn cần quyền ROLE_MANAGE để gán vai trò quản trị hệ thống.");
        }

        if (tk.VaiTroId != vaiTroId && tk.TrangThaiTaiKhoan == CmmsConstants.TrangThaiTaiKhoan.DangHoatDong)
        {
            bool oldHasRoleManage = await _repo.RoleHasPermissionAsync(tk.VaiTroId, MaQuyen.ROLE_MANAGE);
            bool newHasRoleManage = await _repo.RoleHasPermissionAsync(vaiTroId, MaQuyen.ROLE_MANAGE);
            if (oldHasRoleManage && !newHasRoleManage)
            {
                if (!await _repo.ExistsOtherActiveAdminWithPermissionAsync(taiKhoanId, MaQuyen.ROLE_MANAGE))
                    return ApiResponse<bool>.Fail("Không thể chuyển vai trò của tài khoản quản trị hoạt động cuối cùng đang giữ quyền ROLE_MANAGE.");
            }
        }

        tk.ChangeRole(vaiTroId);
        await _uow.SaveChangesAsync();
        await _audit.WriteAsync(actorTaiKhoanId, CmmsConstants.LoaiThaoTacLog.GanVaiTroTaiKhoan,
            tk.TenDangNhap, $"Gán vai trò '{vt.TenVaiTro}' cho tài khoản {tk.TenDangNhap}.");

        return ApiResponse<bool>.Ok(true, $"Đã gán vai trò '{vt.TenVaiTro}' cho tài khoản.");
    }
}

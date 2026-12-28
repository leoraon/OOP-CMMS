using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Repositories.Adapters;
using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.Extensions.DependencyInjection;

namespace CMMS.Backend.Services.Implementations;

public class NhanSuService : INhanSuService
{
    private readonly INhanSuRepository _repo;
    private readonly IUnitOfWork _uow;
    private readonly IAuditWriter _audit;
    private readonly TimeProvider _timeProvider;

    private DateTime LocalNow => _timeProvider.GetLocalNow().DateTime;

    [ActivatorUtilitiesConstructor]
    public NhanSuService(
        INhanSuRepository repo,
        IUnitOfWork uow,
        IAuditWriter audit,
        TimeProvider? timeProvider = null)
    {
        _repo = repo;
        _uow = uow;
        _audit = audit;
        _timeProvider = timeProvider ?? TimeProvider.System;
    }

    internal NhanSuService(CmmsDbContext db, AuditLogHelper audit, TimeProvider? timeProvider = null)
        : this(new EfNhanSuRepository(db), new EfUnitOfWork(db), new AuditHelperAdapter(audit), timeProvider) { }

    public async Task<ApiResponse<List<NhanVienDto>>> GetNhanViensAsync(string? keyword, string? donViId, string? trangThai)
    {
        var entities = await _repo.QueryEmployeesAsync(donViId, trangThai);
        if (!string.IsNullOrWhiteSpace(keyword))
        {
            entities = entities
                .Select(n => new
                {
                    Entity = n,
                    Match = TextSearchHelper.ScoreNatural(
                        keyword,
                        null,
                        n.HoTen,
                        n.NhanVienId,
                        n.ChucVu,
                        n.ChuyenNganh,
                        n.DonVi?.TenDonVi,
                        n.Email,
                        n.SoDienThoai)
                })
                .Where(x => x.Match.IsMatch)
                .OrderByDescending(x => x.Match.Score)
                .ThenBy(x => x.Entity.NhanVienId)
                .Select(x => x.Entity)
                .ToList();
        }

        var list = entities
            .Select(n => MapNhanVien(n, n.DonVi.TenDonVi, n.TaiKhoan != null))
            .ToList();

        return ApiResponse<List<NhanVienDto>>.Ok(list);
    }

    public async Task<ApiResponse<List<NhanVienDto>>> GetKyThuatViensAsync()
    {
        var entities = await _repo.GetActiveTechniciansAsync();
        var list = entities
            .Where(IsMaintenanceTechnician)
            .Select(n => MapNhanVien(n, n.DonVi.TenDonVi, n.TaiKhoan != null))
            .ToList();

        return ApiResponse<List<NhanVienDto>>.Ok(list);
    }

    public async Task<ApiResponse<NhanVienDto>> CreateNhanVienAsync(NhanVienUpsertReq req)
    {
        var validation = await ValidateNhanVienAsync(req, isCreate: true);
        if (validation != null) return ApiResponse<NhanVienDto>.Fail(validation);

        var nv = NHAN_VIEN.Create(
            req.NhanVienId,
            req.HoTen,
            req.SoDienThoai,
            req.Email,
            req.DonViId,
            req.ChucVu,
            req.ChuyenNganh,
            req.BacTho,
            req.CaLamViec,
            req.TrangThaiSanSang,
            string.IsNullOrWhiteSpace(req.TrangThai) ? CmmsConstants.TrangThaiNhanVien.DangLamViec : req.TrangThai);

        await _repo.AddEmployeeAsync(nv);
        await _uow.SaveChangesAsync();

        var tenDonVi = await _repo.GetDepartmentNameAsync(nv.DonViId) ?? string.Empty;
        return ApiResponse<NhanVienDto>.Ok(MapNhanVien(nv, tenDonVi, false), "Thêm hồ sơ nhân viên thành công.");
    }

    public async Task<ApiResponse<NhanVienDto>> UpdateNhanVienAsync(string nhanVienId, NhanVienUpsertReq req, int actorTaiKhoanId)
    {
        var nv = await _repo.GetEmployeeWithAccountAsync(nhanVienId);
        if (nv == null) return ApiResponse<NhanVienDto>.Fail("Không tìm thấy nhân viên.");

        req.NhanVienId = nhanVienId;
        var validation = await ValidateNhanVienAsync(req, isCreate: false);
        if (validation != null) return ApiResponse<NhanVienDto>.Fail(validation);

        bool dangChuyenNghiViec = nv.TrangThai != CmmsConstants.TrangThaiNhanVien.DaNghiViec
            && req.TrangThai == CmmsConstants.TrangThaiNhanVien.DaNghiViec;

        if (dangChuyenNghiViec && nv.TaiKhoan != null && nv.TaiKhoan.TaiKhoanId == actorTaiKhoanId)
            return ApiResponse<NhanVienDto>.Fail("Không thể chuyển chính tài khoản đang đăng nhập sang DaNghiViec.");

        if (dangChuyenNghiViec
            && nv.TaiKhoan != null
            && nv.TaiKhoan.TrangThaiTaiKhoan == CmmsConstants.TrangThaiTaiKhoan.DangHoatDong
            && await IsLastActiveRoleManageAdminAsync(nv.TaiKhoan))
        {
            return ApiResponse<NhanVienDto>.Fail("Không thể chuyển sang DaNghiViec đối với tài khoản quản trị hoạt động cuối cùng đang giữ quyền ROLE_MANAGE.");
        }

        if (dangChuyenNghiViec && await _repo.HasActiveWorkOrderExecutionAsync(nhanVienId))
            return ApiResponse<NhanVienDto>.Fail("Không thể chuyển sang DaNghiViec khi nhân viên đang trực tiếp thực hiện lệnh bảo trì.");

        if (req.TrangThaiSanSang == CmmsConstants.TrangThaiSanSang.NghiPhep
            && nv.TrangThaiSanSang != CmmsConstants.TrangThaiSanSang.NghiPhep
            && await _repo.HasActiveWorkOrderExecutionAsync(nhanVienId))
            return ApiResponse<NhanVienDto>.Fail("Không thể chuyển sang NghiPhep khi kỹ thuật viên đang trực tiếp thực hiện lệnh bảo trì.");

        nv.UpdateByAdmin(
            req.HoTen,
            req.SoDienThoai,
            req.Email,
            req.DonViId,
            req.ChucVu,
            req.ChuyenNganh,
            req.BacTho,
            req.CaLamViec,
            req.TrangThaiSanSang,
            string.IsNullOrWhiteSpace(req.TrangThai) ? nv.TrangThai : req.TrangThai);

        if (nv.TrangThai == CmmsConstants.TrangThaiNhanVien.DaNghiViec && nv.TaiKhoan != null)
            nv.TaiKhoan.Lock();

        await _uow.SaveChangesAsync();

        if (dangChuyenNghiViec)
        {
            await _audit.WriteAsync(actorTaiKhoanId, CmmsConstants.LoaiThaoTacLog.KhoaTaiKhoan, nhanVienId,
                $"Cập nhật nhân viên {nv.HoTen} sang trạng thái DaNghiViec và khóa tài khoản.");
        }

        var tenDonVi = await _repo.GetDepartmentNameAsync(nv.DonViId) ?? string.Empty;
        return ApiResponse<NhanVienDto>.Ok(MapNhanVien(nv, tenDonVi, nv.TaiKhoan != null), "Cập nhật nhân viên thành công.");
    }

    public async Task<ApiResponse<bool>> NgungCongTacNhanVienAsync(string nhanVienId, int actorTaiKhoanId)
    {
        var nv = await _repo.GetEmployeeWithAccountAsync(nhanVienId);
        if (nv == null) return ApiResponse<bool>.Fail("Không tìm thấy nhân viên.");

        if (nv.TaiKhoan != null && nv.TaiKhoan.TaiKhoanId == actorTaiKhoanId)
            return ApiResponse<bool>.Fail("Không thể ngừng công tác chính tài khoản đang đăng nhập.");
        if (nv.TaiKhoan != null
            && nv.TaiKhoan.TrangThaiTaiKhoan == CmmsConstants.TrangThaiTaiKhoan.DangHoatDong
            && await IsLastActiveRoleManageAdminAsync(nv.TaiKhoan))
        {
            return ApiResponse<bool>.Fail("Không thể ngừng công tác đối với tài khoản quản trị hoạt động cuối cùng đang giữ quyền ROLE_MANAGE.");
        }
        if (await _repo.HasActiveWorkOrderExecutionAsync(nhanVienId))
            return ApiResponse<bool>.Fail("Không thể ngừng công tác khi nhân viên đang trực tiếp thực hiện lệnh bảo trì.");

        nv.MarkResigned();
        nv.TaiKhoan?.Lock();
        await _uow.SaveChangesAsync();

        await _audit.WriteAsync(actorTaiKhoanId, CmmsConstants.LoaiThaoTacLog.KhoaTaiKhoan, nhanVienId,
            $"Chuyển nhân viên {nv.HoTen} sang trạng thái DaNghiViec (bảo toàn lịch sử).");
        return ApiResponse<bool>.Ok(true, "Đã chuyển trạng thái nhân viên sang ngừng công tác.");
    }

    public async Task<ApiResponse<List<TaiKhoanDto>>> GetTaiKhoansAsync(string? trangThai)
    {
        var items = await _repo.QueryAccountsAsync(trangThai);
        var list = items.Select(t => new TaiKhoanDto
        {
            TaiKhoanId = t.TaiKhoanId,
            NhanVienId = t.NhanVienId,
            HoTenNhanVien = t.NhanVien.HoTen,
            TenDangNhap = t.TenDangNhap,
            VaiTroId = t.VaiTroId,
            TenVaiTro = t.VaiTro.TenVaiTro,
            TrangThaiTaiKhoan = t.TrangThaiTaiKhoan,
            SoLanDangNhapSai = t.SoLanDangNhapSai,
            ThoiDiemMoKhoaTam = t.ThoiDiemMoKhoaTam,
            NgayTao = t.NgayTao,
            NguoiDuyetId = t.NguoiDuyetId,
            TenNguoiDuyet = t.NguoiDuyet != null ? t.NguoiDuyet.HoTen : null
        }).ToList();

        return ApiResponse<List<TaiKhoanDto>>.Ok(list);
    }

    public async Task<ApiResponse<TaiKhoanDto>> DeXuatTaiKhoanAsync(DeXuatTaiKhoanReq req, int actorTaiKhoanId)
    {
        if (string.IsNullOrWhiteSpace(req.TenDangNhap) || string.IsNullOrWhiteSpace(req.MatKhauKhoiTao) || req.MatKhauKhoiTao.Length < 6)
            return ApiResponse<TaiKhoanDto>.Fail("Tên đăng nhập không được trống và mật khẩu tối thiểu 6 ký tự.");

        var nv = await _repo.GetEmployeeWithAccountAsync(req.NhanVienId);
        if (nv == null) return ApiResponse<TaiKhoanDto>.Fail("Không tìm thấy nhân viên.");
        if (nv.TrangThai != CmmsConstants.TrangThaiNhanVien.DangLamViec)
            return ApiResponse<TaiKhoanDto>.Fail("Không thể cấp tài khoản cho nhân viên đã nghỉ việc.");

        var uname = req.TenDangNhap.Trim();
        var vaiTro = await _repo.FindRoleAsync(req.VaiTroId);
        if (vaiTro == null) return ApiResponse<TaiKhoanDto>.Fail("Vai trò không hợp lệ.");

        TAI_KHOAN tk;
        if (nv.TaiKhoan != null)
        {
            if (nv.TaiKhoan.TrangThaiTaiKhoan != CmmsConstants.TrangThaiTaiKhoan.TuChoi)
                return ApiResponse<TaiKhoanDto>.Fail("Nhân viên này đã có tài khoản trên hệ thống.");

            if (await _repo.UsernameExistsAsync(uname, nv.TaiKhoan.TaiKhoanId))
                return ApiResponse<TaiKhoanDto>.Fail("Tên đăng nhập đã tồn tại.");

            tk = nv.TaiKhoan;
            tk.ResubmitPending(uname, BCrypt.Net.BCrypt.HashPassword(req.MatKhauKhoiTao), vaiTro.VaiTroId, LocalNow);
        }
        else
        {
            if (await _repo.UsernameExistsAsync(uname))
                return ApiResponse<TaiKhoanDto>.Fail("Tên đăng nhập đã tồn tại.");

            tk = TAI_KHOAN.CreatePending(
                nv.NhanVienId,
                uname,
                BCrypt.Net.BCrypt.HashPassword(req.MatKhauKhoiTao),
                vaiTro.VaiTroId,
                LocalNow);
            await _repo.AddAccountAsync(tk);
        }

        await _uow.SaveChangesAsync();

        await _audit.WriteAsync(actorTaiKhoanId, CmmsConstants.LoaiThaoTacLog.DeXuatTaiKhoan, uname,
            $"Đề xuất cấp tài khoản mới cho nhân viên {nv.HoTen} (vai trò {vaiTro.TenVaiTro}).");

        return ApiResponse<TaiKhoanDto>.Ok(new TaiKhoanDto
        {
            TaiKhoanId = tk.TaiKhoanId,
            NhanVienId = tk.NhanVienId,
            HoTenNhanVien = nv.HoTen,
            TenDangNhap = tk.TenDangNhap,
            VaiTroId = tk.VaiTroId,
            TenVaiTro = vaiTro.TenVaiTro,
            TrangThaiTaiKhoan = tk.TrangThaiTaiKhoan,
            NgayTao = tk.NgayTao
        }, "Đã đề xuất cấp tài khoản, đang chờ Quản lý nhà máy phê duyệt.");
    }

    public async Task<ApiResponse<bool>> PheDuyetTaiKhoanAsync(
        int taiKhoanId, PheDuyetTaiKhoanReq req, string nguoiDuyetId, int actorTaiKhoanId)
    {
        var tk = await _repo.GetAccountWithEmployeeAsync(taiKhoanId);
        if (tk == null) return ApiResponse<bool>.Fail("Không tìm thấy tài khoản.");
        if (tk.TrangThaiTaiKhoan != CmmsConstants.TrangThaiTaiKhoan.ChoDuyet)
            return ApiResponse<bool>.Fail("Chỉ được phê duyệt các tài khoản đang ở trạng thái ChoDuyet.");
        if (tk.NhanVienId == nguoiDuyetId)
            return ApiResponse<bool>.Fail("Không thể tự phê duyệt tài khoản của chính mình.");
        if (req.PheDuyet && tk.NhanVien.TrangThai != CmmsConstants.TrangThaiNhanVien.DangLamViec)
            return ApiResponse<bool>.Fail("Không thể kích hoạt tài khoản cho nhân viên đã ngừng công tác.");
        if (!req.PheDuyet && string.IsNullOrWhiteSpace(req.GhiChu))
            return ApiResponse<bool>.Fail("Bắt buộc nhập lý do khi từ chối đề xuất cấp tài khoản.");

        if (req.PheDuyet) tk.Approve(nguoiDuyetId);
        else tk.Reject(nguoiDuyetId);

        await _uow.SaveChangesAsync();
        await _audit.WriteAsync(actorTaiKhoanId,
            req.PheDuyet ? CmmsConstants.LoaiThaoTacLog.PheDuyetTaiKhoan : CmmsConstants.LoaiThaoTacLog.TuChoiTaiKhoan,
            tk.TenDangNhap,
            req.PheDuyet ? $"Phê duyệt kích hoạt tài khoản {tk.TenDangNhap}." : $"Từ chối cấp tài khoản {tk.TenDangNhap}: {req.GhiChu}");

        return ApiResponse<bool>.Ok(true, req.PheDuyet ? "Đã phê duyệt kích hoạt tài khoản." : "Đã từ chối đề xuất tài khoản.");
    }

    public async Task<ApiResponse<bool>> KhoaMoTaiKhoanAsync(int taiKhoanId, KhoaMoTaiKhoanReq req, int actorTaiKhoanId)
    {
        var tk = await _repo.GetAccountWithEmployeeAsync(taiKhoanId);
        if (tk == null) return ApiResponse<bool>.Fail("Không tìm thấy tài khoản.");

        if (req.Khoa)
        {
            if (tk.TaiKhoanId == actorTaiKhoanId)
                return ApiResponse<bool>.Fail("Không thể tự khóa tài khoản đang đăng nhập.");
            if (tk.TrangThaiTaiKhoan != CmmsConstants.TrangThaiTaiKhoan.DangHoatDong)
                return ApiResponse<bool>.Fail("Chỉ có thể khóa tài khoản đang ở trạng thái DangHoatDong.");
            if (await IsLastActiveRoleManageAdminAsync(tk))
                return ApiResponse<bool>.Fail("Không thể khóa tài khoản quản trị hoạt động cuối cùng đang giữ quyền ROLE_MANAGE.");
            tk.Lock();
        }
        else
        {
            if (tk.TrangThaiTaiKhoan != CmmsConstants.TrangThaiTaiKhoan.DangKhoa)
                return ApiResponse<bool>.Fail("Chỉ có thể mở khóa tài khoản đang bị khóa.");
            if (tk.NhanVien.TrangThai != CmmsConstants.TrangThaiNhanVien.DangLamViec)
                return ApiResponse<bool>.Fail("Không thể mở khóa tài khoản của nhân viên đã ngừng công tác.");
            if (string.IsNullOrWhiteSpace(tk.NguoiDuyetId))
                return ApiResponse<bool>.Fail("Tài khoản chưa được Quản lý nhà máy phê duyệt kích hoạt, không thể mở khóa.");

            tk.Unlock();
        }

        await _uow.SaveChangesAsync();
        await _audit.WriteAsync(actorTaiKhoanId,
            req.Khoa ? CmmsConstants.LoaiThaoTacLog.KhoaTaiKhoan : CmmsConstants.LoaiThaoTacLog.MoKhoaTaiKhoan,
            tk.TenDangNhap,
            req.Khoa ? $"Khóa tài khoản {tk.TenDangNhap}. Lý do: {req.LyDo}" : $"Mở khóa tài khoản {tk.TenDangNhap}.");

        return ApiResponse<bool>.Ok(true, req.Khoa ? "Đã khóa tài khoản." : "Đã mở khóa tài khoản.");
    }

    private async Task<bool> IsLastActiveRoleManageAdminAsync(TAI_KHOAN tk)
    {
        if (!await _repo.RoleHasPermissionAsync(tk.VaiTroId, MaQuyen.ROLE_MANAGE))
            return false;
        return !await _repo.ExistsOtherActiveAdminWithPermissionAsync(tk.TaiKhoanId, MaQuyen.ROLE_MANAGE);
    }

    private async Task<string?> ValidateNhanVienAsync(NhanVienUpsertReq req, bool isCreate)
    {
        if (string.IsNullOrWhiteSpace(req.NhanVienId) || string.IsNullOrWhiteSpace(req.HoTen)
            || string.IsNullOrWhiteSpace(req.Email) || string.IsNullOrWhiteSpace(req.SoDienThoai)
            || string.IsNullOrWhiteSpace(req.DonViId) || string.IsNullOrWhiteSpace(req.ChucVu))
            return "Vui lòng nhập đầy đủ mã nhân viên, họ tên, SĐT, email, đơn vị và chức vụ.";

        if (isCreate && await _repo.EmployeeExistsAsync(req.NhanVienId.Trim()))
            return $"Mã nhân viên '{req.NhanVienId}' đã tồn tại.";

        if (await _repo.EmailExistsOtherAsync(req.Email.Trim(), req.NhanVienId.Trim()))
            return $"Email '{req.Email}' đã được sử dụng.";

        if (!await _repo.DepartmentExistsAsync(req.DonViId.Trim()))
            return "Đơn vị trực thuộc không tồn tại.";

        if (!string.IsNullOrEmpty(req.CaLamViec) && req.CaLamViec is not (
            CmmsConstants.CaLamViec.Ca1 or CmmsConstants.CaLamViec.Ca2 or CmmsConstants.CaLamViec.Ca3 or CmmsConstants.CaLamViec.HanhChinh))
            return "Ca làm việc không hợp lệ.";

        if (!string.IsNullOrEmpty(req.TrangThaiSanSang) && req.TrangThaiSanSang is not (
            CmmsConstants.TrangThaiSanSang.SanSang or CmmsConstants.TrangThaiSanSang.DangBan or CmmsConstants.TrangThaiSanSang.NghiPhep))
            return "Trạng thái sẵn sàng không hợp lệ.";

        if (!string.IsNullOrWhiteSpace(req.TrangThai) && req.TrangThai is not (
            CmmsConstants.TrangThaiNhanVien.DangLamViec or CmmsConstants.TrangThaiNhanVien.DaNghiViec))
            return "Trạng thái nhân viên không hợp lệ.";

        return null;
    }

    private static bool IsMaintenanceTechnician(NHAN_VIEN n)
    {
        if (n.TaiKhoan != null)
            return n.TaiKhoan.VaiTroId == CmmsConstants.VaiTroIds.KyThuatVien;

        if (n.ChuyenMonKtvs is { Count: > 0 })
            return true;

        var cv = (n.ChucVu ?? string.Empty).Trim();
        return cv.StartsWith("KTV", StringComparison.OrdinalIgnoreCase)
            || cv.Contains("Kỹ thuật viên bảo trì", StringComparison.OrdinalIgnoreCase);
    }

    private static NhanVienDto MapNhanVien(NHAN_VIEN n, string tenDonVi, bool coTaiKhoan) => new()
    {
        NhanVienId = n.NhanVienId,
        HoTen = n.HoTen,
        SoDienThoai = n.SoDienThoai,
        Email = n.Email,
        DonViId = n.DonViId,
        TenDonVi = tenDonVi,
        ChucVu = n.ChucVu,
        ChuyenNganh = n.ChuyenNganh,
        BacTho = n.BacTho,
        CaLamViec = n.CaLamViec,
        TrangThaiSanSang = n.TrangThaiSanSang,
        TrangThai = n.TrangThai,
        CoTaiKhoan = coTaiKhoan,
        LaKyThuatVien = IsMaintenanceTechnician(n),
        VaiTroId = n.TaiKhoan?.VaiTroId,
        TenVaiTro = n.TaiKhoan?.VaiTro?.TenVaiTro
    };
}

using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Repositories.Adapters;
using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Security;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

namespace CMMS.Backend.Services.Implementations;

public class AuthService : IAuthService
{
    private const string SeedPlaceholderHash = "$2a$12$e8YQ6zD5iF2N7uF7Q/E5y.v5A6sOqE.6i9nNf9qWj5sOqE6i9nNf9";
    private readonly IAuthRepository _repo;
    private readonly IUnitOfWork _uow;
    private readonly JwtTokenHelper _jwt;
    private readonly IAuditWriter _audit;
    private readonly IConfiguration _config;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<AuthService> _logger;

    private string DefaultSeedPassword => _config["SeedDefaultPassword"] ?? "123456";
    private DateTime LocalNow => _timeProvider.GetLocalNow().DateTime;

    [ActivatorUtilitiesConstructor]
    public AuthService(
        IAuthRepository repo,
        IUnitOfWork uow,
        JwtTokenHelper jwt,
        IAuditWriter audit,
        IConfiguration config,
        TimeProvider? timeProvider = null,
        ILogger<AuthService>? logger = null)
    {
        _repo = repo;
        _uow = uow;
        _jwt = jwt;
        _audit = audit;
        _config = config;
        _timeProvider = timeProvider ?? TimeProvider.System;
        _logger = logger ?? NullLogger<AuthService>.Instance;
    }

    internal AuthService(
        CmmsDbContext db,
        JwtTokenHelper jwt,
        AuditLogHelper audit,
        IConfiguration config,
        TimeProvider? timeProvider = null)
        : this(
            new EfAuthRepository(db),
            new EfUnitOfWork(db),
            jwt,
            new AuditHelperAdapter(audit),
            config,
            timeProvider) { }

    public async Task<ApiResponse<LoginResponse>> LoginAsync(LoginRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.TenDangNhap) || string.IsNullOrWhiteSpace(req.MatKhau))
            return ApiResponse<LoginResponse>.Fail("Vui lòng nhập tên đăng nhập và mật khẩu.");

        var tk = await _repo.GetAccountWithDetailsByUsernameAsync(req.TenDangNhap.Trim());

        if (tk == null)
        {
            await _audit.WriteAsync(null, CmmsConstants.LoaiThaoTacLog.DangNhapThatBai, req.TenDangNhap,
                "Đăng nhập thất bại: tài khoản không tồn tại.");
            return ApiResponse<LoginResponse>.Fail("Sai tên đăng nhập hoặc mật khẩu.");
        }

        if (tk.NhanVien.TrangThai != CmmsConstants.TrangThaiNhanVien.DangLamViec)
        {
            await _audit.WriteAsync(tk.TaiKhoanId, CmmsConstants.LoaiThaoTacLog.DangNhapThatBai, tk.TenDangNhap,
                "Đăng nhập bị từ chối: nhân viên đã ngừng công tác.");
            return ApiResponse<LoginResponse>.Fail("Nhân viên đã ngừng công tác, tài khoản không thể đăng nhập.");
        }

        if (tk.TrangThaiTaiKhoan != CmmsConstants.TrangThaiTaiKhoan.DangHoatDong)
        {
            var msg = tk.TrangThaiTaiKhoan switch
            {
                CmmsConstants.TrangThaiTaiKhoan.ChoDuyet => "Tài khoản đang chờ Quản lý nhà máy phê duyệt kích hoạt.",
                CmmsConstants.TrangThaiTaiKhoan.TuChoi => "Đề xuất cấp tài khoản đã bị từ chối.",
                CmmsConstants.TrangThaiTaiKhoan.DangKhoa => "Tài khoản hiện đang bị khóa. Vui lòng liên hệ Quản trị hệ thống.",
                _ => $"Tài khoản không khả dụng ({tk.TrangThaiTaiKhoan})."
            };
            await _audit.WriteAsync(tk.TaiKhoanId, CmmsConstants.LoaiThaoTacLog.DangNhapThatBai, tk.TenDangNhap,
                $"Đăng nhập bị từ chối ({tk.TrangThaiTaiKhoan}).");
            return ApiResponse<LoginResponse>.Fail(msg);
        }

        var now = LocalNow;
        if (tk.IsTemporarilyLocked(now))
        {
            await _audit.WriteAsync(tk.TaiKhoanId, CmmsConstants.LoaiThaoTacLog.DangNhapThatBai, tk.TenDangNhap,
                $"Đăng nhập bị chặn trong thời gian khóa tạm (đến {tk.ThoiDiemMoKhoaTam!.Value:HH:mm dd/MM/yyyy}).");
            return ApiResponse<LoginResponse>.Fail(
                $"Tài khoản đang bị khóa tạm thời đến {tk.ThoiDiemMoKhoaTam.Value:HH:mm dd/MM/yyyy} do nhập sai mật khẩu nhiều lần.");
        }

        if (!VerifyAndUpgradeIfPlaceholder(tk, req.MatKhau))
        {
            bool lockedNow = tk.RegisterFailedLogin(now);
            await _uow.SaveChangesAsync();

            if (lockedNow)
            {
                await _audit.WriteAsync(tk.TaiKhoanId, CmmsConstants.LoaiThaoTacLog.DangNhapThatBai, tk.TenDangNhap,
                    "Sai mật khẩu 5 lần liên tiếp -> Tự động khóa tạm 15 phút.");
                await _audit.WriteAsync(tk.TaiKhoanId, CmmsConstants.LoaiThaoTacLog.KhoaTaiKhoan, tk.TenDangNhap,
                    $"Khóa tạm đến {tk.ThoiDiemMoKhoaTam:HH:mm dd/MM/yyyy}.");
                return ApiResponse<LoginResponse>.Fail("Bạn đã nhập sai mật khẩu 5 lần. Tài khoản bị khóa tạm 15 phút.");
            }

            await _audit.WriteAsync(tk.TaiKhoanId, CmmsConstants.LoaiThaoTacLog.DangNhapThatBai, tk.TenDangNhap,
                $"Sai mật khẩu (lần {tk.SoLanDangNhapSai}/5).");
            return ApiResponse<LoginResponse>.Fail("Sai tên đăng nhập hoặc mật khẩu.");
        }

        tk.RegisterSuccessfulLogin();
        await _uow.SaveChangesAsync();

        var permissions = tk.VaiTro.VAI_TRO_QUYEN.Select(q => q.MaQuyen).ToList();
        var (token, expiresAt) = _jwt.GenerateToken(tk, permissions);

        await _audit.WriteAsync(tk.TaiKhoanId, CmmsConstants.LoaiThaoTacLog.DangNhap, tk.TenDangNhap,
            $"Đăng nhập thành công với vai trò {tk.VaiTro.TenVaiTro}.");

        return ApiResponse<LoginResponse>.Ok(new LoginResponse
        {
            Token = token,
            ExpiresAt = expiresAt,
            TaiKhoanId = tk.TaiKhoanId,
            NhanVienId = tk.NhanVienId,
            TenDangNhap = tk.TenDangNhap,
            HoTen = tk.NhanVien.HoTen,
            ChucVu = tk.NhanVien.ChucVu,
            DonViId = tk.NhanVien.DonViId,
            TenDonVi = tk.NhanVien.DonVi?.TenDonVi ?? string.Empty,
            VaiTroId = tk.VaiTroId,
            TenVaiTro = tk.VaiTro.TenVaiTro,
            Permissions = permissions
        }, "Đăng nhập thành công.");
    }

    public async Task<ApiResponse<bool>> LogoutAsync(int taiKhoanId, string tenDangNhap)
    {
        await _audit.WriteAsync(taiKhoanId > 0 ? taiKhoanId : null,
            CmmsConstants.LoaiThaoTacLog.DangXuat, tenDangNhap, "Đăng xuất khỏi hệ thống.");
        return ApiResponse<bool>.Ok(true, "Đã đăng xuất.");
    }

    public async Task<ApiResponse<bool>> ChangePasswordAsync(int taiKhoanId, ChangePasswordRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.MatKhauMoi) || req.MatKhauMoi.Length < 6)
            return ApiResponse<bool>.Fail("Mật khẩu mới phải có ít nhất 6 ký tự.");
        if (req.MatKhauMoi == req.MatKhauCu)
            return ApiResponse<bool>.Fail("Mật khẩu mới không được trùng với mật khẩu hiện tại.");

        var tk = await _repo.FindAccountAsync(taiKhoanId);
        if (tk == null) return ApiResponse<bool>.Fail("Không tìm thấy tài khoản.");
        if (tk.TrangThaiTaiKhoan != CmmsConstants.TrangThaiTaiKhoan.DangHoatDong)
            return ApiResponse<bool>.Fail("Chỉ tài khoản đang hoạt động mới được đổi mật khẩu.");

        if (!VerifyAndUpgradeIfPlaceholder(tk, req.MatKhauCu))
            return ApiResponse<bool>.Fail("Mật khẩu hiện tại không chính xác.");

        tk.UpdatePasswordHash(BCrypt.Net.BCrypt.HashPassword(req.MatKhauMoi));
        await _uow.SaveChangesAsync();
        await _audit.WriteAsync(tk.TaiKhoanId, CmmsConstants.LoaiThaoTacLog.DoiMatKhau, tk.TenDangNhap,
            "Người dùng tự đổi mật khẩu cá nhân.");
        return ApiResponse<bool>.Ok(true, "Đổi mật khẩu thành công.");
    }

    public async Task<ApiResponse<bool>> UpdateProfileAsync(string nhanVienId, UpdateProfileRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.HoTen) || string.IsNullOrWhiteSpace(req.SoDienThoai) || string.IsNullOrWhiteSpace(req.Email))
            return ApiResponse<bool>.Fail("Vui lòng nhập đầy đủ họ tên, số điện thoại và email.");

        var nv = await _repo.FindEmployeeAsync(nhanVienId);
        if (nv == null) return ApiResponse<bool>.Fail("Không tìm thấy hồ sơ nhân viên.");

        if (await _repo.EmailUsedByOtherAsync(req.Email.Trim(), nhanVienId))
            return ApiResponse<bool>.Fail("Email đã được sử dụng bởi nhân viên khác.");

        nv.UpdateOwnProfile(req.HoTen, req.SoDienThoai, req.Email);
        await _uow.SaveChangesAsync();
        return ApiResponse<bool>.Ok(true, "Cập nhật thông tin cá nhân thành công.");
    }

    public async Task<ApiResponse<CurrentUserDto>> GetCurrentUserAsync(int taiKhoanId)
    {
        var tk = await _repo.GetAccountWithDetailsByIdAsync(taiKhoanId);
        if (tk == null) return ApiResponse<CurrentUserDto>.Fail("Không tìm thấy tài khoản.");

        return ApiResponse<CurrentUserDto>.Ok(new CurrentUserDto
        {
            TaiKhoanId = tk.TaiKhoanId,
            NhanVienId = tk.NhanVienId,
            TenDangNhap = tk.TenDangNhap,
            HoTen = tk.NhanVien.HoTen,
            SoDienThoai = tk.NhanVien.SoDienThoai,
            Email = tk.NhanVien.Email,
            ChucVu = tk.NhanVien.ChucVu,
            DonViId = tk.NhanVien.DonViId,
            TenDonVi = tk.NhanVien.DonVi?.TenDonVi ?? string.Empty,
            VaiTroId = tk.VaiTroId,
            TenVaiTro = tk.VaiTro.TenVaiTro,
            Permissions = tk.VaiTro.VAI_TRO_QUYEN.Select(q => q.MaQuyen).ToList()
        });
    }

    private bool VerifyAndUpgradeIfPlaceholder(TAI_KHOAN tk, string plainPassword)
    {
        if (tk.MatKhauHash == SeedPlaceholderHash)
        {
            if (plainPassword != DefaultSeedPassword)
                return false;

            tk.UpdatePasswordHash(BCrypt.Net.BCrypt.HashPassword(plainPassword));
            return true;
        }

        try
        {
            return BCrypt.Net.BCrypt.Verify(plainPassword, tk.MatKhauHash);
        }
        catch (BCrypt.Net.SaltParseException ex)
        {
            _logger.LogWarning(ex, "Stored password hash format is invalid for account {Username}.", tk.TenDangNhap);
            return false;
        }
    }
}

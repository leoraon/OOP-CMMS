using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Entities;

public class TAI_KHOAN
{
    public const int MaxFailedAttempts = 5;
    public static readonly TimeSpan TemporaryLockDuration = TimeSpan.FromMinutes(15);

    private readonly List<NHAT_KY_HE_THONG> _nhatKys = [];

    private TAI_KHOAN() { }

    public int TaiKhoanId { get; private set; }
    public string NhanVienId { get; private set; } = string.Empty;
    public string TenDangNhap { get; private set; } = string.Empty;
    public string MatKhauHash { get; private set; } = string.Empty;
    public int VaiTroId { get; private set; }
    public string TrangThaiTaiKhoan { get; private set; } = CmmsConstants.TrangThaiTaiKhoan.ChoDuyet;
    public int SoLanDangNhapSai { get; private set; }
    public DateTime? ThoiDiemMoKhoaTam { get; private set; }
    public DateTime NgayTao { get; private set; }
    public string? NguoiDuyetId { get; private set; }

    public NHAN_VIEN NhanVien { get; private set; } = null!;
    public VAI_TRO VaiTro { get; private set; } = null!;
    public NHAN_VIEN? NguoiDuyet { get; private set; }
    public IReadOnlyCollection<NHAT_KY_HE_THONG> NhatKys => _nhatKys.AsReadOnly();

    public static TAI_KHOAN CreatePending(
        string nhanVienId,
        string tenDangNhap,
        string matKhauHash,
        int vaiTroId,
        DateTime ngayTao)
    {
        if (string.IsNullOrWhiteSpace(nhanVienId) || string.IsNullOrWhiteSpace(tenDangNhap))
            throw new ValidationException("Thông tin nhân viên và tên đăng nhập không được để trống.");

        return new TAI_KHOAN
        {
            NhanVienId = nhanVienId.Trim(),
            TenDangNhap = tenDangNhap.Trim(),
            MatKhauHash = matKhauHash,
            VaiTroId = vaiTroId,
            TrangThaiTaiKhoan = CmmsConstants.TrangThaiTaiKhoan.ChoDuyet,
            NgayTao = ngayTao
        };
    }

    public static TAI_KHOAN CreateActive(
        string nhanVienId,
        string tenDangNhap,
        string matKhauHash,
        int vaiTroId,
        DateTime ngayTao,
        string? nguoiDuyetId = null)
    {
        var acc = CreatePending(nhanVienId, tenDangNhap, matKhauHash, vaiTroId, ngayTao);
        acc.TrangThaiTaiKhoan = CmmsConstants.TrangThaiTaiKhoan.DangHoatDong;
        acc.NguoiDuyetId = nguoiDuyetId;
        return acc;
    }

    public bool IsTemporarilyLocked(DateTime now)
        => ThoiDiemMoKhoaTam.HasValue && ThoiDiemMoKhoaTam.Value > now;

    public bool RegisterFailedLogin(DateTime now)
    {
        SoLanDangNhapSai++;
        if (SoLanDangNhapSai >= MaxFailedAttempts)
        {
            ThoiDiemMoKhoaTam = now.Add(TemporaryLockDuration);
            return true;
        }
        return false;
    }

    public void RegisterSuccessfulLogin()
    {
        SoLanDangNhapSai = 0;
        ThoiDiemMoKhoaTam = null;
    }

    public void Approve(string nguoiDuyetId)
    {
        if (TrangThaiTaiKhoan == CmmsConstants.TrangThaiTaiKhoan.DangHoatDong)
            throw new InvalidStateTransitionException("Tài khoản đã được kích hoạt trước đó.");

        TrangThaiTaiKhoan = CmmsConstants.TrangThaiTaiKhoan.DangHoatDong;
        NguoiDuyetId = nguoiDuyetId;
        SoLanDangNhapSai = 0;
        ThoiDiemMoKhoaTam = null;
    }

    public void Reject(string nguoiDuyetId)
    {
        if (TrangThaiTaiKhoan != CmmsConstants.TrangThaiTaiKhoan.ChoDuyet)
            throw new InvalidStateTransitionException("Chỉ được từ chối tài khoản đang ở trạng thái Chờ duyệt.");

        TrangThaiTaiKhoan = CmmsConstants.TrangThaiTaiKhoan.TuChoi;
        NguoiDuyetId = nguoiDuyetId;
    }

    public void Lock()
    {
        TrangThaiTaiKhoan = CmmsConstants.TrangThaiTaiKhoan.DangKhoa;
    }

    public void Unlock()
    {
        TrangThaiTaiKhoan = CmmsConstants.TrangThaiTaiKhoan.DangHoatDong;
        SoLanDangNhapSai = 0;
        ThoiDiemMoKhoaTam = null;
    }

    public void ChangeRole(int newVaiTroId)
    {
        VaiTroId = newVaiTroId;
    }

    public void UpdatePasswordHash(string newHash)
    {
        if (string.IsNullOrWhiteSpace(newHash))
            throw new ValidationException("Mật khẩu mã hóa không hợp lệ.");
        MatKhauHash = newHash;
        SoLanDangNhapSai = 0;
        ThoiDiemMoKhoaTam = null;
    }

    public void ResubmitPending(string tenDangNhap, string matKhauHash, int vaiTroId, DateTime now)
    {
        if (string.IsNullOrWhiteSpace(tenDangNhap))
            throw new ValidationException("Tên đăng nhập không được để trống.");
        TenDangNhap = tenDangNhap.Trim();
        MatKhauHash = matKhauHash;
        VaiTroId = vaiTroId;
        TrangThaiTaiKhoan = CmmsConstants.TrangThaiTaiKhoan.ChoDuyet;
        SoLanDangNhapSai = 0;
        ThoiDiemMoKhoaTam = null;
        NgayTao = now;
    }
}

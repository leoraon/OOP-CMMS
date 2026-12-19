using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Entities;

public class NHAN_VIEN
{
    private readonly List<CHUYEN_MON_KTV> _chuyenMonKtvs = [];

    private NHAN_VIEN() { }

    public string NhanVienId { get; private set; } = string.Empty;
    public string HoTen { get; private set; } = string.Empty;
    public string SoDienThoai { get; private set; } = string.Empty;
    public string Email { get; private set; } = string.Empty;
    public string DonViId { get; private set; } = string.Empty;
    public string ChucVu { get; private set; } = string.Empty;
    public string? ChuyenNganh { get; private set; }
    public string? BacTho { get; private set; }
    public string? CaLamViec { get; private set; }
    public string? TrangThaiSanSang { get; private set; }
    public string TrangThai { get; private set; } = CmmsConstants.TrangThaiNhanVien.DangLamViec;

    public PHAN_XUONG_BO_PHAN DonVi { get; private set; } = null!;
    public TAI_KHOAN? TaiKhoan { get; private set; }
    public IReadOnlyCollection<CHUYEN_MON_KTV> ChuyenMonKtvs => _chuyenMonKtvs.AsReadOnly();

    public static NHAN_VIEN Create(
        string nhanVienId,
        string hoTen,
        string soDienThoai,
        string email,
        string donViId,
        string chucVu,
        string? chuyenNganh = null,
        string? bacTho = null,
        string? caLamViec = null,
        string? trangThaiSanSang = CmmsConstants.TrangThaiSanSang.SanSang,
        string trangThai = CmmsConstants.TrangThaiNhanVien.DangLamViec)
    {
        if (string.IsNullOrWhiteSpace(nhanVienId) || string.IsNullOrWhiteSpace(hoTen))
            throw new ValidationException("Mã nhân viên và họ tên không được để trống.");

        return new NHAN_VIEN
        {
            NhanVienId = nhanVienId.Trim(),
            HoTen = hoTen.Trim(),
            SoDienThoai = soDienThoai.Trim(),
            Email = email.Trim(),
            DonViId = donViId.Trim(),
            ChucVu = chucVu.Trim(),
            ChuyenNganh = string.IsNullOrWhiteSpace(chuyenNganh) ? null : chuyenNganh.Trim(),
            BacTho = string.IsNullOrWhiteSpace(bacTho) ? null : bacTho.Trim(),
            CaLamViec = string.IsNullOrWhiteSpace(caLamViec) ? null : caLamViec.Trim(),
            TrangThaiSanSang = trangThaiSanSang,
            TrangThai = trangThai
        };
    }

    public void UpdateOwnProfile(string hoTen, string soDienThoai, string email)
    {
        if (string.IsNullOrWhiteSpace(hoTen))
            throw new ValidationException("Họ tên không được để trống.");

        HoTen = hoTen.Trim();
        SoDienThoai = soDienThoai.Trim();
        Email = email.Trim();
    }

    public void UpdateByAdmin(
        string hoTen,
        string soDienThoai,
        string email,
        string donViId,
        string chucVu,
        string? chuyenNganh,
        string? bacTho,
        string? caLamViec,
        string? trangThaiSanSang,
        string trangThai)
    {
        UpdateOwnProfile(hoTen, soDienThoai, email);
        DonViId = donViId.Trim();
        ChucVu = chucVu.Trim();
        ChuyenNganh = string.IsNullOrWhiteSpace(chuyenNganh) ? null : chuyenNganh.Trim();
        BacTho = string.IsNullOrWhiteSpace(bacTho) ? null : bacTho.Trim();
        CaLamViec = string.IsNullOrWhiteSpace(caLamViec) ? null : caLamViec.Trim();
        TrangThaiSanSang = trangThaiSanSang;
        TrangThai = trangThai;
    }

    public void SetReadiness(string readiness)
    {
        TrangThaiSanSang = readiness;
    }

    public void MarkResigned()
    {
        TrangThai = CmmsConstants.TrangThaiNhanVien.DaNghiViec;
        TrangThaiSanSang = CmmsConstants.TrangThaiSanSang.NghiPhep;
    }
}

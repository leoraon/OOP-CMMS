using CMMS.Shared.Domain.Exceptions;

namespace CMMS.Backend.Entities;

public class NHAT_KY_HE_THONG
{
    private NHAT_KY_HE_THONG() { }

    public long NhatKyId { get; private set; }
    public int? TaiKhoanId { get; private set; }
    public DateTime ThoiDiem { get; private set; }
    public string? DiaChiIP { get; private set; }
    public string NguonTruyCap { get; private set; } = "LAN";
    public string LoaiThaoTac { get; private set; } = string.Empty;
    public string? DoiTuongTacDong { get; private set; }
    public string MoTaChiTiet { get; private set; } = string.Empty;

    public TAI_KHOAN? TaiKhoan { get; private set; }

    public static NHAT_KY_HE_THONG AppendEntry(
        int? taiKhoanId,
        DateTime thoiDiem,
        string? diaChiIp,
        string nguonTruyCap,
        string loaiThaoTac,
        string? doiTuongTacDong,
        string moTaChiTiet)
    {
        if (string.IsNullOrWhiteSpace(loaiThaoTac))
            throw new ValidationException("Loại thao tác nhật ký không được để trống.");

        return new NHAT_KY_HE_THONG
        {
            TaiKhoanId = taiKhoanId,
            ThoiDiem = thoiDiem,
            DiaChiIP = diaChiIp,
            NguonTruyCap = string.IsNullOrWhiteSpace(nguonTruyCap) ? "LAN" : nguonTruyCap.Trim(),
            LoaiThaoTac = loaiThaoTac.Trim(),
            DoiTuongTacDong = string.IsNullOrWhiteSpace(doiTuongTacDong) ? null : doiTuongTacDong.Trim(),
            MoTaChiTiet = string.IsNullOrWhiteSpace(moTaChiTiet) ? loaiThaoTac.Trim() : moTaChiTiet.Trim()
        };
    }
}

namespace CMMS.Backend.Entities;

public class CHUYEN_MON_KTV
{
    private CHUYEN_MON_KTV() { }

    public string NhanVienId { get; private set; } = string.Empty;
    public string NhomThietBiId { get; private set; } = string.Empty;
    public string? GhiChu { get; private set; }

    public NHAN_VIEN NhanVien { get; private set; } = null!;
    public NHOM_THIET_BI NhomThietBi { get; private set; } = null!;

    public static CHUYEN_MON_KTV Create(string nhanVienId, string nhomThietBiId, string? ghiChu = null)
        => new()
        {
            NhanVienId = nhanVienId.Trim(),
            NhomThietBiId = nhomThietBiId.Trim(),
            GhiChu = string.IsNullOrWhiteSpace(ghiChu) ? null : ghiChu.Trim()
        };
}

namespace CMMS.Backend.Entities;

public class CAU_HINH_MUC_UU_TIEN
{
    internal CAU_HINH_MUC_UU_TIEN() { }

    public int MucUuTienId { get; internal set; }
    public string TenMucUuTien { get; internal set; } = string.Empty;
    public int ThuTuUuTien { get; internal set; }
    public string MaMauHienThi { get; internal set; } = string.Empty;
    public int ThoiHanPhanHoiPhut { get; internal set; }

    public static CAU_HINH_MUC_UU_TIEN Create(
        int mucUuTienId,
        string tenMucUuTien,
        int thuTuUuTien,
        string maMauHienThi,
        int thoiHanPhanHoiPhut)
        => new()
        {
            MucUuTienId = mucUuTienId,
            TenMucUuTien = tenMucUuTien.Trim(),
            ThuTuUuTien = thuTuUuTien,
            MaMauHienThi = maMauHienThi.Trim(),
            ThoiHanPhanHoiPhut = thoiHanPhanHoiPhut
        };
}

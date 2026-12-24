using CMMS.Shared.Domain.Exceptions;

namespace CMMS.Backend.Entities;

public class CAU_HINH_MUC_UU_TIEN
{
    private CAU_HINH_MUC_UU_TIEN() { }

    public int MucUuTienId { get; private set; }
    public string TenMucUuTien { get; private set; } = string.Empty;
    public int ThuTuUuTien { get; private set; }
    public string MaMauHienThi { get; private set; } = string.Empty;
    public int ThoiHanPhanHoiPhut { get; private set; }

    public static CAU_HINH_MUC_UU_TIEN Create(
        int mucUuTienId,
        string tenMucUuTien,
        int thuTuUuTien,
        string maMauHienThi,
        int thoiHanPhanHoiPhut)
    {
        var entity = new CAU_HINH_MUC_UU_TIEN
        {
            MucUuTienId = mucUuTienId,
            TenMucUuTien = tenMucUuTien?.Trim() ?? string.Empty,
            ThuTuUuTien = thuTuUuTien,
            MaMauHienThi = maMauHienThi?.Trim() ?? string.Empty,
            ThoiHanPhanHoiPhut = thoiHanPhanHoiPhut
        };
        entity.ValidateInvariants();
        return entity;
    }

    public void Update(
        string tenMucUuTien,
        int thuTuUuTien,
        string maMauHienThi,
        int thoiHanPhanHoiPhut)
    {
        TenMucUuTien = tenMucUuTien?.Trim() ?? string.Empty;
        ThuTuUuTien = thuTuUuTien;
        MaMauHienThi = maMauHienThi?.Trim() ?? string.Empty;
        ThoiHanPhanHoiPhut = thoiHanPhanHoiPhut;
        ValidateInvariants();
    }

    private void ValidateInvariants()
    {
        if (MucUuTienId <= 0)
            throw new ValidationException("Mã mức ưu tiên phải lớn hơn 0.");
        if (string.IsNullOrWhiteSpace(TenMucUuTien) || TenMucUuTien.Length > 30)
            throw new ValidationException("Tên mức ưu tiên không được để trống và tối đa 30 ký tự.");
        if (ThuTuUuTien <= 0)
            throw new ValidationException("Thứ tự ưu tiên phải lớn hơn 0.");
        if (string.IsNullOrWhiteSpace(MaMauHienThi))
            throw new ValidationException("Mã màu hiển thị không được để trống.");
        if (ThoiHanPhanHoiPhut <= 0)
            throw new ValidationException("Thời hạn phản hồi SLA (phút) phải lớn hơn 0.");
    }
}

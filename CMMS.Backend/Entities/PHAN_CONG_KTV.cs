using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Entities;

public class PHAN_CONG_KTV
{
    private PHAN_CONG_KTV() { }

    public long PhanCongId { get; private set; }
    public string LenhBaoTriId { get; private set; } = string.Empty;
    public string KyThuatVienId { get; private set; } = string.Empty;
    public string NguoiPhanCongId { get; private set; } = string.Empty;
    public DateTime ThoiDiemPhanCong { get; private set; }
    public DateTime KhungGioBatDau { get; private set; }
    public DateTime KhungGioKetThuc { get; private set; }
    public string VaiTroTrongLenh { get; private set; } = CmmsConstants.VaiTroTrongLenh.ThoChinh;
    public decimal SoGioCongThucTe { get; private set; }
    public string TrangThaiPhanCong { get; private set; } = CmmsConstants.TrangThaiPhanCong.DaGiao;

    public LENH_BAO_TRI LenhBaoTri { get; private set; } = null!;
    public NHAN_VIEN KyThuatVien { get; private set; } = null!;
    public NHAN_VIEN NguoiPhanCong { get; private set; } = null!;

    public static PHAN_CONG_KTV Create(
        string lenhBaoTriId,
        string kyThuatVienId,
        string nguoiPhanCongId,
        DateTime khungGioBatDau,
        DateTime khungGioKetThuc,
        string vaiTroTrongLenh,
        DateTime thoiDiemPhanCong)
    {
        if (khungGioKetThuc <= khungGioBatDau)
            throw new ValidationException("Khung giờ kết thúc phân công phải sau khung giờ bắt đầu.");

        return new PHAN_CONG_KTV
        {
            LenhBaoTriId = lenhBaoTriId.Trim(),
            KyThuatVienId = kyThuatVienId.Trim(),
            NguoiPhanCongId = nguoiPhanCongId.Trim(),
            ThoiDiemPhanCong = thoiDiemPhanCong,
            KhungGioBatDau = khungGioBatDau,
            KhungGioKetThuc = khungGioKetThuc,
            VaiTroTrongLenh = string.IsNullOrWhiteSpace(vaiTroTrongLenh) ? CmmsConstants.VaiTroTrongLenh.ThoChinh : vaiTroTrongLenh.Trim(),
            SoGioCongThucTe = 0m,
            TrangThaiPhanCong = CmmsConstants.TrangThaiPhanCong.DaGiao
        };
    }

    public void StartWork()
    {
        if (TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen)
            throw new InvalidStateTransitionException("Không thể bắt đầu phân công đã bị hủy điều chuyển.");
        TrangThaiPhanCong = CmmsConstants.TrangThaiPhanCong.DangLam;
    }

    public void AddWorkedHours(decimal hours)
    {
        if (hours < 0)
            throw new ValidationException("Số giờ công tích lũy không được âm.");
        SoGioCongThucTe = Math.Round(SoGioCongThucTe + hours, 2);
    }

    public void Complete(decimal? explicitTotalHours = null)
    {
        if (explicitTotalHours.HasValue)
        {
            if (explicitTotalHours.Value < 0)
                throw new ValidationException("Giờ công thực tế không được âm.");
            SoGioCongThucTe = Math.Round(explicitTotalHours.Value, 2);
        }
        TrangThaiPhanCong = CmmsConstants.TrangThaiPhanCong.HoanThanh;
    }

    public void CancelTransfer()
    {
        TrangThaiPhanCong = CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen;
    }
}

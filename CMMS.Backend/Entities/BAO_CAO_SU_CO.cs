using System.ComponentModel.DataAnnotations.Schema;
using CMMS.Shared.Domain.Exceptions;

namespace CMMS.Backend.Entities;

public class BAO_CAO_SU_CO
{
    protected BAO_CAO_SU_CO() { }

    public long BaoCaoSuCoId { get; private set; }
    public string LenhBaoTriId { get; private set; } = string.Empty;
    public string MaLoiChinhThucId { get; private set; } = string.Empty;
    public bool CoDungMay { get; private set; }
    public DateTime? ThoiDiemXayRa { get; private set; }
    public DateTime? ThoiDiemKhoiPhuc { get; private set; }
    public string MoTaHuHong { get; private set; } = string.Empty;
    public string NguyenNhanGocRe { get; private set; } = string.Empty;
    public int MucDoAnhHuongPhanTram { get; private set; } = 100;
    public string BienPhapKhacPhuc { get; private set; } = string.Empty;
    public string NguoiLapBaoCaoId { get; private set; } = string.Empty;

    [NotMapped]
    public double DowntimeHours =>
        CoDungMay && ThoiDiemXayRa.HasValue && ThoiDiemKhoiPhuc.HasValue
            ? Math.Max(0, (ThoiDiemKhoiPhuc.Value - ThoiDiemXayRa.Value).TotalHours)
            : 0;

    public LENH_BAO_TRI LenhBaoTri { get; private set; } = null!;
    public DANH_MUC_MA_LOI MaLoiChinhThuc { get; private set; } = null!;
    public NHAN_VIEN NguoiLapBaoCao { get; private set; } = null!;

    public static BAO_CAO_SU_CO Create(
        string lenhBaoTriId,
        string maLoiChinhThucId,
        bool coDungMay,
        DateTime? thoiDiemXayRa,
        DateTime? thoiDiemKhoiPhuc,
        string moTaHuHong,
        string nguyenNhanGocRe,
        int mucDoAnhHuongPhanTram,
        string bienPhapKhacPhuc,
        string nguoiLapBaoCaoId,
        long baoCaoSuCoId = 0)
    {
        var entity = new BAO_CAO_SU_CO
        {
            BaoCaoSuCoId = baoCaoSuCoId,
            LenhBaoTriId = lenhBaoTriId?.Trim() ?? string.Empty
        };
        entity.UpdateReport(
            maLoiChinhThucId,
            coDungMay,
            thoiDiemXayRa,
            thoiDiemKhoiPhuc,
            moTaHuHong,
            nguyenNhanGocRe,
            mucDoAnhHuongPhanTram,
            bienPhapKhacPhuc,
            nguoiLapBaoCaoId);
        return entity;
    }

    public void UpdateReport(
        string maLoiChinhThucId,
        bool coDungMay,
        DateTime? thoiDiemXayRa,
        DateTime? thoiDiemKhoiPhuc,
        string moTaHuHong,
        string nguyenNhanGocRe,
        int mucDoAnhHuongPhanTram,
        string bienPhapKhacPhuc,
        string nguoiLapBaoCaoId)
    {
        MaLoiChinhThucId = maLoiChinhThucId?.Trim() ?? string.Empty;
        CoDungMay = coDungMay;
        ThoiDiemXayRa = coDungMay ? thoiDiemXayRa : null;
        ThoiDiemKhoiPhuc = coDungMay ? thoiDiemKhoiPhuc : null;
        MoTaHuHong = moTaHuHong?.Trim() ?? string.Empty;
        NguyenNhanGocRe = nguyenNhanGocRe?.Trim() ?? string.Empty;
        MucDoAnhHuongPhanTram = mucDoAnhHuongPhanTram;
        BienPhapKhacPhuc = bienPhapKhacPhuc?.Trim() ?? string.Empty;
        NguoiLapBaoCaoId = nguoiLapBaoCaoId?.Trim() ?? string.Empty;
        ValidateInvariants();
    }

    public void EnsureStoppageWindow(DateTime defaultStart, DateTime defaultEnd)
    {
        if (!CoDungMay) return;
        ThoiDiemXayRa ??= defaultStart;
        if (!ThoiDiemKhoiPhuc.HasValue || ThoiDiemKhoiPhuc.Value <= ThoiDiemXayRa.Value)
            ThoiDiemKhoiPhuc = defaultEnd;
    }

    private void ValidateInvariants()
    {
        if (string.IsNullOrWhiteSpace(LenhBaoTriId))
            throw new ValidationException("Báo cáo sự cố phải gắn với một lệnh bảo trì.");
        if (string.IsNullOrWhiteSpace(MaLoiChinhThucId))
            throw new ValidationException("Bắt buộc chọn mã lỗi chính thức.");
        if (string.IsNullOrWhiteSpace(MoTaHuHong) || string.IsNullOrWhiteSpace(NguyenNhanGocRe) || string.IsNullOrWhiteSpace(BienPhapKhacPhuc))
            throw new ValidationException("Phải nhập đầy đủ mô tả hư hỏng, nguyên nhân gốc rễ và biện pháp khắc phục.");
        if (MucDoAnhHuongPhanTram is < 0 or > 100)
            throw new ValidationException("Mức độ ảnh hưởng (%) phải nằm trong khoảng 0 đến 100.");
        if (string.IsNullOrWhiteSpace(NguoiLapBaoCaoId))
            throw new ValidationException("Thiếu mã người lập báo cáo sự cố.");
        if (CoDungMay && ThoiDiemXayRa.HasValue && ThoiDiemKhoiPhuc.HasValue && ThoiDiemKhoiPhuc.Value < ThoiDiemXayRa.Value)
            throw new ValidationException("Thời điểm khôi phục vận hành không được nhỏ hơn thời điểm xảy ra sự cố.");
    }
}

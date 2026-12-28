using CMMS.Shared.Domain.Exceptions;

namespace CMMS.Backend.Entities;

public class KET_QUA_CHECKLIST
{
    private KET_QUA_CHECKLIST() { }

    public long KetQuaId { get; private set; }
    public string LenhBaoTriId { get; private set; } = string.Empty;
    public int HangMucId { get; private set; }
    public decimal? GiaTriDoThucTe { get; private set; }
    public string KetLuan { get; private set; } = string.Empty;
    public string NguoiKiemTraId { get; private set; } = string.Empty;
    public DateTime ThoiDiemKiemTra { get; private set; }
    public string? GhiChu { get; private set; }

    public LENH_BAO_TRI LenhBaoTri { get; private set; } = null!;
    public HANG_MUC_CHECKLIST HangMuc { get; private set; } = null!;
    public NHAN_VIEN NguoiKiemTra { get; private set; } = null!;

    public static KET_QUA_CHECKLIST Record(
        string lenhBaoTriId,
        int hangMucId,
        decimal? giaTriDoThucTe,
        string ketLuan,
        string nguoiKiemTraId,
        DateTime thoiDiemKiemTra,
        string? ghiChu = null)
    {
        if (string.IsNullOrWhiteSpace(lenhBaoTriId) || string.IsNullOrWhiteSpace(ketLuan))
            throw new ValidationException("Thông tin kết quả kiểm tra checklist không hợp lệ.");

        return new KET_QUA_CHECKLIST
        {
            LenhBaoTriId = lenhBaoTriId.Trim(),
            HangMucId = hangMucId,
            GiaTriDoThucTe = giaTriDoThucTe,
            KetLuan = ketLuan.Trim(),
            NguoiKiemTraId = nguoiKiemTraId.Trim(),
            ThoiDiemKiemTra = thoiDiemKiemTra,
            GhiChu = string.IsNullOrWhiteSpace(ghiChu) ? null : ghiChu.Trim()
        };
    }
}

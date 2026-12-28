using System.ComponentModel.DataAnnotations.Schema;
using CMMS.Shared.Domain.Exceptions;

namespace CMMS.Backend.Entities;

public class PHU_TUNG
{
    protected PHU_TUNG() { }

    public string PhuTungId { get; private set; } = string.Empty;
    public string TenPhuTung { get; private set; } = string.Empty;
    public string LoaiPhuTung { get; private set; } = string.Empty;
    public string QuyCach { get; private set; } = string.Empty;
    public string DonViTinh { get; private set; } = string.Empty;
    public decimal SoLuongTonHienCo { get; private set; }
    public decimal SoLuongDangDuTru { get; private set; }
    public decimal MucTonToiThieu { get; private set; }
    public string? MoTa { get; private set; }

    [NotMapped]
    public decimal TonKhoKhaDung => SoLuongTonHienCo - SoLuongDangDuTru;

    [NotMapped]
    public bool IsDuoiMucToiThieu => SoLuongTonHienCo <= MucTonToiThieu;

    private readonly List<DINH_MUC_LINH_KIEN> _dinhMucLinhKiens = [];
    private readonly List<CHI_TIET_CAP_NHAT_TON_KHO> _chiTietCapNhatTonKhos = [];
    private readonly List<CHI_TIET_PHIEU_XUAT> _chiTietPhieuXuats = [];

    public IReadOnlyCollection<DINH_MUC_LINH_KIEN> DinhMucLinhKiens => _dinhMucLinhKiens.AsReadOnly();
    public IReadOnlyCollection<CHI_TIET_CAP_NHAT_TON_KHO> ChiTietCapNhatTonKhos => _chiTietCapNhatTonKhos.AsReadOnly();
    public IReadOnlyCollection<CHI_TIET_PHIEU_XUAT> ChiTietPhieuXuats => _chiTietPhieuXuats.AsReadOnly();

    public static PHU_TUNG Create(
        string phuTungId,
        string tenPhuTung,
        string loaiPhuTung,
        string quyCach,
        string donViTinh,
        decimal soLuongTonHienCo,
        decimal mucTonToiThieu,
        string? moTa = null,
        decimal soLuongDangDuTru = 0)
    {
        var entity = new PHU_TUNG
        {
            PhuTungId = phuTungId?.Trim() ?? string.Empty,
            TenPhuTung = tenPhuTung?.Trim() ?? string.Empty,
            LoaiPhuTung = loaiPhuTung?.Trim() ?? string.Empty,
            QuyCach = quyCach?.Trim() ?? string.Empty,
            DonViTinh = donViTinh?.Trim() ?? string.Empty,
            SoLuongTonHienCo = soLuongTonHienCo,
            SoLuongDangDuTru = soLuongDangDuTru,
            MucTonToiThieu = mucTonToiThieu,
            MoTa = string.IsNullOrWhiteSpace(moTa) ? null : moTa.Trim()
        };
        entity.ValidateInvariants();
        return entity;
    }

    public void UpdateInfo(
        string tenPhuTung,
        string loaiPhuTung,
        string quyCach,
        string donViTinh,
        decimal mucTonToiThieu,
        string? moTa)
    {
        TenPhuTung = tenPhuTung?.Trim() ?? string.Empty;
        LoaiPhuTung = loaiPhuTung?.Trim() ?? string.Empty;
        QuyCach = quyCach?.Trim() ?? string.Empty;
        DonViTinh = donViTinh?.Trim() ?? string.Empty;
        MucTonToiThieu = mucTonToiThieu;
        MoTa = string.IsNullOrWhiteSpace(moTa) ? null : moTa.Trim();
        ValidateMetadataInvariants();
    }

    public void Reserve(decimal quantity, bool allowBackorder = false)
    {
        if (quantity <= 0)
            throw new ValidationException("Số lượng giữ chỗ dự trù phải lớn hơn 0.");
        if (!allowBackorder && quantity > TonKhoKhaDung)
            throw new BusinessRuleException($"Không đủ tồn khả dụng cho '{TenPhuTung}' (Khả dụng: {TonKhoKhaDung}, Yêu cầu giữ chỗ: {quantity}).");

        SoLuongDangDuTru += quantity;
    }

    public void ReleaseReservation(decimal quantity, bool clampToZero = false)
    {
        if (quantity < 0)
            throw new ValidationException("Số lượng giải phóng giữ chỗ không được âm.");
        if (!clampToZero && quantity > SoLuongDangDuTru)
            throw new BusinessRuleException($"Không thể giải phóng quá số lượng đang giữ chỗ ({SoLuongDangDuTru}).");

        SoLuongDangDuTru = Math.Max(0, SoLuongDangDuTru - quantity);
    }

    public void Consume(decimal actualUsed, decimal reservedToRelease, bool allowBelowReserved = false)
    {
        if (actualUsed < 0 || reservedToRelease < 0)
            throw new ValidationException("Số lượng xuất dùng và số lượng dự trù giải phóng không được âm.");
        if (reservedToRelease > SoLuongDangDuTru)
            throw new BusinessRuleException(
                $"Không thể giải phóng quá số lượng đang giữ chỗ cho '{TenPhuTung}' (Đang giữ chỗ: {SoLuongDangDuTru}, Yêu cầu giải phóng: {reservedToRelease}).");
        if (SoLuongTonHienCo < actualUsed)
            throw new BusinessRuleException($"Không đủ tồn kho thực tế cho '{TenPhuTung}' (Hiện có: {SoLuongTonHienCo}, Cần xuất: {actualUsed}).");

        var newTon = SoLuongTonHienCo - actualUsed;
        var newDuTru = SoLuongDangDuTru - reservedToRelease;
        if (!allowBelowReserved && newDuTru > newTon)
            throw new BusinessRuleException(
                $"Xuất dùng {actualUsed} cho '{TenPhuTung}' sẽ làm tồn kho còn lại ({newTon}) thấp hơn số lượng đang giữ chỗ ({newDuTru}).");

        SoLuongTonHienCo = newTon;
        SoLuongDangDuTru = newDuTru;
    }

    public void AdjustStock(decimal delta, bool allowBelowReserved = false)
    {
        var newTon = SoLuongTonHienCo + delta;
        if (newTon < 0)
            throw new BusinessRuleException($"Phụ tùng '{TenPhuTung}' không thể điều chỉnh làm tồn kho bị âm.");
        if (!allowBelowReserved && delta < 0 && newTon < SoLuongDangDuTru)
            throw new BusinessRuleException(
                $"Phụ tùng '{TenPhuTung}' không thể điều chỉnh tồn kho ({newTon}) thấp hơn số lượng đang giữ chỗ ({SoLuongDangDuTru}).");

        SoLuongTonHienCo = newTon;
    }

    internal void ResetStockForTest(decimal tonHienCo, decimal dangDuTru)
    {
        if (tonHienCo < 0 || dangDuTru < 0)
            throw new ValidationException("Tồn kho và dự trù không được âm.");
        SoLuongTonHienCo = tonHienCo;
        SoLuongDangDuTru = dangDuTru;
    }

    private void ValidateMetadataInvariants()
    {
        if (string.IsNullOrWhiteSpace(PhuTungId))
            throw new ValidationException("Mã phụ tùng không được để trống.");
        if (string.IsNullOrWhiteSpace(TenPhuTung) || string.IsNullOrWhiteSpace(QuyCach) || string.IsNullOrWhiteSpace(DonViTinh))
            throw new ValidationException("Tên, quy cách và đơn vị tính phụ tùng không được để trống.");
        if (string.IsNullOrWhiteSpace(LoaiPhuTung))
            throw new ValidationException("Loại phụ tùng không được để trống.");
        if (SoLuongTonHienCo < 0 || SoLuongDangDuTru < 0 || MucTonToiThieu < 0)
            throw new ValidationException("Số lượng tồn, dự trù và mức tồn tối thiểu không được âm.");
    }

    private void ValidateInvariants()
    {
        ValidateMetadataInvariants();
        if (SoLuongDangDuTru > SoLuongTonHienCo)
            throw new BusinessRuleException(
                $"Phụ tùng '{TenPhuTung}' không thể có số lượng đang giữ chỗ ({SoLuongDangDuTru}) lớn hơn tồn kho hiện có ({SoLuongTonHienCo}).");
    }
}

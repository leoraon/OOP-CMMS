using CMMS.Shared.Domain.Exceptions;

namespace CMMS.Backend.Entities;

public class DINH_MUC_LINH_KIEN
{
    protected DINH_MUC_LINH_KIEN() { }

    public long DinhMucId { get; private set; }
    public string ThietBiId { get; private set; } = string.Empty;
    public string PhuTungId { get; private set; } = string.Empty;
    public decimal SoLuongDinhMuc { get; private set; } = 1.00m;
    public bool ThayTheDinhKy { get; private set; }
    public string? ViTriLapDat { get; private set; }

    public THIET_BI ThietBi { get; private set; } = null!;
    public PHU_TUNG PhuTung { get; private set; } = null!;

    public static DINH_MUC_LINH_KIEN Create(
        string thietBiId,
        string phuTungId,
        decimal soLuongDinhMuc,
        bool thayTheDinhKy,
        string? viTriLapDat)
    {
        var entity = new DINH_MUC_LINH_KIEN
        {
            ThietBiId = thietBiId?.Trim() ?? string.Empty,
            PhuTungId = phuTungId?.Trim() ?? string.Empty,
            SoLuongDinhMuc = soLuongDinhMuc,
            ThayTheDinhKy = thayTheDinhKy,
            ViTriLapDat = string.IsNullOrWhiteSpace(viTriLapDat) ? null : viTriLapDat.Trim()
        };
        entity.ValidateInvariants();
        return entity;
    }

    public void Update(decimal soLuongDinhMuc, bool thayTheDinhKy, string? viTriLapDat)
    {
        SoLuongDinhMuc = soLuongDinhMuc;
        ThayTheDinhKy = thayTheDinhKy;
        ViTriLapDat = string.IsNullOrWhiteSpace(viTriLapDat) ? null : viTriLapDat.Trim();
        ValidateInvariants();
    }

    private void ValidateInvariants()
    {
        if (string.IsNullOrWhiteSpace(ThietBiId))
            throw new ValidationException("Mã thiết bị trong định mức linh kiện không được để trống.");
        if (string.IsNullOrWhiteSpace(PhuTungId))
            throw new ValidationException("Mã phụ tùng trong định mức linh kiện không được để trống.");
        if (SoLuongDinhMuc <= 0)
            throw new ValidationException("Số lượng định mức linh kiện phải lớn hơn 0.");
    }
}

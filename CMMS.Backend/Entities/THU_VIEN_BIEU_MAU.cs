using CMMS.Shared.Domain.Exceptions;

namespace CMMS.Backend.Entities;

public class THU_VIEN_BIEU_MAU
{
    private THU_VIEN_BIEU_MAU() { }

    public string BieuMauId { get; private set; } = string.Empty;
    public string TenBieuMau { get; private set; } = string.Empty;
    public string LoaiBieuMau { get; private set; } = string.Empty;
    public string DinhDangTep { get; private set; } = string.Empty;
    public string DuongDanTep { get; private set; } = string.Empty;
    public string? MoTa { get; private set; }

    public static THU_VIEN_BIEU_MAU Create(
        string bieuMauId,
        string tenBieuMau,
        string loaiBieuMau,
        string dinhDangTep,
        string duongDanTep,
        string? moTa = null)
    {
        if (string.IsNullOrWhiteSpace(bieuMauId) || string.IsNullOrWhiteSpace(tenBieuMau))
            throw new ValidationException("Mã biểu mẫu và tên biểu mẫu không được để trống.");

        return new THU_VIEN_BIEU_MAU
        {
            BieuMauId = bieuMauId.Trim(),
            TenBieuMau = tenBieuMau.Trim(),
            LoaiBieuMau = loaiBieuMau.Trim(),
            DinhDangTep = dinhDangTep.Trim().ToUpperInvariant(),
            DuongDanTep = duongDanTep.Trim(),
            MoTa = string.IsNullOrWhiteSpace(moTa) ? null : moTa.Trim()
        };
    }

    public void UpdateFileMetadata(string tenBieuMau, string dinhDangTep, string duongDanTep, string? moTa)
    {
        if (string.IsNullOrWhiteSpace(tenBieuMau) || string.IsNullOrWhiteSpace(duongDanTep))
            throw new ValidationException("Tên và đường dẫn tệp biểu mẫu không được để trống.");

        TenBieuMau = tenBieuMau.Trim();
        DinhDangTep = dinhDangTep.Trim().ToUpperInvariant();
        DuongDanTep = duongDanTep.Trim();
        MoTa = string.IsNullOrWhiteSpace(moTa) ? null : moTa.Trim();
    }
}

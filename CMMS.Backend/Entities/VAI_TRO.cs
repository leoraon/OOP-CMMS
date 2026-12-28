using CMMS.Shared.Domain.Exceptions;

namespace CMMS.Backend.Entities;

public class VAI_TRO
{
    private readonly List<VAI_TRO_QUYEN> _vaiTroQuyens = [];
    private readonly List<TAI_KHOAN> _taiKhoans = [];

    private VAI_TRO() { }

    public int VaiTroId { get; private set; }
    public string TenVaiTro { get; private set; } = string.Empty;
    public string? MoTa { get; private set; }

    public IReadOnlyCollection<VAI_TRO_QUYEN> VAI_TRO_QUYEN => _vaiTroQuyens.AsReadOnly();
    public IReadOnlyCollection<TAI_KHOAN> TAI_KHOAN => _taiKhoans.AsReadOnly();

    public static VAI_TRO Create(int vaiTroId, string tenVaiTro, string? moTa = null)
    {
        if (vaiTroId <= 0)
            throw new ValidationException("Mã vai trò phải lớn hơn 0.");
        if (string.IsNullOrWhiteSpace(tenVaiTro))
            throw new ValidationException("Tên vai trò không được để trống.");

        return new VAI_TRO
        {
            VaiTroId = vaiTroId,
            TenVaiTro = tenVaiTro.Trim(),
            MoTa = string.IsNullOrWhiteSpace(moTa) ? null : moTa.Trim()
        };
    }

    public void UpdateInfo(string tenVaiTro, string? moTa)
    {
        if (string.IsNullOrWhiteSpace(tenVaiTro))
            throw new ValidationException("Tên vai trò không được để trống.");

        TenVaiTro = tenVaiTro.Trim();
        MoTa = string.IsNullOrWhiteSpace(moTa) ? null : moTa.Trim();
    }
}

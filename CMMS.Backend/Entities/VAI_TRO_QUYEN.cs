namespace CMMS.Backend.Entities;

public class VAI_TRO_QUYEN
{
    private VAI_TRO_QUYEN() { }

    public int VaiTroId { get; private set; }
    public string MaQuyen { get; private set; } = string.Empty;

    public VAI_TRO VaiTro { get; private set; } = null!;

    public static VAI_TRO_QUYEN Create(int vaiTroId, string maQuyen)
        => new() { VaiTroId = vaiTroId, MaQuyen = maQuyen.Trim() };
}

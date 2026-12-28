using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Entities;

public class MAU_CHECKLIST
{
    private readonly List<HANG_MUC_CHECKLIST> _hangMucs = [];
    private readonly List<KE_HOACH_BAO_TRI> _keHoachs = [];

    private MAU_CHECKLIST() { }

    public string MauChecklistId { get; private set; } = string.Empty;
    public string TenMau { get; private set; } = string.Empty;
    public string NhomThietBiId { get; private set; } = string.Empty;
    public string? MoTaTieuChuan { get; private set; }
    public string TrangThaiHieuLuc { get; private set; } = CmmsConstants.TrangThaiHieuLuc.DangApDung;

    public NHOM_THIET_BI NhomThietBi { get; private set; } = null!;
    public IReadOnlyCollection<HANG_MUC_CHECKLIST> HangMucs => _hangMucs.AsReadOnly();
    public IReadOnlyCollection<KE_HOACH_BAO_TRI> KeHoachs => _keHoachs.AsReadOnly();

    public static MAU_CHECKLIST Create(
        string mauChecklistId,
        string tenMau,
        string nhomThietBiId,
        string? moTaTieuChuan,
        IEnumerable<HANG_MUC_CHECKLIST>? initialItems = null,
        string trangThai = CmmsConstants.TrangThaiHieuLuc.DangApDung)
    {
        if (string.IsNullOrWhiteSpace(mauChecklistId) || string.IsNullOrWhiteSpace(tenMau))
            throw new ValidationException("Mã và tên mẫu checklist không được để trống.");

        var entity = new MAU_CHECKLIST
        {
            MauChecklistId = mauChecklistId.Trim(),
            TenMau = tenMau.Trim(),
            NhomThietBiId = nhomThietBiId.Trim(),
            MoTaTieuChuan = string.IsNullOrWhiteSpace(moTaTieuChuan) ? null : moTaTieuChuan.Trim(),
            TrangThaiHieuLuc = trangThai
        };

        if (initialItems != null)
        {
            foreach (var item in initialItems)
                entity._hangMucs.Add(item);
        }

        return entity;
    }

    public void UpdateHeader(string tenMau, string nhomThietBiId, string? moTaTieuChuan)
    {
        if (string.IsNullOrWhiteSpace(tenMau) || string.IsNullOrWhiteSpace(nhomThietBiId))
            throw new ValidationException("Tên mẫu checklist và nhóm thiết bị không được để trống.");

        TenMau = tenMau.Trim();
        NhomThietBiId = nhomThietBiId.Trim();
        MoTaTieuChuan = string.IsNullOrWhiteSpace(moTaTieuChuan) ? null : moTaTieuChuan.Trim();
    }

    public void SetItems(IEnumerable<HANG_MUC_CHECKLIST> items)
    {
        _hangMucs.Clear();
        _hangMucs.AddRange(items);
    }

    public void ToggleStatus()
    {
        TrangThaiHieuLuc = TrangThaiHieuLuc == CmmsConstants.TrangThaiHieuLuc.DangApDung
            ? CmmsConstants.TrangThaiHieuLuc.NgungApDung
            : CmmsConstants.TrangThaiHieuLuc.DangApDung;
    }
}

using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Entities;

public class HANG_MUC_CHECKLIST
{
    private readonly List<KET_QUA_CHECKLIST> _ketQuas = [];

    private HANG_MUC_CHECKLIST() { }

    public int HangMucId { get; private set; }
    public string MauChecklistId { get; private set; } = string.Empty;
    public string NhomBoPhan { get; private set; } = string.Empty;
    public string NoiDungCongViec { get; private set; } = string.Empty;
    public string KieuKetQua { get; private set; } = string.Empty;
    public string TieuChuanYeuCau { get; private set; } = string.Empty;
    public decimal? GiaTriMin { get; private set; }
    public decimal? GiaTriMax { get; private set; }
    public string? DonViDo { get; private set; }
    public int ThuTuThucHien { get; private set; } = 1;

    public MAU_CHECKLIST MauChecklist { get; private set; } = null!;
    public IReadOnlyCollection<KET_QUA_CHECKLIST> KetQuas => _ketQuas.AsReadOnly();

    public static HANG_MUC_CHECKLIST Create(
        string mauChecklistId,
        string nhomBoPhan,
        string noiDungCongViec,
        string kieuKetQua,
        string tieuChuanYeuCau,
        decimal? giaTriMin,
        decimal? giaTriMax,
        string? donViDo,
        int thuTuThucHien)
    {
        if (string.IsNullOrWhiteSpace(nhomBoPhan) || string.IsNullOrWhiteSpace(noiDungCongViec))
            throw new ValidationException("Nhóm bộ phận và nội dung hạng mục checklist không được để trống.");

        if (kieuKetQua == CmmsConstants.KieuKetQua.NhapSoDo && giaTriMin.HasValue && giaTriMax.HasValue && giaTriMin > giaTriMax)
            throw new ValidationException($"Hạng mục '{noiDungCongViec}': giá trị Min không được lớn hơn Max.");

        return new HANG_MUC_CHECKLIST
        {
            MauChecklistId = mauChecklistId,
            NhomBoPhan = nhomBoPhan.Trim(),
            NoiDungCongViec = noiDungCongViec.Trim(),
            KieuKetQua = kieuKetQua,
            TieuChuanYeuCau = tieuChuanYeuCau.Trim(),
            GiaTriMin = giaTriMin,
            GiaTriMax = giaTriMax,
            DonViDo = string.IsNullOrWhiteSpace(donViDo) ? null : donViDo.Trim(),
            ThuTuThucHien = thuTuThucHien > 0 ? thuTuThucHien : 1
        };
    }

    public bool IsValueWithinThreshold(decimal measuredValue)
    {
        if (GiaTriMin.HasValue && measuredValue < GiaTriMin.Value) return false;
        if (GiaTriMax.HasValue && measuredValue > GiaTriMax.Value) return false;
        return true;
    }
}

using CMMS.Shared.Domain.Abstractions;
using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Entities;

public class KE_HOACH_BAO_TRI : CmmsDocumentBase
{
    private readonly List<LENH_BAO_TRI> _lenhBaoTris = [];

    private KE_HOACH_BAO_TRI() { }

    public string KeHoachId { get; private set; } = string.Empty;
    public string TenKeHoach { get; private set; } = string.Empty;
    public string ThietBiId { get; private set; } = string.Empty;
    public string MauChecklistId { get; private set; } = string.Empty;
    public string DonViChuKy { get; private set; } = string.Empty;
    public int GiaTriChuKy { get; private set; }
    public int SoNgaySinhLenhTruoc { get; private set; } = 3;
    public int ThoiGianDuKienPhut { get; private set; } = 60;
    public DateOnly NgayBatDauApDung { get; private set; }
    public DateOnly? NgayHoanThanhGanNhat { get; private set; }
    public DateOnly NgayDenHanTiepTheo { get; private set; }
    public string TrangThaiKeHoach { get; internal set; } = CmmsConstants.TrangThaiKeHoach.DangApDung;
    public string? MoTa { get; private set; }

    public THIET_BI ThietBi { get; private set; } = null!;
    public MAU_CHECKLIST MauChecklist { get; private set; } = null!;
    public IReadOnlyCollection<LENH_BAO_TRI> LenhBaoTris => _lenhBaoTris.AsReadOnly();

    public override string DocumentCode
    {
        get => KeHoachId;
        protected set => KeHoachId = value;
    }

    public override string Status
    {
        get => TrangThaiKeHoach;
        protected set => TrangThaiKeHoach = value;
    }

    public override DateTime CreatedAt
    {
        get => NgayBatDauApDung.ToDateTime(TimeOnly.MinValue);
        protected set => NgayBatDauApDung = DateOnly.FromDateTime(value);
    }

    public static KE_HOACH_BAO_TRI Create(
        string keHoachId,
        string tenKeHoach,
        string thietBiId,
        string mauChecklistId,
        string donViChuKy,
        int giaTriChuKy,
        int soNgaySinhLenhTruoc,
        int thoiGianDuKienPhut,
        DateOnly ngayBatDauApDung,
        DateOnly ngayDenHanTiepTheo,
        string? moTa,
        string trangThai = CmmsConstants.TrangThaiKeHoach.DangApDung)
    {
        var plan = new KE_HOACH_BAO_TRI
        {
            KeHoachId = keHoachId.Trim(),
            TenKeHoach = tenKeHoach.Trim(),
            ThietBiId = thietBiId.Trim(),
            MauChecklistId = mauChecklistId.Trim(),
            DonViChuKy = donViChuKy.Trim(),
            GiaTriChuKy = giaTriChuKy,
            SoNgaySinhLenhTruoc = soNgaySinhLenhTruoc,
            ThoiGianDuKienPhut = thoiGianDuKienPhut,
            NgayBatDauApDung = ngayBatDauApDung,
            NgayDenHanTiepTheo = ngayDenHanTiepTheo,
            TrangThaiKeHoach = trangThai,
            MoTa = string.IsNullOrWhiteSpace(moTa) ? null : moTa.Trim()
        };
        plan.ValidateBeforeSubmit();
        return plan;
    }

    public void UpdateSchedule(
        string tenKeHoach,
        string mauChecklistId,
        string donViChuKy,
        int giaTriChuKy,
        int soNgaySinhLenhTruoc,
        int thoiGianDuKienPhut,
        DateOnly ngayDenHanTiepTheo,
        string? moTa,
        DateOnly? ngayBatDauApDung = null)
    {
        TenKeHoach = tenKeHoach.Trim();
        MauChecklistId = mauChecklistId.Trim();
        DonViChuKy = donViChuKy.Trim();
        GiaTriChuKy = giaTriChuKy;
        SoNgaySinhLenhTruoc = soNgaySinhLenhTruoc;
        ThoiGianDuKienPhut = thoiGianDuKienPhut;
        if (ngayBatDauApDung.HasValue)
            NgayBatDauApDung = ngayBatDauApDung.Value;
        NgayDenHanTiepTheo = ngayDenHanTiepTheo;
        MoTa = string.IsNullOrWhiteSpace(moTa) ? null : moTa.Trim();
        ValidateBeforeSubmit();
    }

    public void ChangeStatus(string newStatus)
    {
        if (newStatus != CmmsConstants.TrangThaiKeHoach.DangApDung
            && newStatus != CmmsConstants.TrangThaiKeHoach.TamDung
            && newStatus != CmmsConstants.TrangThaiKeHoach.NgungApDung)
        {
            throw new ValidationException($"Trạng thái kế hoạch '{newStatus}' không hợp lệ.");
        }
        TrangThaiKeHoach = newStatus;
    }

    public void Deactivate() => TrangThaiKeHoach = CmmsConstants.TrangThaiKeHoach.NgungApDung;

    public void RecordWorkOrderClosed(DateOnly completedDate, DateOnly nextDueDate)
    {
        NgayHoanThanhGanNhat = completedDate;
        NgayDenHanTiepTheo = nextDueDate;
    }

    public override void ValidateBeforeSubmit()
    {
        if (string.IsNullOrWhiteSpace(KeHoachId))
            throw new ValidationException("Mã kế hoạch PM không được để trống.");
        if (string.IsNullOrWhiteSpace(TenKeHoach))
            throw new ValidationException("Tên kế hoạch PM không được để trống.");
        if (GiaTriChuKy <= 0)
            throw new ValidationException("Giá trị chu kỳ phải lớn hơn 0.");
        if (ThoiGianDuKienPhut <= 0)
            throw new ValidationException("Thời gian dự kiến thực hiện (phút) phải lớn hơn 0.");
    }

    public override string GetAuditLabel() => $"KeHoachPM:{KeHoachId} ({ThietBiId}|{TrangThaiKeHoach})";
}

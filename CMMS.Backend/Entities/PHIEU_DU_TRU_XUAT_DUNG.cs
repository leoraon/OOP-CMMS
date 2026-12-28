using CMMS.Shared.Domain.Abstractions;
using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Entities;

public class PHIEU_DU_TRU_XUAT_DUNG : CmmsDocumentBase
{
    protected PHIEU_DU_TRU_XUAT_DUNG() { }

    public string PhieuXuatId { get; private set; } = string.Empty;
    public string LenhBaoTriId { get; private set; } = string.Empty;
    public string NguoiLapDuTruId { get; private set; } = string.Empty;
    public DateTime ThoiDiemLap { get; private set; }
    public string? NguoiKhaiBaoId { get; private set; }
    public DateTime? ThoiDiemKhaiBao { get; private set; }
    public string? NguoiDuyetVuotId { get; private set; }
    public DateTime? ThoiDiemDuyetVuot { get; private set; }
    public string? NguoiXacNhanXuatId { get; private set; }
    public DateTime? ThoiDiemXacNhan { get; private set; }
    public string TrangThaiPhieu { get; private set; } = CmmsConstants.TrangThaiPhieuXuat.DangDuTru;
    public string? GhiChu { get; private set; }

    private readonly List<CHI_TIET_PHIEU_XUAT> _chiTiets = [];

    public LENH_BAO_TRI LenhBaoTri { get; private set; } = null!;
    public NHAN_VIEN NguoiLapDuTru { get; private set; } = null!;
    public NHAN_VIEN? NguoiKhaiBao { get; private set; }
    public NHAN_VIEN? NguoiDuyetVuot { get; private set; }
    public NHAN_VIEN? NguoiXacNhanXuat { get; private set; }
    public IReadOnlyCollection<CHI_TIET_PHIEU_XUAT> ChiTiets => _chiTiets.AsReadOnly();

    public override string DocumentCode
    {
        get => PhieuXuatId;
        protected set => PhieuXuatId = value;
    }

    public override string Status
    {
        get => TrangThaiPhieu;
        protected set => TrangThaiPhieu = value;
    }

    public override DateTime CreatedAt
    {
        get => ThoiDiemLap;
        protected set => ThoiDiemLap = value;
    }

    public static PHIEU_DU_TRU_XUAT_DUNG Create(
        string phieuXuatId,
        string lenhBaoTriId,
        string nguoiLapDuTruId,
        DateTime thoiDiemLap,
        string? ghiChu,
        IEnumerable<CHI_TIET_PHIEU_XUAT>? chiTiets = null)
    {
        var entity = new PHIEU_DU_TRU_XUAT_DUNG
        {
            PhieuXuatId = phieuXuatId?.Trim() ?? string.Empty,
            LenhBaoTriId = lenhBaoTriId?.Trim() ?? string.Empty,
            NguoiLapDuTruId = nguoiLapDuTruId?.Trim() ?? string.Empty,
            ThoiDiemLap = thoiDiemLap,
            TrangThaiPhieu = CmmsConstants.TrangThaiPhieuXuat.DangDuTru,
            GhiChu = string.IsNullOrWhiteSpace(ghiChu) ? null : ghiChu.Trim()
        };
        if (chiTiets != null)
            entity._chiTiets.AddRange(chiTiets);
        entity.ValidateBeforeSubmit();
        return entity;
    }

    public void SubmitActualUsage(string nguoiKhaiBaoId, DateTime thoiDiemKhaiBao, bool vuotDuTru)
    {
        if (TrangThaiPhieu is not (CmmsConstants.TrangThaiPhieuXuat.DangDuTru or CmmsConstants.TrangThaiPhieuXuat.DaKhaiBaoThucDung))
            throw new InvalidStateTransitionException($"Không thể khai báo thực dùng khi phiếu ở trạng thái '{TrangThaiPhieu}'.");
        if (string.IsNullOrWhiteSpace(nguoiKhaiBaoId))
            throw new ValidationException("Thiếu mã kỹ thuật viên khai báo thực dùng.");

        NguoiKhaiBaoId = nguoiKhaiBaoId.Trim();
        ThoiDiemKhaiBao = thoiDiemKhaiBao;
        TrangThaiPhieu = vuotDuTru
            ? CmmsConstants.TrangThaiPhieuXuat.ChoDuyetVuotDuTru
            : CmmsConstants.TrangThaiPhieuXuat.DaKhaiBaoThucDung;
    }

    public void ApproveOverReserve(string nguoiDuyetVuotId, DateTime thoiDiemDuyetVuot)
    {
        if (TrangThaiPhieu != CmmsConstants.TrangThaiPhieuXuat.ChoDuyetVuotDuTru)
            throw new InvalidStateTransitionException("Phiếu không ở trạng thái chờ duyệt vượt dự trù.");
        if (string.IsNullOrWhiteSpace(nguoiDuyetVuotId))
            throw new ValidationException("Thiếu mã người duyệt vượt dự trù.");

        NguoiDuyetVuotId = nguoiDuyetVuotId.Trim();
        ThoiDiemDuyetVuot = thoiDiemDuyetVuot;
        TrangThaiPhieu = CmmsConstants.TrangThaiPhieuXuat.DaKhaiBaoThucDung;
    }

    public void RejectOverReserve(string nguoiDuyetVuotId, DateTime thoiDiemDuyetVuot, string lyDo)
    {
        if (TrangThaiPhieu != CmmsConstants.TrangThaiPhieuXuat.ChoDuyetVuotDuTru)
            throw new InvalidStateTransitionException("Phiếu không ở trạng thái chờ duyệt vượt dự trù.");
        if (string.IsNullOrWhiteSpace(nguoiDuyetVuotId))
            throw new ValidationException("Thiếu mã người từ chối vượt dự trù.");
        if (string.IsNullOrWhiteSpace(lyDo))
            throw new ValidationException("Bắt buộc nhập lý do khi từ chối duyệt vượt dự trù.");

        foreach (var ct in ChiTiets)
            ct.SoLuongThucDung = null;

        NguoiDuyetVuotId = nguoiDuyetVuotId.Trim();
        ThoiDiemDuyetVuot = thoiDiemDuyetVuot;
        TrangThaiPhieu = CmmsConstants.TrangThaiPhieuXuat.DangDuTru;
        AppendNote($"[Từ chối vượt dự trù]: {lyDo.Trim()}");
    }

    public void ConfirmDeductStock(string nguoiXacNhanXuatId, DateTime thoiDiemXacNhan)
    {
        if (TrangThaiPhieu != CmmsConstants.TrangThaiPhieuXuat.DaKhaiBaoThucDung)
            throw new InvalidStateTransitionException("Chỉ được xác nhận xuất trừ tồn khi phiếu ở trạng thái DaKhaiBaoThucDung.");
        if (string.IsNullOrWhiteSpace(nguoiXacNhanXuatId))
            throw new ValidationException("Thiếu mã người xác nhận xuất kho.");

        NguoiXacNhanXuatId = nguoiXacNhanXuatId.Trim();
        ThoiDiemXacNhan = thoiDiemXacNhan;
        TrangThaiPhieu = CmmsConstants.TrangThaiPhieuXuat.DaXacNhanTruTon;
    }

    public void Cancel(string? lyDo = null)
    {
        if (TrangThaiPhieu is CmmsConstants.TrangThaiPhieuXuat.DaXacNhanTruTon or CmmsConstants.TrangThaiPhieuXuat.DaHuy)
            throw new InvalidStateTransitionException("Không thể hủy phiếu đã xác nhận trừ tồn hoặc đã hủy.");

        TrangThaiPhieu = CmmsConstants.TrangThaiPhieuXuat.DaHuy;
        if (!string.IsNullOrWhiteSpace(lyDo))
            AppendNote(lyDo.Trim());
    }

    internal void ForceStateForAuditSeed(
        string trangThai,
        string? nguoiKhaiBaoId = null,
        DateTime? thoiDiemKhaiBao = null,
        string? nguoiXacNhanXuatId = null,
        DateTime? thoiDiemXacNhan = null)
    {
        TrangThaiPhieu = trangThai;
        if (nguoiKhaiBaoId != null) NguoiKhaiBaoId = nguoiKhaiBaoId;
        if (thoiDiemKhaiBao.HasValue) ThoiDiemKhaiBao = thoiDiemKhaiBao;
        if (nguoiXacNhanXuatId != null) NguoiXacNhanXuatId = nguoiXacNhanXuatId;
        if (thoiDiemXacNhan.HasValue) ThoiDiemXacNhan = thoiDiemXacNhan;
    }

    private void AppendNote(string note)
    {
        GhiChu = string.IsNullOrWhiteSpace(GhiChu) ? note : $"{GhiChu} | {note}";
    }

    public override void ValidateBeforeSubmit()
    {
        if (string.IsNullOrWhiteSpace(PhieuXuatId))
            throw new ValidationException("Mã phiếu dự trù xuất dùng không được để trống.");
        if (string.IsNullOrWhiteSpace(LenhBaoTriId))
            throw new ValidationException("Phiếu dự trù phải gắn với một lệnh bảo trì.");
        if (string.IsNullOrWhiteSpace(NguoiLapDuTruId))
            throw new ValidationException("Thiếu mã người lập phiếu dự trù.");
    }

    public override string GetAuditLabel()
        => $"PHIEU_DU_TRU_XUAT_DUNG:{PhieuXuatId} [{TrangThaiPhieu}] WO={LenhBaoTriId}";
}

using CMMS.Shared.Domain.Abstractions;
using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Entities;

public class PHIEU_CAP_NHAT_TON_KHO : CmmsDocumentBase
{
    protected PHIEU_CAP_NHAT_TON_KHO() { }

    public string PhieuCapNhatId { get; private set; } = string.Empty;
    public string LoaiCapNhat { get; private set; } = string.Empty;
    public string? MaPhieuKhoNgoai { get; private set; }
    public DateTime ThoiDiemLap { get; private set; }
    public string NguoiLapId { get; private set; } = string.Empty;
    public string? NguoiXacNhanId { get; private set; }
    public DateTime? ThoiDiemXacNhan { get; private set; }
    public string TrangThaiPhieu { get; private set; } = CmmsConstants.TrangThaiCapNhatKho.ChoXacNhan;
    public string? GhiChu { get; private set; }

    private readonly List<CHI_TIET_CAP_NHAT_TON_KHO> _chiTiets = [];

    public NHAN_VIEN NguoiLap { get; private set; } = null!;
    public NHAN_VIEN? NguoiXacNhan { get; private set; }
    public IReadOnlyCollection<CHI_TIET_CAP_NHAT_TON_KHO> ChiTiets => _chiTiets.AsReadOnly();

    public override string DocumentCode
    {
        get => PhieuCapNhatId;
        protected set => PhieuCapNhatId = value;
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

    public static PHIEU_CAP_NHAT_TON_KHO Create(
        string phieuCapNhatId,
        string loaiCapNhat,
        string? maPhieuKhoNgoai,
        DateTime thoiDiemLap,
        string nguoiLapId,
        string? ghiChu,
        IEnumerable<CHI_TIET_CAP_NHAT_TON_KHO>? chiTiets = null)
    {
        var entity = new PHIEU_CAP_NHAT_TON_KHO
        {
            PhieuCapNhatId = phieuCapNhatId?.Trim() ?? string.Empty,
            LoaiCapNhat = loaiCapNhat?.Trim() ?? string.Empty,
            MaPhieuKhoNgoai = string.IsNullOrWhiteSpace(maPhieuKhoNgoai) ? null : maPhieuKhoNgoai.Trim(),
            ThoiDiemLap = thoiDiemLap,
            NguoiLapId = nguoiLapId?.Trim() ?? string.Empty,
            TrangThaiPhieu = CmmsConstants.TrangThaiCapNhatKho.ChoXacNhan,
            GhiChu = string.IsNullOrWhiteSpace(ghiChu) ? null : ghiChu.Trim()
        };
        if (chiTiets != null)
            entity._chiTiets.AddRange(chiTiets);
        entity.ValidateBeforeSubmit();
        return entity;
    }

    public void Confirm(string nguoiXacNhanId, DateTime thoiDiemXacNhan)
    {
        EnsureCanProcess(nguoiXacNhanId, thoiDiemXacNhan);
        NguoiXacNhanId = nguoiXacNhanId.Trim();
        ThoiDiemXacNhan = thoiDiemXacNhan;
        TrangThaiPhieu = CmmsConstants.TrangThaiCapNhatKho.DaXacNhan;
    }

    public void Reject(string nguoiXacNhanId, DateTime thoiDiemXacNhan)
    {
        EnsureCanProcess(nguoiXacNhanId, thoiDiemXacNhan);
        NguoiXacNhanId = nguoiXacNhanId.Trim();
        ThoiDiemXacNhan = thoiDiemXacNhan;
        TrangThaiPhieu = CmmsConstants.TrangThaiCapNhatKho.TuChoi;
    }

    private void EnsureCanProcess(string nguoiXacNhanId, DateTime thoiDiemXacNhan)
    {
        if (TrangThaiPhieu != CmmsConstants.TrangThaiCapNhatKho.ChoXacNhan)
            throw new InvalidStateTransitionException("Phiếu cập nhật tồn kho đã được xử lý trước đó.");
        if (string.IsNullOrWhiteSpace(nguoiXacNhanId))
            throw new ValidationException("Thiếu mã người xác nhận phiếu cập nhật tồn kho.");
        if (string.Equals(NguoiLapId, nguoiXacNhanId.Trim(), StringComparison.OrdinalIgnoreCase))
            throw new BusinessRuleException("Vi phạm kiểm soát chéo: Người xác nhận cập nhật tồn kho không được trùng với người lập phiếu.");
        if (thoiDiemXacNhan < ThoiDiemLap)
            throw new ValidationException("Thời điểm xác nhận phiếu cập nhật tồn kho không được nhỏ hơn thời điểm lập phiếu.");
    }

    public override void ValidateBeforeSubmit()
    {
        if (string.IsNullOrWhiteSpace(PhieuCapNhatId))
            throw new ValidationException("Mã phiếu cập nhật tồn kho không được để trống.");
        if (LoaiCapNhat is not (CmmsConstants.LoaiCapNhatKho.BoSungTuKhoNgoai or CmmsConstants.LoaiCapNhatKho.DieuChinhKiemKe))
            throw new ValidationException("Loại cập nhật tồn kho không hợp lệ.");
        if (string.IsNullOrWhiteSpace(NguoiLapId))
            throw new ValidationException("Thiếu mã người lập phiếu cập nhật tồn kho.");
        if (ChiTiets.Count == 0)
            throw new ValidationException("Phiếu cập nhật tồn kho phải có ít nhất 1 phụ tùng.");
    }

    public override string GetAuditLabel()
        => $"PHIEU_CAP_NHAT_TON_KHO:{PhieuCapNhatId} [{TrangThaiPhieu}] ({LoaiCapNhat})";
}

using CMMS.Shared.Domain.Abstractions;
using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Entities;

public class LENH_BAO_TRI : CmmsDocumentBase
{
    private readonly List<PHAN_CONG_KTV> _phanCongKtvs = [];
    private readonly List<KET_QUA_CHECKLIST> _ketQuaChecklists = [];
    private readonly List<PHIEU_DU_TRU_XUAT_DUNG> _phieuDuTruXuatDungs = [];

    private LENH_BAO_TRI() { }

    public string LenhBaoTriId { get; private set; } = string.Empty;
    public string ThietBiId { get; private set; } = string.Empty;
    public string LoaiLenh { get; private set; } = string.Empty;
    public string? YeuCauId { get; private set; }
    public string? KeHoachId { get; private set; }
    public string NoiDungCongViec { get; private set; } = string.Empty;
    public int MucUuTienId { get; private set; }
    public DateTime ThoiGianDuKienBatDau { get; private set; }
    public DateTime ThoiGianDuKienKetThuc { get; private set; }
    public DateTime? ThoiDiemThucTeBatDau { get; private set; }
    public DateTime? ThoiDiemThucTeKetThuc { get; private set; }
    public string? LyDoTamDung { get; private set; }
    public string TrangThaiLenh { get; private set; } = CmmsConstants.TrangThaiLenh.MoiTao;
    public string? TinhTrangSauBaoTri { get; private set; }
    public string? NguoiBanGiaoId { get; private set; }
    public string? NguoiKyNhanId { get; private set; }
    public DateTime? ThoiDiemNghiemThu { get; private set; }
    public string? NhanXetNghiemThu { get; private set; }
    public string? NguoiTaoId { get; private set; }
    public string? NguoiDuyetDongId { get; private set; }
    public int RowVersion { get; private set; } = 1;

    public THIET_BI ThietBi { get; private set; } = null!;
    public YEU_CAU_BAO_TRI? YeuCau { get; private set; }
    public KE_HOACH_BAO_TRI? KeHoach { get; private set; }
    public CAU_HINH_MUC_UU_TIEN MucUuTien { get; private set; } = null!;
    public NHAN_VIEN? NguoiBanGiao { get; private set; }
    public NHAN_VIEN? NguoiKyNhan { get; private set; }
    public NHAN_VIEN? NguoiTao { get; private set; }
    public NHAN_VIEN? NguoiDuyetDong { get; private set; }
    public BAO_CAO_SU_CO? BaoCaoSuCo { get; private set; }

    public IReadOnlyCollection<PHAN_CONG_KTV> PhanCongKtvs => _phanCongKtvs.AsReadOnly();
    public IReadOnlyCollection<KET_QUA_CHECKLIST> KetQuaChecklists => _ketQuaChecklists.AsReadOnly();
    public IReadOnlyCollection<PHIEU_DU_TRU_XUAT_DUNG> PhieuDuTruXuatDungs => _phieuDuTruXuatDungs.AsReadOnly();

    public override string DocumentCode
    {
        get => LenhBaoTriId;
        protected set => LenhBaoTriId = value;
    }

    public override string Status
    {
        get => TrangThaiLenh;
        protected set => TrangThaiLenh = value;
    }

    public override DateTime CreatedAt
    {
        get => ThoiGianDuKienBatDau;
        protected set => ThoiGianDuKienBatDau = value;
    }

    public static LENH_BAO_TRI CreateIncident(
        string lenhBaoTriId,
        string thietBiId,
        string yeuCauId,
        string noiDungCongViec,
        int mucUuTienId,
        DateTime duKienBatDau,
        DateTime duKienKetThuc,
        string nguoiTaoId)
    {
        var wo = new LENH_BAO_TRI
        {
            LenhBaoTriId = lenhBaoTriId.Trim(),
            ThietBiId = thietBiId.Trim(),
            LoaiLenh = CmmsConstants.LoaiLenh.BaoTriSuCo,
            YeuCauId = yeuCauId.Trim(),
            NoiDungCongViec = noiDungCongViec.Trim(),
            MucUuTienId = mucUuTienId,
            ThoiGianDuKienBatDau = duKienBatDau,
            ThoiGianDuKienKetThuc = duKienKetThuc,
            TrangThaiLenh = CmmsConstants.TrangThaiLenh.MoiTao,
            NguoiTaoId = nguoiTaoId,
            RowVersion = 1
        };
        wo.ValidateBeforeSubmit();
        return wo;
    }

    public static LENH_BAO_TRI CreatePreventive(
        string lenhBaoTriId,
        string thietBiId,
        string keHoachId,
        string noiDungCongViec,
        int mucUuTienId,
        DateTime duKienBatDau,
        DateTime duKienKetThuc,
        string? nguoiTaoId = null)
    {
        var wo = new LENH_BAO_TRI
        {
            LenhBaoTriId = lenhBaoTriId.Trim(),
            ThietBiId = thietBiId.Trim(),
            LoaiLenh = CmmsConstants.LoaiLenh.BaoTriPhongNgua,
            KeHoachId = keHoachId.Trim(),
            NoiDungCongViec = noiDungCongViec.Trim(),
            MucUuTienId = mucUuTienId,
            ThoiGianDuKienBatDau = duKienBatDau,
            ThoiGianDuKienKetThuc = duKienKetThuc,
            TrangThaiLenh = CmmsConstants.TrangThaiLenh.MoiTao,
            NguoiTaoId = nguoiTaoId,
            RowVersion = 1
        };
        wo.ValidateBeforeSubmit();
        return wo;
    }

    public override void ValidateBeforeSubmit()
    {
        if (string.IsNullOrWhiteSpace(LenhBaoTriId))
            throw new ValidationException("Mã lệnh bảo trì không được để trống.");
        if (string.IsNullOrWhiteSpace(ThietBiId))
            throw new ValidationException("Thiết bị cần bảo trì không được để trống.");
        if (string.IsNullOrWhiteSpace(NoiDungCongViec))
            throw new ValidationException("Nội dung công việc bảo trì không được để trống.");
        if (ThoiGianDuKienKetThuc <= ThoiGianDuKienBatDau)
            throw new ValidationException("Thời gian dự kiến kết thúc phải lớn hơn thời gian dự kiến bắt đầu.");
        if (LoaiLenh == CmmsConstants.LoaiLenh.BaoTriSuCo && string.IsNullOrWhiteSpace(YeuCauId))
            throw new ValidationException("Lệnh bảo trì sự cố bắt buộc phải gắn với Yêu cầu báo hỏng.");
        if (LoaiLenh == CmmsConstants.LoaiLenh.BaoTriPhongNgua && string.IsNullOrWhiteSpace(KeHoachId))
            throw new ValidationException("Lệnh bảo trì phòng ngừa bắt buộc phải gắn với Kế hoạch định kỳ.");
    }

    public override string GetAuditLabel() => $"LenhBaoTri:{LenhBaoTriId} ({LoaiLenh}|{TrangThaiLenh})";

    public void Reschedule(DateTime newStart, DateTime newEnd)
    {
        if (TrangThaiLenh == CmmsConstants.TrangThaiLenh.DaDong || TrangThaiLenh == CmmsConstants.TrangThaiLenh.DaHuy)
            throw new InvalidStateTransitionException("Không thể đổi lịch cho lệnh đã đóng hoặc đã hủy.");
        if (newEnd <= newStart)
            throw new ValidationException("Thời gian dự kiến kết thúc phải sau thời gian bắt đầu.");

        ThoiGianDuKienBatDau = newStart;
        ThoiGianDuKienKetThuc = newEnd;
    }

    public PHAN_CONG_KTV AssignTechnician(
        string kyThuatVienId,
        string nguoiPhanCongId,
        DateTime khungGioBatDau,
        DateTime khungGioKetThuc,
        string vaiTroTrongLenh,
        DateTime now)
    {
        if (TrangThaiLenh != CmmsConstants.TrangThaiLenh.MoiTao
            && TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaPhanCong
            && TrangThaiLenh != CmmsConstants.TrangThaiLenh.DangThucHien
            && TrangThaiLenh != CmmsConstants.TrangThaiLenh.TamDung)
        {
            throw new InvalidStateTransitionException($"Không thể phân công KTV khi lệnh đang ở trạng thái '{TrangThaiLenh}'.");
        }

        if (_phanCongKtvs.Any(p =>
                p.KyThuatVienId == kyThuatVienId
                && p.TrangThaiPhanCong != CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen))
        {
            throw new BusinessRuleException($"Kỹ thuật viên {kyThuatVienId} đã được phân công trên lệnh {LenhBaoTriId}.");
        }

        var assignment = PHAN_CONG_KTV.Create(
            LenhBaoTriId,
            kyThuatVienId,
            nguoiPhanCongId,
            khungGioBatDau,
            khungGioKetThuc,
            vaiTroTrongLenh,
            now);

        _phanCongKtvs.Add(assignment);
        if (TrangThaiLenh == CmmsConstants.TrangThaiLenh.MoiTao)
            TrangThaiLenh = CmmsConstants.TrangThaiLenh.DaPhanCong;

        return assignment;
    }

    public void StartOrResume(DateTime actualStart)
    {
        if (TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaPhanCong
            && TrangThaiLenh != CmmsConstants.TrangThaiLenh.TamDung
            && TrangThaiLenh != CmmsConstants.TrangThaiLenh.DangThucHien)
        {
            throw new InvalidStateTransitionException($"Không thể bắt đầu/tiếp tục thực hiện từ trạng thái '{TrangThaiLenh}'.");
        }

        ThoiDiemThucTeBatDau ??= actualStart;
        LyDoTamDung = null;
        TrangThaiLenh = CmmsConstants.TrangThaiLenh.DangThucHien;
    }

    public void Pause(string reason)
    {
        if (TrangThaiLenh != CmmsConstants.TrangThaiLenh.DangThucHien)
            throw new InvalidStateTransitionException("Chỉ được tạm dừng lệnh khi đang ở trạng thái Đang thực hiện.");
        if (string.IsNullOrWhiteSpace(reason))
            throw new ValidationException("Bắt buộc nhập lý do tạm dừng lệnh bảo trì.");

        LyDoTamDung = reason.Trim();
        TrangThaiLenh = CmmsConstants.TrangThaiLenh.TamDung;
    }

    public void Complete(DateTime actualEnd, DateTime? overrideActualStart = null)
    {
        if (TrangThaiLenh is not (CmmsConstants.TrangThaiLenh.DangThucHien or CmmsConstants.TrangThaiLenh.TamDung))
            throw new InvalidStateTransitionException("Chỉ được hoàn thành lệnh khi đang ở trạng thái Đang thực hiện hoặc Tạm dừng.");

        if (overrideActualStart.HasValue)
            ThoiDiemThucTeBatDau = overrideActualStart.Value;

        if (ThoiDiemThucTeBatDau.HasValue && actualEnd < ThoiDiemThucTeBatDau.Value)
            throw new ValidationException("Thời điểm hoàn thành không được trước thời điểm bắt đầu.");

        ThoiDiemThucTeKetThuc = actualEnd;
        TrangThaiLenh = CmmsConstants.TrangThaiLenh.DaHoanThanh;
    }

    public void AcceptHandover(
        string nguoiBanGiaoId,
        string nguoiKyNhanId,
        string tinhTrangSauBaoTri,
        string? nhanXet,
        DateTime thoiDiemNghiemThu)
    {
        if (TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaHoanThanh)
            throw new InvalidStateTransitionException("Chỉ có thể nghiệm thu khi lệnh đã ở trạng thái Đã hoàn thành.");

        if (tinhTrangSauBaoTri != CmmsConstants.TinhTrangSauBaoTri.DatChuan
            && tinhTrangSauBaoTri != CmmsConstants.TinhTrangSauBaoTri.CanTheoDoi)
        {
            throw new ValidationException("Tình trạng sau bảo trì chỉ chấp nhận DatChuan hoặc CanTheoDoi.");
        }

        NguoiBanGiaoId = nguoiBanGiaoId;
        NguoiKyNhanId = nguoiKyNhanId;
        TinhTrangSauBaoTri = tinhTrangSauBaoTri;
        NhanXetNghiemThu = string.IsNullOrWhiteSpace(nhanXet) ? null : nhanXet.Trim();
        ThoiDiemNghiemThu = thoiDiemNghiemThu;
        TrangThaiLenh = CmmsConstants.TrangThaiLenh.DaNghiemThu;
    }

    public void Close(string nguoiDuyetDongId)
    {
        if (TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaNghiemThu)
            throw new InvalidStateTransitionException("Chỉ được duyệt đóng lệnh sau khi đã có Biên bản nghiệm thu (BM-06).");
        if (string.IsNullOrWhiteSpace(nguoiDuyetDongId))
            throw new ValidationException("Thiếu người phê duyệt đóng lệnh.");

        NguoiDuyetDongId = nguoiDuyetDongId;
        TrangThaiLenh = CmmsConstants.TrangThaiLenh.DaDong;
    }

    public void Cancel(string reason)
    {
        if (TrangThaiLenh is CmmsConstants.TrangThaiLenh.DaDong
            or CmmsConstants.TrangThaiLenh.DaHuy
            or CmmsConstants.TrangThaiLenh.DaNghiemThu)
            throw new InvalidStateTransitionException("Không thể hủy lệnh đã nghiệm thu, đã đóng hoặc đã hủy trước đó.");
        if (string.IsNullOrWhiteSpace(reason))
            throw new ValidationException("Phải nhập lý do hủy lệnh bảo trì.");

        LyDoTamDung = $"Đã hủy: {reason.Trim()}";
        TrangThaiLenh = CmmsConstants.TrangThaiLenh.DaHuy;
        foreach (var pc in _phanCongKtvs.Where(p => p.TrangThaiPhanCong != CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen))
        {
            pc.CancelTransfer();
        }
    }

    public void RevertToCreatedIfNoActiveAssignments()
    {
        if (TrangThaiLenh == CmmsConstants.TrangThaiLenh.DaPhanCong
            && !_phanCongKtvs.Any(p => p.TrangThaiPhanCong != CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen))
        {
            TrangThaiLenh = CmmsConstants.TrangThaiLenh.MoiTao;
        }
    }

    /// <summary>
    /// Cho phép khởi tạo chính xác trạng thái phục vụ bộ test tích hợp lịch sử/audit mà không phá invariant bên ngoài.
    /// </summary>
    internal void ForceStateForAuditSeed(
        string targetState,
        string? nguoiBanGiaoId = null,
        DateTime? thoiDiemBatDau = null,
        DateTime? thoiDiemKetThuc = null,
        string? tinhTrangSauBaoTri = null,
        string? nguoiDuyetDongId = null)
    {
        TrangThaiLenh = targetState;
        if (!string.IsNullOrWhiteSpace(nguoiBanGiaoId)) NguoiBanGiaoId = nguoiBanGiaoId;
        if (thoiDiemBatDau.HasValue) ThoiDiemThucTeBatDau = thoiDiemBatDau;
        if (thoiDiemKetThuc.HasValue) ThoiDiemThucTeKetThuc = thoiDiemKetThuc;
        if (!string.IsNullOrWhiteSpace(tinhTrangSauBaoTri)) TinhTrangSauBaoTri = tinhTrangSauBaoTri;
        if (!string.IsNullOrWhiteSpace(nguoiDuyetDongId)) NguoiDuyetDongId = nguoiDuyetDongId;
    }
}

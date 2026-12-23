using CMMS.Shared.Domain.Abstractions;
using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Entities;

public class YEU_CAU_BAO_TRI : CmmsDocumentBase
{
    protected YEU_CAU_BAO_TRI() { }

    public string YeuCauId { get; private set; } = string.Empty;
    public string ThietBiId { get; private set; } = string.Empty;
    public string NguoiBaoId { get; private set; } = string.Empty;
    public DateTime ThoiDiemGui { get; private set; }
    public string MoTaTrieuChung { get; private set; } = string.Empty;
    public string? DuongDanAnhSuCo { get; private set; }
    public bool MayDangDung { get; private set; }
    public int MucUuTienDeXuatId { get; private set; }
    public int? MucUuTienChinhThucId { get; private set; }
    public DateTime HanPhanHoi { get; private set; }
    public string TrangThaiYeuCau { get; private set; } = CmmsConstants.TrangThaiYeuCau.ChoTiepNhan;
    public string? MaLoiId { get; private set; }
    public string? NhanDinhNguyenNhanSoBo { get; private set; }
    public string? HuongXuLy { get; private set; }
    public string? NguoiDuyetId { get; private set; }
    public DateTime? ThoiDiemDuyet { get; private set; }
    public string? LyDoTuChoi { get; private set; }

    public THIET_BI ThietBi { get; private set; } = null!;
    public NHAN_VIEN NguoiBao { get; private set; } = null!;
    public CAU_HINH_MUC_UU_TIEN MucUuTienDeXuat { get; private set; } = null!;
    public CAU_HINH_MUC_UU_TIEN? MucUuTienChinhThuc { get; private set; }
    public DANH_MUC_MA_LOI? MaLoi { get; private set; }
    public NHAN_VIEN? NguoiDuyet { get; private set; }

    public override string DocumentCode
    {
        get => YeuCauId;
        protected set => YeuCauId = value;
    }

    public override string Status
    {
        get => TrangThaiYeuCau;
        protected set => TrangThaiYeuCau = value;
    }

    public override DateTime CreatedAt
    {
        get => ThoiDiemGui;
        protected set => ThoiDiemGui = value;
    }

    public static YEU_CAU_BAO_TRI Create(
        string yeuCauId,
        string thietBiId,
        string nguoiBaoId,
        DateTime thoiDiemGui,
        string moTaTrieuChung,
        string? duongDanAnhSuCo,
        bool mayDangDung,
        int mucUuTienDeXuatId,
        DateTime hanPhanHoi)
    {
        var entity = new YEU_CAU_BAO_TRI
        {
            YeuCauId = yeuCauId?.Trim() ?? string.Empty,
            ThietBiId = thietBiId?.Trim() ?? string.Empty,
            NguoiBaoId = nguoiBaoId?.Trim() ?? string.Empty,
            ThoiDiemGui = thoiDiemGui,
            MoTaTrieuChung = moTaTrieuChung?.Trim() ?? string.Empty,
            DuongDanAnhSuCo = string.IsNullOrWhiteSpace(duongDanAnhSuCo) ? null : duongDanAnhSuCo.Trim(),
            MayDangDung = mayDangDung,
            MucUuTienDeXuatId = mucUuTienDeXuatId,
            HanPhanHoi = hanPhanHoi,
            TrangThaiYeuCau = CmmsConstants.TrangThaiYeuCau.ChoTiepNhan
        };
        entity.ValidateBeforeSubmit();
        return entity;
    }

    public void UpdateDetails(
        string thietBiId,
        string moTaTrieuChung,
        string? duongDanAnhSuCo,
        bool mayDangDung,
        int mucUuTienDeXuatId,
        DateTime hanPhanHoi)
    {
        if (TrangThaiYeuCau != CmmsConstants.TrangThaiYeuCau.ChoTiepNhan)
            throw new InvalidStateTransitionException("Chỉ được chỉnh sửa yêu cầu khi đang ở trạng thái ChoTiepNhan.");

        ThietBiId = thietBiId?.Trim() ?? string.Empty;
        MoTaTrieuChung = moTaTrieuChung?.Trim() ?? string.Empty;
        DuongDanAnhSuCo = string.IsNullOrWhiteSpace(duongDanAnhSuCo) ? null : duongDanAnhSuCo.Trim();
        MayDangDung = mayDangDung;
        MucUuTienDeXuatId = mucUuTienDeXuatId;
        HanPhanHoi = hanPhanHoi;
        ValidateBeforeSubmit();
    }

    public void Cancel()
    {
        if (TrangThaiYeuCau != CmmsConstants.TrangThaiYeuCau.ChoTiepNhan)
            throw new InvalidStateTransitionException("Chỉ được hủy yêu cầu đang ở trạng thái ChoTiepNhan.");

        TrangThaiYeuCau = CmmsConstants.TrangThaiYeuCau.DaHuy;
    }

    public void Approve(
        string nguoiDuyetId,
        DateTime thoiDiemDuyet,
        int mucUuTienChinhThucId,
        string huongXuLy,
        string? maLoiId,
        string? nhanDinhNguyenNhanSoBo)
    {
        if (TrangThaiYeuCau != CmmsConstants.TrangThaiYeuCau.ChoTiepNhan)
            throw new InvalidStateTransitionException("Yêu cầu này đã được đánh giá/xử lý trước đó.");
        if (string.IsNullOrWhiteSpace(nguoiDuyetId))
            throw new ValidationException("Thiếu mã người phê duyệt yêu cầu.");
        if (mucUuTienChinhThucId <= 0)
            throw new ValidationException("Mức ưu tiên chính thức không hợp lệ.");
        if (huongXuLy is not (CmmsConstants.HuongXuLy.SuaChuaKhanCap or CmmsConstants.HuongXuLy.SuaChuaTheoKeHoach))
            throw new ValidationException("Hướng xử lý không hợp lệ.");
        if (thoiDiemDuyet < ThoiDiemGui)
            throw new ValidationException("Thời điểm duyệt yêu cầu không được nhỏ hơn thời điểm gửi yêu cầu.");

        NguoiDuyetId = nguoiDuyetId.Trim();
        ThoiDiemDuyet = thoiDiemDuyet;
        MucUuTienChinhThucId = mucUuTienChinhThucId;
        HuongXuLy = huongXuLy;
        MaLoiId = string.IsNullOrWhiteSpace(maLoiId) ? null : maLoiId.Trim();
        NhanDinhNguyenNhanSoBo = string.IsNullOrWhiteSpace(nhanDinhNguyenNhanSoBo) ? null : nhanDinhNguyenNhanSoBo.Trim();
        LyDoTuChoi = null;
        TrangThaiYeuCau = CmmsConstants.TrangThaiYeuCau.DaPheDuyet;
    }

    public void Reject(string nguoiDuyetId, DateTime thoiDiemDuyet, string lyDoTuChoi)
    {
        if (TrangThaiYeuCau != CmmsConstants.TrangThaiYeuCau.ChoTiepNhan)
            throw new InvalidStateTransitionException("Yêu cầu này đã được đánh giá/xử lý trước đó.");
        if (string.IsNullOrWhiteSpace(nguoiDuyetId))
            throw new ValidationException("Thiếu mã người từ chối yêu cầu.");
        if (string.IsNullOrWhiteSpace(lyDoTuChoi))
            throw new ValidationException("Bắt buộc nhập lý do khi từ chối yêu cầu báo hỏng.");
        if (thoiDiemDuyet < ThoiDiemGui)
            throw new ValidationException("Thời điểm từ chối yêu cầu không được nhỏ hơn thời điểm gửi yêu cầu.");

        NguoiDuyetId = nguoiDuyetId.Trim();
        ThoiDiemDuyet = thoiDiemDuyet;
        LyDoTuChoi = lyDoTuChoi.Trim();
        TrangThaiYeuCau = CmmsConstants.TrangThaiYeuCau.TuChoi;
    }

    public void MarkInProgress()
    {
        if (TrangThaiYeuCau == CmmsConstants.TrangThaiYeuCau.DaPheDuyet)
            TrangThaiYeuCau = CmmsConstants.TrangThaiYeuCau.DangXuLy;
    }

    public void RevertToApproved()
    {
        if (TrangThaiYeuCau == CmmsConstants.TrangThaiYeuCau.DangXuLy)
            TrangThaiYeuCau = CmmsConstants.TrangThaiYeuCau.DaPheDuyet;
    }

    public void MarkCompleted()
    {
        if (TrangThaiYeuCau is not (CmmsConstants.TrangThaiYeuCau.DaPheDuyet or CmmsConstants.TrangThaiYeuCau.DangXuLy))
            throw new InvalidStateTransitionException($"Không thể hoàn thành yêu cầu đang ở trạng thái '{TrangThaiYeuCau}'.");

        TrangThaiYeuCau = CmmsConstants.TrangThaiYeuCau.HoanThanh;
    }

    internal void ForceStateForAuditSeed(
        string trangThai,
        int? mucUuTienChinhThucId = null,
        string? maLoiId = null,
        string? nguoiDuyetId = null,
        DateTime? thoiDiemDuyet = null)
    {
        TrangThaiYeuCau = trangThai;
        if (mucUuTienChinhThucId.HasValue) MucUuTienChinhThucId = mucUuTienChinhThucId;
        if (maLoiId != null) MaLoiId = maLoiId;
        if (nguoiDuyetId != null) NguoiDuyetId = nguoiDuyetId;
        if (thoiDiemDuyet.HasValue) ThoiDiemDuyet = thoiDiemDuyet;
    }

    public bool IsOverdue(DateTime now)
        => TrangThaiYeuCau == CmmsConstants.TrangThaiYeuCau.ChoTiepNhan && now > HanPhanHoi;

    public override void ValidateBeforeSubmit()
    {
        if (string.IsNullOrWhiteSpace(YeuCauId))
            throw new ValidationException("Mã yêu cầu báo hỏng không được để trống.");
        if (string.IsNullOrWhiteSpace(ThietBiId))
            throw new ValidationException("Phải chọn thiết bị báo hỏng.");
        if (string.IsNullOrWhiteSpace(NguoiBaoId))
            throw new ValidationException("Thiếu mã người gửi yêu cầu báo hỏng.");
        if (string.IsNullOrWhiteSpace(MoTaTrieuChung))
            throw new ValidationException("Mô tả triệu chứng sự cố không được để trống.");
        if (MucUuTienDeXuatId <= 0)
            throw new ValidationException("Mức ưu tiên đề xuất không hợp lệ.");
        if (HanPhanHoi < ThoiDiemGui)
            throw new ValidationException("Hạn phản hồi SLA không được nhỏ hơn thời điểm gửi yêu cầu.");
    }

    public override string GetAuditLabel()
        => $"YEU_CAU_BAO_TRI:{YeuCauId} [{TrangThaiYeuCau}] TB={ThietBiId}";
}

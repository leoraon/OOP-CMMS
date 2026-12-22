using CMMS.Shared.Domain.Abstractions;
using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Entities;

public class DANH_MUC_MA_LOI : CmmsDocumentBase
{
    private DANH_MUC_MA_LOI() { }

    public string MaLoiId { get; private set; } = string.Empty;
    public string TenLoaiSuCo { get; private set; } = string.Empty;
    public string MoTaDauHieu { get; private set; } = string.Empty;

    public string? NhomThietBiId { get; private set; }
    public string PhanHeKyThuat { get; private set; } = CmmsConstants.PhanHeKyThuat.CoKhi;
    public string NguonGocMaLoi { get; private set; } = CmmsConstants.NguonGocMaLoi.ManualNsx;
    public int? MucUuTienMacDinhId { get; private set; }
    public string? HuongDanXuLyNhanh { get; private set; }
    public string? BienPhapPhongNguaChuan { get; private set; }
    public string TrangThaiDuyet { get; private set; } = CmmsConstants.TrangThaiDuyetMaLoi.DaDuyet;
    public string? NguoiDeXuatId { get; private set; }
    public string? NguoiDuyetId { get; private set; }
    public DateTime? NgayCapNhat { get; private set; }

    public NHOM_THIET_BI? NhomThietBi { get; private set; }
    public CAU_HINH_MUC_UU_TIEN? MucUuTienMacDinh { get; private set; }
    public NHAN_VIEN? NguoiDeXuat { get; private set; }
    public NHAN_VIEN? NguoiDuyet { get; private set; }

    public override string DocumentCode
    {
        get => MaLoiId;
        protected set => MaLoiId = value;
    }

    public override string Status
    {
        get => TrangThaiDuyet;
        protected set => TrangThaiDuyet = value;
    }

    public override DateTime CreatedAt
    {
        get => NgayCapNhat ?? DateTime.MinValue;
        protected set => NgayCapNhat = value;
    }

    public static DANH_MUC_MA_LOI ProposeByTechnician(
        string maLoiId,
        string tenLoaiSuCo,
        string moTaDauHieu,
        string? nhomThietBiId,
        string phanHeKyThuat,
        string nguonGocMaLoi,
        int? mucUuTienMacDinhId,
        string? huongDanXuLyNhanh,
        string? bienPhapPhongNguaChuan,
        string nguoiDeXuatId,
        DateTime now)
    {
        var entity = new DANH_MUC_MA_LOI
        {
            MaLoiId = maLoiId.Trim().ToUpperInvariant(),
            TenLoaiSuCo = tenLoaiSuCo.Trim(),
            MoTaDauHieu = moTaDauHieu.Trim(),
            NhomThietBiId = string.IsNullOrWhiteSpace(nhomThietBiId) ? null : nhomThietBiId.Trim(),
            PhanHeKyThuat = string.IsNullOrWhiteSpace(phanHeKyThuat) ? CmmsConstants.PhanHeKyThuat.CoKhi : phanHeKyThuat.Trim(),
            NguonGocMaLoi = string.IsNullOrWhiteSpace(nguonGocMaLoi) ? CmmsConstants.NguonGocMaLoi.ThucTeXuong : nguonGocMaLoi.Trim(),
            MucUuTienMacDinhId = mucUuTienMacDinhId,
            HuongDanXuLyNhanh = string.IsNullOrWhiteSpace(huongDanXuLyNhanh) ? null : huongDanXuLyNhanh.Trim(),
            BienPhapPhongNguaChuan = string.IsNullOrWhiteSpace(bienPhapPhongNguaChuan) ? null : bienPhapPhongNguaChuan.Trim(),
            TrangThaiDuyet = CmmsConstants.TrangThaiDuyetMaLoi.ChoDuyet,
            NguoiDeXuatId = nguoiDeXuatId,
            NgayCapNhat = now
        };
        entity.ValidateBeforeSubmit();
        return entity;
    }

    public static DANH_MUC_MA_LOI CreateApproved(
        string maLoiId,
        string tenLoaiSuCo,
        string moTaDauHieu,
        string? nhomThietBiId,
        string phanHeKyThuat,
        string nguonGocMaLoi,
        int? mucUuTienMacDinhId,
        string? huongDanXuLyNhanh,
        string? bienPhapPhongNguaChuan,
        string nguoiDuyetId,
        DateTime now)
    {
        var entity = ProposeByTechnician(
            maLoiId, tenLoaiSuCo, moTaDauHieu, nhomThietBiId,
            phanHeKyThuat, nguonGocMaLoi, mucUuTienMacDinhId,
            huongDanXuLyNhanh, bienPhapPhongNguaChuan, nguoiDuyetId, now);
        entity.Approve(nguoiDuyetId, now);
        return entity;
    }

    public void Approve(
        string nguoiDuyetId,
        DateTime now,
        string? tenLoaiSuCo = null,
        string? moTaDauHieu = null,
        string? nhomThietBiId = null,
        string? phanHeKyThuat = null,
        string? nguonGocMaLoi = null,
        int? mucUuTienMacDinhId = null,
        string? huongDanXuLyNhanh = null,
        string? bienPhapPhongNguaChuan = null)
    {
        if (string.IsNullOrWhiteSpace(nguoiDuyetId))
            throw new ValidationException("Thiếu mã trưởng bộ phận phê duyệt mã lỗi.");

        if (!string.IsNullOrWhiteSpace(tenLoaiSuCo)) TenLoaiSuCo = tenLoaiSuCo.Trim();
        if (!string.IsNullOrWhiteSpace(moTaDauHieu)) MoTaDauHieu = moTaDauHieu.Trim();
        if (nhomThietBiId != null) NhomThietBiId = string.IsNullOrWhiteSpace(nhomThietBiId) ? null : nhomThietBiId.Trim();
        if (!string.IsNullOrWhiteSpace(phanHeKyThuat)) PhanHeKyThuat = phanHeKyThuat.Trim();
        if (!string.IsNullOrWhiteSpace(nguonGocMaLoi)) NguonGocMaLoi = nguonGocMaLoi.Trim();
        if (mucUuTienMacDinhId == 0)
        {
            MucUuTienMacDinhId = null;
            MucUuTienMacDinh = null;
        }
        else if (mucUuTienMacDinhId.HasValue)
        {
            MucUuTienMacDinhId = mucUuTienMacDinhId;
        }
        if (huongDanXuLyNhanh != null) HuongDanXuLyNhanh = string.IsNullOrWhiteSpace(huongDanXuLyNhanh) ? null : huongDanXuLyNhanh.Trim();
        if (bienPhapPhongNguaChuan != null) BienPhapPhongNguaChuan = string.IsNullOrWhiteSpace(bienPhapPhongNguaChuan) ? null : bienPhapPhongNguaChuan.Trim();

        TrangThaiDuyet = CmmsConstants.TrangThaiDuyetMaLoi.DaDuyet;
        NguoiDuyetId = nguoiDuyetId;
        NgayCapNhat = now;
        ValidateBeforeSubmit();
    }

    public bool IsSystemFallback
        => string.Equals(MaLoiId, CmmsConstants.MaLoiHeThong.ChuaPhanLoai, StringComparison.OrdinalIgnoreCase);

    public void Deactivate(string nguoiDuyetId, DateTime now)
    {
        if (string.IsNullOrWhiteSpace(nguoiDuyetId))
            throw new ValidationException("Thiếu thông tin người ngừng áp dụng mã lỗi.");
        if (IsSystemFallback)
            throw new BusinessRuleException(
                $"Không thể ngừng áp dụng mã lỗi dự phòng hệ thống '{CmmsConstants.MaLoiHeThong.ChuaPhanLoai}'.");

        TrangThaiDuyet = CmmsConstants.TrangThaiDuyetMaLoi.NgungApDung;
        NguoiDuyetId = nguoiDuyetId;
        NgayCapNhat = now;
    }

    public override void ValidateBeforeSubmit()
    {
        if (string.IsNullOrWhiteSpace(MaLoiId) || MaLoiId.Length > 20)
            throw new ValidationException("Mã lỗi chuẩn hóa không được rỗng và tối đa 20 ký tự.");
        if (string.IsNullOrWhiteSpace(TenLoaiSuCo) || TenLoaiSuCo.Length > 100)
            throw new ValidationException("Tên loại sự cố không được rỗng và tối đa 100 ký tự.");
        if (string.IsNullOrWhiteSpace(MoTaDauHieu) || MoTaDauHieu.Length > 255)
            throw new ValidationException("Mô tả dấu hiệu không được rỗng và tối đa 255 ký tự.");
    }

    public override string GetAuditLabel() => $"DanhMucMaLoi:{MaLoiId} ({PhanHeKyThuat}|{TrangThaiDuyet})";
}

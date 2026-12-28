using CMMS.Shared.Domain.Exceptions;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Entities;

public class THIET_BI
{
    protected THIET_BI() { }

    public string ThietBiId { get; private set; } = string.Empty;
    public string TenThietBi { get; private set; } = string.Empty;
    public string? ThietBiChaId { get; private set; }
    public string NhomThietBiId { get; private set; } = string.Empty;
    public string ViTriLapDatId { get; private set; } = string.Empty;
    public string BoPhanQuanLyId { get; private set; } = string.Empty;
    public string Model { get; private set; } = string.Empty;
    public string Serial { get; private set; } = string.Empty;
    public string NhaSanXuat { get; private set; } = string.Empty;
    public DateOnly NgayDuaVaoSuDung { get; private set; }
    public int ChuKyBaoTriKhuyenNghiNgay { get; private set; } = 30;
    public string CongDungMoTa { get; private set; } = string.Empty;
    public string? LuuYAnToan { get; private set; }
    public string TrangThaiVanHanh { get; private set; } = CmmsConstants.TrangThaiThietBi.DangHoatDong;
    public string? DuongDanAnh { get; private set; }
    public string? DuongDanTaiLieu { get; private set; }

    public THIET_BI? ThietBiCha { get; private set; }
    public ICollection<THIET_BI> CumCon { get; private set; } = [];
    public NHOM_THIET_BI NhomThietBi { get; private set; } = null!;
    public PHAN_XUONG_BO_PHAN ViTriLapDat { get; private set; } = null!;
    public PHAN_XUONG_BO_PHAN BoPhanQuanLy { get; private set; } = null!;
    public ICollection<THONG_SO_THIET_BI> ThongSos { get; private set; } = [];
    public ICollection<DINH_MUC_LINH_KIEN> DinhMucLinhKiens { get; private set; } = [];
    public ICollection<KE_HOACH_BAO_TRI> KeHoachBaoTris { get; private set; } = [];
    public ICollection<YEU_CAU_BAO_TRI> YeuCauBaoTris { get; private set; } = [];
    public ICollection<LENH_BAO_TRI> LenhBaoTris { get; private set; } = [];

    public static THIET_BI Create(
        string thietBiId,
        string tenThietBi,
        string? thietBiChaId,
        string nhomThietBiId,
        string viTriLapDatId,
        string boPhanQuanLyId,
        string model,
        string serial,
        string nhaSanXuat,
        DateOnly ngayDuaVaoSuDung,
        int chuKyBaoTriKhuyenNghiNgay,
        string congDungMoTa,
        string? luuYAnToan = null,
        string trangThaiVanHanh = CmmsConstants.TrangThaiThietBi.DangHoatDong)
    {
        var entity = new THIET_BI
        {
            ThietBiId = thietBiId?.Trim() ?? string.Empty,
            TenThietBi = tenThietBi?.Trim() ?? string.Empty,
            ThietBiChaId = string.IsNullOrWhiteSpace(thietBiChaId) ? null : thietBiChaId.Trim(),
            NhomThietBiId = nhomThietBiId?.Trim() ?? string.Empty,
            ViTriLapDatId = viTriLapDatId?.Trim() ?? string.Empty,
            BoPhanQuanLyId = boPhanQuanLyId?.Trim() ?? string.Empty,
            Model = model?.Trim() ?? string.Empty,
            Serial = serial?.Trim() ?? string.Empty,
            NhaSanXuat = nhaSanXuat?.Trim() ?? string.Empty,
            NgayDuaVaoSuDung = ngayDuaVaoSuDung,
            ChuKyBaoTriKhuyenNghiNgay = chuKyBaoTriKhuyenNghiNgay,
            CongDungMoTa = congDungMoTa?.Trim() ?? string.Empty,
            LuuYAnToan = string.IsNullOrWhiteSpace(luuYAnToan) ? null : luuYAnToan.Trim(),
            TrangThaiVanHanh = trangThaiVanHanh?.Trim() ?? CmmsConstants.TrangThaiThietBi.DangHoatDong
        };
        entity.ValidateInvariants();
        return entity;
    }

    public void UpdateInfo(
        string tenThietBi,
        string? thietBiChaId,
        string nhomThietBiId,
        string viTriLapDatId,
        string boPhanQuanLyId,
        string model,
        string serial,
        string nhaSanXuat,
        DateOnly ngayDuaVaoSuDung,
        int chuKyBaoTriKhuyenNghiNgay,
        string congDungMoTa,
        string? luuYAnToan,
        string trangThaiVanHanh)
    {
        TenThietBi = tenThietBi?.Trim() ?? string.Empty;
        ThietBiChaId = string.IsNullOrWhiteSpace(thietBiChaId) ? null : thietBiChaId.Trim();
        NhomThietBiId = nhomThietBiId?.Trim() ?? string.Empty;
        ViTriLapDatId = viTriLapDatId?.Trim() ?? string.Empty;
        BoPhanQuanLyId = boPhanQuanLyId?.Trim() ?? string.Empty;
        Model = model?.Trim() ?? string.Empty;
        Serial = serial?.Trim() ?? string.Empty;
        NhaSanXuat = nhaSanXuat?.Trim() ?? string.Empty;
        NgayDuaVaoSuDung = ngayDuaVaoSuDung;
        ChuKyBaoTriKhuyenNghiNgay = chuKyBaoTriKhuyenNghiNgay;
        CongDungMoTa = congDungMoTa?.Trim() ?? string.Empty;
        LuuYAnToan = string.IsNullOrWhiteSpace(luuYAnToan) ? null : luuYAnToan.Trim();
        UpdateStatus(trangThaiVanHanh);
        ValidateInvariants();
    }

    public void UpdateStatus(string newStatus)
    {
        if (!IsValidStatus(newStatus))
            throw new ValidationException($"Trạng thái vận hành thiết bị '{newStatus}' không hợp lệ.");

        TrangThaiVanHanh = newStatus;
    }

    public void SetImagePath(string? relativePath)
        => DuongDanAnh = string.IsNullOrWhiteSpace(relativePath) ? null : relativePath.Trim();

    public void SetDocumentPath(string? relativePath)
        => DuongDanTaiLieu = string.IsNullOrWhiteSpace(relativePath) ? null : relativePath.Trim();

    private void ValidateInvariants()
    {
        if (string.IsNullOrWhiteSpace(ThietBiId))
            throw new ValidationException("Mã thiết bị không được để trống.");
        if (string.IsNullOrWhiteSpace(TenThietBi))
            throw new ValidationException("Tên thiết bị không được để trống.");
        if (!string.IsNullOrWhiteSpace(ThietBiChaId)
            && string.Equals(ThietBiChaId, ThietBiId, StringComparison.OrdinalIgnoreCase))
            throw new BusinessRuleException("Thiết bị không thể tự làm thiết bị cha của chính nó.");
        if (ChuKyBaoTriKhuyenNghiNgay <= 0)
            throw new ValidationException("Chu kỳ bảo trì khuyến nghị phải lớn hơn 0 ngày.");
        if (!IsValidStatus(TrangThaiVanHanh))
            throw new ValidationException($"Trạng thái vận hành thiết bị '{TrangThaiVanHanh}' không hợp lệ.");
    }

    private static bool IsValidStatus(string? status) => status is
        CmmsConstants.TrangThaiThietBi.DangHoatDong or
        CmmsConstants.TrangThaiThietBi.DungDoSuCo or
        CmmsConstants.TrangThaiThietBi.DangBaoTri or
        CmmsConstants.TrangThaiThietBi.DuPhong or
        CmmsConstants.TrangThaiThietBi.NgungSuDung;
}

namespace CMMS.Shared.DTOs;

// 3.3 Cổng thông tin & Tra cứu thiết bị công khai (Chỉ đọc - Ẩn danh)
public class PublicOverviewDto
{
    public int TongSoThietBi { get; set; }
    public int DangHoatDong { get; set; }
    public int DangBaoTri { get; set; }
    public int DungDoSuCo { get; set; }
    public int DuPhong { get; set; }
    public int NgungSuDung { get; set; }
    public int SoPhanXuong { get; set; }
    public int SoNhomThietBi { get; set; }
    public string NguonTruyCap { get; set; } = "LAN";
    public string? DiaChiIP { get; set; }
}

public class PublicDonViOptionDto
{
    public string DonViId { get; set; } = string.Empty;
    public string TenDonVi { get; set; } = string.Empty;
    public string? DonViChaId { get; set; }
    public string LoaiDonVi { get; set; } = string.Empty;
}

public class PublicNhomThietBiOptionDto
{
    public string NhomThietBiId { get; set; } = string.Empty;
    public string TenNhom { get; set; } = string.Empty;
    public bool LaCumChiTiet { get; set; }
}

public class PublicFiltersDto
{
    public List<PublicDonViOptionDto> DonVis { get; set; } = [];
    public List<PublicNhomThietBiOptionDto> NhomThietBis { get; set; } = [];
    public List<string> TrangThais { get; set; } = [];
}

public class PublicThietBiItemDto
{
    public string ThietBiId { get; set; } = string.Empty;
    public string TenThietBi { get; set; } = string.Empty;
    public string? ThietBiChaId { get; set; }
    public string? TenThietBiCha { get; set; }
    public string NhomThietBiId { get; set; } = string.Empty;
    public string TenNhomThietBi { get; set; } = string.Empty;
    public string ViTriLapDatId { get; set; } = string.Empty;
    public string TenViTriLapDat { get; set; } = string.Empty;
    public string BoPhanQuanLyId { get; set; } = string.Empty;
    public string TenBoPhanQuanLy { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
    public string Serial { get; set; } = string.Empty;
    public string NhaSanXuat { get; set; } = string.Empty;
    public DateOnly NgayDuaVaoSuDung { get; set; }
    public int ChuKyBaoTriKhuyenNghiNgay { get; set; }
    public string TrangThaiVanHanh { get; set; } = string.Empty;
    public bool CoAnh { get; set; }
    public bool CoTaiLieu { get; set; }
    public string? AnhUrl { get; set; }
    public string? TaiLieuUrl { get; set; }
    public List<PublicThietBiItemDto> CumCon { get; set; } = [];
}

public class PublicThietBiDetailDto
{
    public PublicThietBiItemDto ThongTinChung { get; set; } = new();
    public string CongDungMoTa { get; set; } = string.Empty;
    public string? LuuYAnToan { get; set; }
    public List<ThongSoThietBiDto> ThongSoKyThuat { get; set; } = [];
}

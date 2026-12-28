namespace CMMS.Shared.DTOs;

// ============================================================
// MÃ LỖI CHUẨN HÓA (2.2) & CƠ SỞ TRI THỨC SỰ CỐ (Knowledge Base)
// ============================================================

public class FaultCodeDetailDto
{
    public string MaLoiId { get; set; } = string.Empty;
    public string TenLoaiSuCo { get; set; } = string.Empty;
    public string MoTaDauHieu { get; set; } = string.Empty;
    public string? NhomThietBiId { get; set; }
    public string? TenNhomThietBi { get; set; }
    public string PhanHeKyThuat { get; set; } = "CoKhi";
    public string NguonGocMaLoi { get; set; } = "ManualNSX";
    public int? MucUuTienMacDinhId { get; set; }
    public string? TenMucUuTienMacDinh { get; set; }
    public string? HuongDanXuLyNhanh { get; set; }
    public string? BienPhapPhongNguaChuan { get; set; }
    public string TrangThaiDuyet { get; set; } = "DaDuyet";
    public string? NguoiDeXuatId { get; set; }
    public string? TenNguoiDeXuat { get; set; }
    public string? NguoiDuyetId { get; set; }
    public string? TenNguoiDuyet { get; set; }
    public DateTime? NgayCapNhat { get; set; }
    public int MatchScore { get; set; }
    public List<string> MatchedTerms { get; set; } = [];
}

public class FaultCodeProposeReq
{
    public string? MaLoiId { get; set; }
    public string TenLoaiSuCo { get; set; } = string.Empty;
    public string MoTaDauHieu { get; set; } = string.Empty;
    public string? NhomThietBiId { get; set; }
    public string PhanHeKyThuat { get; set; } = "CoKhi";
    public string NguonGocMaLoi { get; set; } = "ThucTeXuong";
    public int? MucUuTienMacDinhId { get; set; }
    public string? HuongDanXuLyNhanh { get; set; }
    public string? BienPhapPhongNguaChuan { get; set; }
}

public class FaultCodeApproveReq
{
    public bool PheDuyet { get; set; } = true;
    public string? TenLoaiSuCo { get; set; }
    public string? MoTaDauHieu { get; set; }
    public string? NhomThietBiId { get; set; }
    public string? PhanHeKyThuat { get; set; }
    public string? NguonGocMaLoi { get; set; }
    public int? MucUuTienMacDinhId { get; set; }
    public string? HuongDanXuLyNhanh { get; set; }
    public string? BienPhapPhongNguaChuan { get; set; }
    public string? GhiChuDuyet { get; set; }
}

public class KnowledgeArticleDto
{
    public long BaoCaoSuCoId { get; set; }
    public string LenhBaoTriId { get; set; } = string.Empty;
    public string TrangThaiLenh { get; set; } = string.Empty;
    public string ThietBiId { get; set; } = string.Empty;
    public string TenThietBi { get; set; } = string.Empty;
    public string? NhomThietBiId { get; set; }
    public string? TenNhomThietBi { get; set; }
    public string MaLoiId { get; set; } = string.Empty;
    public string TenLoaiSuCo { get; set; } = string.Empty;
    public string PhanHeKyThuat { get; set; } = "CoKhi";
    public bool CoDungMay { get; set; }
    public double TongGioDungMay { get; set; }
    public string MoTaHuHong { get; set; } = string.Empty;
    public string NguyenNhanGocRe { get; set; } = string.Empty;
    public string BienPhapKhacPhuc { get; set; } = string.Empty;
    public string? HuongDanXuLyNhanh { get; set; }
    public string? BienPhapPhongNguaChuan { get; set; }
    public string NguoiLapBaoCaoId { get; set; } = string.Empty;
    public string? TenNguoiLapBaoCao { get; set; }
    public DateTime? ThoiDiemHoanThanh { get; set; }
    public bool LaBaiHocTieuBieu { get; set; }
    public int MatchScore { get; set; }
    public List<string> MatchedTerms { get; set; } = [];
}

public class KnowledgeSearchResponseDto
{
    public string Query { get; set; } = string.Empty;
    public List<string> ExtractedKeywords { get; set; } = [];
    public int TotalMatched { get; set; }
    public int TypicalCount { get; set; }
    public int UnclassifiedCount { get; set; }
    public List<KnowledgeArticleDto> Items { get; set; } = [];
}

public class MarkTypicalLessonReq
{
    public bool LaBaiHocTieuBieu { get; set; }
}

public class ReassignIncidentFaultCodeReq
{
    public string MaLoiMoiId { get; set; } = string.Empty;
    public string? GhiChu { get; set; }
}

using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Services.Implementations;

/// <summary>
/// Phần B (TV1): Báo cáo BC2, BC3, BC6, BC7 (tính động chênh lệch dự trù - thực dùng &amp; tồn khả dụng).
/// Sử dụng ITv1ReportQueryRepository để hoàn toàn tách biệt EF Core khỏi Service TV1.
/// </summary>
public partial class BaoCaoService
{
    public async Task<ApiResponse<List<ThietBiListDto>>> GetBc2DanhSachThietBiAsync(ReportFilterReq filter)
    {
        var items = await _tv1ReportRepo.GetBc2EquipmentsAsync(filter);
        return ApiResponse<List<ThietBiListDto>>.Ok(items.Select(ThietBiService.MapDto).ToList());
    }

    public async Task<ApiResponse<List<Bc3TienDoPmItemDto>>> GetBc3TienDoPmAsync(ReportFilterReq filter)
    {
        if (!TryNormalizeRange(filter, out var start, out var end, out var rangeErr))
            return ApiResponse<List<Bc3TienDoPmItemDto>>.Fail(rangeErr!);

        var startDate = DateOnly.FromDateTime(start);
        var endDate = DateOnly.FromDateTime(end);
        var today = DateOnly.FromDateTime(LocalNow);

        var plans = await _tv1ReportRepo.GetBc3ActiveAndPausedPlansAsync();

        var result = new List<Bc3TienDoPmItemDto>();
        foreach (var kh in plans)
        {
            var closedInRange = kh.LenhBaoTris
                .Where(l => l.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DaDong
                         && l.ThoiGianDuKienBatDau >= start
                         && l.ThoiGianDuKienBatDau <= end)
                .OrderByDescending(l => l.ThoiDiemThucTeKetThuc)
                .ToList();

            foreach (var l in closedInRange)
            {
                bool dungHan = l.ThoiDiemThucTeKetThuc.HasValue
                    && l.ThoiDiemThucTeKetThuc.Value <= l.ThoiGianDuKienKetThuc;
                result.Add(new Bc3TienDoPmItemDto
                {
                    KeHoachId = kh.KeHoachId,
                    TenKeHoach = kh.TenKeHoach,
                    ThietBiId = kh.ThietBiId,
                    TenThietBi = kh.ThietBi.TenThietBi,
                    NgayDenHanTiepTheo = DateOnly.FromDateTime(l.ThoiGianDuKienKetThuc),
                    LenhBaoTriId = l.LenhBaoTriId,
                    NhomKetQua = dungHan ? "HoanThanhDungHan" : "HoanThanhTreHan",
                    ThoiDiemHoanThanh = l.ThoiDiemThucTeKetThuc ?? l.ThoiGianDuKienKetThuc
                });
            }

            if (kh.TrangThaiKeHoach == CmmsConstants.TrangThaiKeHoach.DangApDung
                && kh.ThietBi.TrangThaiVanHanh != CmmsConstants.TrangThaiThietBi.NgungSuDung)
            {
                var openWo = kh.LenhBaoTris
                    .Where(l => l.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaDong && l.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaHuy)
                    .OrderByDescending(l => l.ThoiGianDuKienBatDau)
                    .FirstOrDefault();
                var mocHan = openWo != null
                    ? DateOnly.FromDateTime(openWo.ThoiGianDuKienKetThuc)
                    : kh.NgayDenHanTiepTheo;

                if (mocHan <= endDate)
                {
                    if (today > mocHan)
                    {
                        result.Add(new Bc3TienDoPmItemDto
                        {
                            KeHoachId = kh.KeHoachId,
                            TenKeHoach = kh.TenKeHoach,
                            ThietBiId = kh.ThietBiId,
                            TenThietBi = kh.ThietBi.TenThietBi,
                            NgayDenHanTiepTheo = mocHan,
                            LenhBaoTriId = openWo?.LenhBaoTriId,
                            NhomKetQua = "DangQuaHan"
                        });
                    }
                    else if (mocHan >= startDate)
                    {
                        result.Add(new Bc3TienDoPmItemDto
                        {
                            KeHoachId = kh.KeHoachId,
                            TenKeHoach = kh.TenKeHoach,
                            ThietBiId = kh.ThietBiId,
                            TenThietBi = kh.ThietBi.TenThietBi,
                            NgayDenHanTiepTheo = mocHan,
                            LenhBaoTriId = openWo?.LenhBaoTriId,
                            NhomKetQua = "ChuaThucHien"
                        });
                    }
                }
            }
        }

        return ApiResponse<List<Bc3TienDoPmItemDto>>.Ok(result.OrderBy(r => r.NhomKetQua).ThenBy(r => r.NgayDenHanTiepTheo).ToList());
    }

    public async Task<ApiResponse<List<PhuTungDto>>> GetBc6TonKhoToiThieuAsync(ReportFilterReq filter)
    {
        var items = await _tv1ReportRepo.GetBc6PartsAsync(filter.ChiDuoiToiThieu);
        return ApiResponse<List<PhuTungDto>>.Ok(items.Select(KhoService.MapPhuTungDto).ToList());
    }

    public async Task<ApiResponse<Bc7XuatTonDoiChieuDto>> GetBc7XuatTonDoiChieuAsync(ReportFilterReq filter)
    {
        if (!TryNormalizeRange(filter, out var start, out var end, out var rangeErr))
            return ApiResponse<Bc7XuatTonDoiChieuDto>.Fail(rangeErr!);

        var parts = await _tv1ReportRepo.GetAllPartsReadOnlyAsync();
        var stockAdds = await _tv1ReportRepo.GetConfirmedStockAdditionsInRangeAsync(start, end);
        var issuedDetails = await _tv1ReportRepo.GetConfirmedIssueDetailsInRangeAsync(start, end);

        var addByPart = stockAdds.GroupBy(x => x.PhuTungId).ToDictionary(g => g.Key, g => g.Sum(x => x.SoLuongThayDoi));
        var outByPart = issuedDetails.GroupBy(x => x.PhuTungId).ToDictionary(g => g.Key, g => g.Sum(x => x.SoLuongThucDung ?? 0));

        var bienDong = parts.Select(p => new Bc7BienDongPhuTungDto
        {
            PhuTungId = p.PhuTungId,
            TenPhuTung = p.TenPhuTung,
            DonViTinh = p.DonViTinh,
            TongBoSung = addByPart.GetValueOrDefault(p.PhuTungId, 0),
            TongXuatDung = outByPart.GetValueOrDefault(p.PhuTungId, 0),
            TonCuoiKyHienCo = p.SoLuongTonHienCo
        }).ToList();

        var doiChieu = issuedDetails.Select(c => new Bc7DoiChieuLenhDto
        {
            PhieuXuatId = c.PhieuXuatId,
            LenhBaoTriId = c.PhieuXuat.LenhBaoTriId,
            PhuTungId = c.PhuTungId,
            TenPhuTung = c.PhuTung.TenPhuTung,
            NguoiKhaiBaoId = c.PhieuXuat.NguoiKhaiBaoId,
            TenNguoiKhaiBao = c.PhieuXuat.NguoiKhaiBao?.HoTen,
            SoLuongDuTru = c.SoLuongDuTru,
            SoLuongThucDung = c.SoLuongThucDung ?? 0,
            GhiChuGiaiTrinh = c.GhiChuGiaiTrinh
        })
        .OrderByDescending(x => Math.Abs(x.ChenhLech))
        .ThenBy(x => x.PhieuXuatId)
        .ToList();

        return ApiResponse<Bc7XuatTonDoiChieuDto>.Ok(new Bc7XuatTonDoiChieuDto
        {
            BienDongTheoPhuTung = bienDong,
            DoiChieuDuTruThucDung = doiChieu
        });
    }
}

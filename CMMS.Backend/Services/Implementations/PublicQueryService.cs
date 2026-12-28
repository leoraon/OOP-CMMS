using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Services.Implementations;

public sealed class PublicQueryService(IPublicQueryRepository repo) : IPublicQueryService
{
    public async Task<ApiResponse<PublicOverviewDto>> GetOverviewAsync(string? diaChiIp, string nguonTruyCap, CancellationToken ct = default)
    {
        var statuses = await repo.GetAllEquipmentStatusesAsync(ct);

        var dto = new PublicOverviewDto
        {
            TongSoThietBi = statuses.Count,
            DangHoatDong = statuses.Count(s => s == CmmsConstants.TrangThaiThietBi.DangHoatDong),
            DangBaoTri = statuses.Count(s => s == CmmsConstants.TrangThaiThietBi.DangBaoTri),
            DungDoSuCo = statuses.Count(s => s == CmmsConstants.TrangThaiThietBi.DungDoSuCo),
            DuPhong = statuses.Count(s => s == CmmsConstants.TrangThaiThietBi.DuPhong),
            NgungSuDung = statuses.Count(s => s == CmmsConstants.TrangThaiThietBi.NgungSuDung),
            SoPhanXuong = await repo.CountPhanXuongAsync(ct),
            SoNhomThietBi = await repo.CountNhomThietBiAsync(ct),
            NguonTruyCap = nguonTruyCap,
            DiaChiIP = diaChiIp
        };

        return ApiResponse<PublicOverviewDto>.Ok(dto);
    }

    public async Task<ApiResponse<PublicFiltersDto>> GetFiltersAsync(CancellationToken ct = default)
    {
        var filters = new PublicFiltersDto
        {
            DonVis = await repo.GetDonViOptionsAsync(ct),
            NhomThietBis = await repo.GetNhomThietBiOptionsAsync(ct),
            TrangThais =
            [
                CmmsConstants.TrangThaiThietBi.DangHoatDong,
                CmmsConstants.TrangThaiThietBi.DangBaoTri,
                CmmsConstants.TrangThaiThietBi.DungDoSuCo,
                CmmsConstants.TrangThaiThietBi.DuPhong,
                CmmsConstants.TrangThaiThietBi.NgungSuDung
            ]
        };

        return ApiResponse<PublicFiltersDto>.Ok(filters);
    }

    public async Task<ApiResponse<List<PublicThietBiItemDto>>> SearchThietBiAsync(
        string? keyword,
        string? viTriId,
        string? nhomId,
        string? trangThai,
        bool tree = true,
        CancellationToken ct = default)
    {
        var entities = await repo.SearchEquipmentAsync(viTriId, nhomId, trangThai, ct);

        if (!string.IsNullOrWhiteSpace(keyword))
        {
            entities = entities
                .Where(t => TextSearchHelper.MatchesKeyword(
                    keyword,
                    t.ThietBiId,
                    t.TenThietBi,
                    t.Model,
                    t.Serial,
                    t.NhaSanXuat,
                    t.NhomThietBi?.TenNhom,
                    t.ViTriLapDat?.TenDonVi,
                    t.ThietBiCha?.TenThietBi))
                .ToList();
        }

        var items = entities.Select(MapPublicItem).ToList();
        if (!tree)
            return ApiResponse<List<PublicThietBiItemDto>>.Ok(items);

        var map = items.ToDictionary(x => x.ThietBiId);
        var roots = new List<PublicThietBiItemDto>();
        foreach (var item in items)
        {
            if (!string.IsNullOrEmpty(item.ThietBiChaId) && map.TryGetValue(item.ThietBiChaId, out var parent))
                parent.CumCon.Add(item);
            else
                roots.Add(item);
        }

        return ApiResponse<List<PublicThietBiItemDto>>.Ok(roots);
    }

    public async Task<ApiResponse<PublicThietBiDetailDto>> GetDetailAsync(string id, CancellationToken ct = default)
    {
        var tb = await repo.GetEquipmentDetailAsync(id, ct);
        if (tb == null)
            return ApiResponse<PublicThietBiDetailDto>.Fail("Không tìm thấy thiết bị.");

        var info = MapPublicItem(tb);
        info.CumCon = tb.CumCon.OrderBy(c => c.ThietBiId).Select(MapPublicItem).ToList();

        var dto = new PublicThietBiDetailDto
        {
            ThongTinChung = info,
            CongDungMoTa = tb.CongDungMoTa,
            LuuYAnToan = tb.LuuYAnToan,
            ThongSoKyThuat = tb.ThongSos
                .OrderBy(s => s.ThongSoId)
                .Select(s => new ThongSoThietBiDto
                {
                    ThongSoId = s.ThongSoId,
                    ThietBiId = s.ThietBiId,
                    TenThongSo = s.TenThongSo,
                    GiaTri = s.GiaTri,
                    DonViDo = s.DonViDo,
                    MoTa = s.MoTa
                })
                .ToList()
        };

        return ApiResponse<PublicThietBiDetailDto>.Ok(dto);
    }

    private static PublicThietBiItemDto MapPublicItem(THIET_BI t)
    {
        bool coAnh = !string.IsNullOrWhiteSpace(t.DuongDanAnh);
        bool coTaiLieu = !string.IsNullOrWhiteSpace(t.DuongDanTaiLieu);
        var encodedId = Uri.EscapeDataString(t.ThietBiId);

        return new PublicThietBiItemDto
        {
            ThietBiId = t.ThietBiId,
            TenThietBi = t.TenThietBi,
            ThietBiChaId = t.ThietBiChaId,
            TenThietBiCha = t.ThietBiCha?.TenThietBi,
            NhomThietBiId = t.NhomThietBiId,
            TenNhomThietBi = t.NhomThietBi.TenNhom,
            ViTriLapDatId = t.ViTriLapDatId,
            TenViTriLapDat = t.ViTriLapDat.TenDonVi,
            BoPhanQuanLyId = t.BoPhanQuanLyId,
            TenBoPhanQuanLy = t.BoPhanQuanLy.TenDonVi,
            Model = t.Model,
            Serial = t.Serial,
            NhaSanXuat = t.NhaSanXuat,
            NgayDuaVaoSuDung = t.NgayDuaVaoSuDung,
            ChuKyBaoTriKhuyenNghiNgay = t.ChuKyBaoTriKhuyenNghiNgay,
            TrangThaiVanHanh = t.TrangThaiVanHanh,
            CoAnh = coAnh,
            CoTaiLieu = coTaiLieu,
            AnhUrl = coAnh ? $"/api/public/thietbi/{encodedId}/anh" : null,
            TaiLieuUrl = coTaiLieu ? $"/api/public/thietbi/{encodedId}/tai-lieu" : null
        };
    }
}

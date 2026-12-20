using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CMMS.Backend.Controllers;

/// <summary>
/// 3.3 Cổng thông tin &amp; Tra cứu thiết bị công khai (Chỉ đọc - Ẩn danh).
/// Chỉ cung cấp thông tin định danh máy, trạng thái vận hành, thông số kỹ thuật, ảnh và tài liệu hướng dẫn.
/// Tuyệt đối không lộ biểu mẫu nội bộ, lịch sử sửa chữa, định mức linh kiện hay thông tin tài khoản.
/// </summary>
[Route("api/public")]
[AllowAnonymous]
public class PublicController(CmmsDbContext db, IThietBiService thietBiService) : ApiControllerBase
{
    [HttpGet("overview")]
    public async Task<IActionResult> GetOverview()
    {
        var (ip, nguon) = ClientNetworkHelper.Resolve(HttpContext);
        var statuses = await db.THIET_BI.AsNoTracking()
            .Select(t => t.TrangThaiVanHanh)
            .ToListAsync();

        var dto = new PublicOverviewDto
        {
            TongSoThietBi = statuses.Count,
            DangHoatDong = statuses.Count(s => s == CmmsConstants.TrangThaiThietBi.DangHoatDong),
            DangBaoTri = statuses.Count(s => s == CmmsConstants.TrangThaiThietBi.DangBaoTri),
            DungDoSuCo = statuses.Count(s => s == CmmsConstants.TrangThaiThietBi.DungDoSuCo),
            DuPhong = statuses.Count(s => s == CmmsConstants.TrangThaiThietBi.DuPhong),
            NgungSuDung = statuses.Count(s => s == CmmsConstants.TrangThaiThietBi.NgungSuDung),
            SoPhanXuong = await db.PHAN_XUONG_BO_PHAN.AsNoTracking()
                .CountAsync(d => d.LoaiDonVi == CmmsConstants.LoaiDonVi.PhanXuong),
            SoNhomThietBi = await db.NHOM_THIET_BI.AsNoTracking().CountAsync(),
            NguonTruyCap = nguon,
            DiaChiIP = ip
        };

        return Ok(ApiResponse<PublicOverviewDto>.Ok(dto));
    }

    [HttpGet("filters")]
    public async Task<IActionResult> GetFilters()
    {
        var donVis = await db.PHAN_XUONG_BO_PHAN.AsNoTracking()
            .OrderBy(d => d.DonViId)
            .Select(d => new PublicDonViOptionDto
            {
                DonViId = d.DonViId,
                TenDonVi = d.TenDonVi,
                DonViChaId = d.DonViChaId,
                LoaiDonVi = d.LoaiDonVi
            })
            .ToListAsync();

        var nhoms = await db.NHOM_THIET_BI.AsNoTracking()
            .OrderBy(n => n.LaCumChiTiet)
            .ThenBy(n => n.NhomThietBiId)
            .Select(n => new PublicNhomThietBiOptionDto
            {
                NhomThietBiId = n.NhomThietBiId,
                TenNhom = n.TenNhom,
                LaCumChiTiet = n.LaCumChiTiet
            })
            .ToListAsync();

        var filters = new PublicFiltersDto
        {
            DonVis = donVis,
            NhomThietBis = nhoms,
            TrangThais =
            [
                CmmsConstants.TrangThaiThietBi.DangHoatDong,
                CmmsConstants.TrangThaiThietBi.DangBaoTri,
                CmmsConstants.TrangThaiThietBi.DungDoSuCo,
                CmmsConstants.TrangThaiThietBi.DuPhong,
                CmmsConstants.TrangThaiThietBi.NgungSuDung
            ]
        };

        return Ok(ApiResponse<PublicFiltersDto>.Ok(filters));
    }

    [HttpGet("thietbi")]
    public async Task<IActionResult> SearchThietBi(
        [FromQuery] string? keyword,
        [FromQuery] string? viTriId,
        [FromQuery] string? nhomId,
        [FromQuery] string? trangThai,
        [FromQuery] bool tree = true)
    {
        var q = db.THIET_BI.AsNoTracking()
            .Include(t => t.ThietBiCha)
            .Include(t => t.NhomThietBi)
            .Include(t => t.ViTriLapDat)
            .Include(t => t.BoPhanQuanLy)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(viTriId))
            q = q.Where(t => t.ViTriLapDatId == viTriId || t.ViTriLapDat.DonViChaId == viTriId);
        if (!string.IsNullOrWhiteSpace(nhomId))
            q = q.Where(t => t.NhomThietBiId == nhomId);
        if (!string.IsNullOrWhiteSpace(trangThai))
            q = q.Where(t => t.TrangThaiVanHanh == trangThai);

        var entities = await q
            .OrderBy(t => t.ThietBiChaId != null)
            .ThenBy(t => t.ThietBiId)
            .ToListAsync();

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
            return Ok(ApiResponse<List<PublicThietBiItemDto>>.Ok(items));

        var map = items.ToDictionary(x => x.ThietBiId);
        var roots = new List<PublicThietBiItemDto>();
        foreach (var item in items)
        {
            if (!string.IsNullOrEmpty(item.ThietBiChaId) && map.TryGetValue(item.ThietBiChaId, out var parent))
                parent.CumCon.Add(item);
            else
                roots.Add(item);
        }

        return Ok(ApiResponse<List<PublicThietBiItemDto>>.Ok(roots));
    }

    [HttpGet("thietbi/{id}")]
    public async Task<IActionResult> GetDetail(string id)
    {
        var tb = await db.THIET_BI.AsNoTracking()
            .Include(t => t.ThietBiCha)
            .Include(t => t.NhomThietBi)
            .Include(t => t.ViTriLapDat)
            .Include(t => t.BoPhanQuanLy)
            .Include(t => t.CumCon).ThenInclude(c => c.NhomThietBi)
            .Include(t => t.CumCon).ThenInclude(c => c.ViTriLapDat)
            .Include(t => t.CumCon).ThenInclude(c => c.BoPhanQuanLy)
            .Include(t => t.ThongSos)
            .FirstOrDefaultAsync(t => t.ThietBiId == id);

        if (tb == null)
            return FromResult(ApiResponse<PublicThietBiDetailDto>.Fail("Không tìm thấy thiết bị."));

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

        return Ok(ApiResponse<PublicThietBiDetailDto>.Ok(dto));
    }

    [HttpGet("thietbi/{id}/anh")]
    public async Task<IActionResult> DownloadAnh(string id)
    {
        var res = await thietBiService.DownloadTaiLieuAsync(id, isImage: true);
        return res.Found
            ? File(res.Bytes, res.ContentType, res.FileName)
            : NotFound(ApiResponse<object>.Fail("Không tìm thấy ảnh thiết bị."));
    }

    [HttpGet("thietbi/{id}/tai-lieu")]
    public async Task<IActionResult> DownloadTaiLieu(string id, [FromQuery] bool inline = false)
    {
        var res = await thietBiService.DownloadTaiLieuAsync(id, isImage: false);
        return res.Found
            ? FileInlineOrAttachment(res.Bytes, res.ContentType, res.FileName, inline)
            : NotFound(ApiResponse<object>.Fail("Không tìm thấy tài liệu hướng dẫn PDF."));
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

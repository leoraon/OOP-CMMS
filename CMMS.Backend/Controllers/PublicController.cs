using CMMS.Backend.Helpers;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.DTOs.Common;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMMS.Backend.Controllers;

/// <summary>
/// 3.3 Cổng thông tin &amp; Tra cứu thiết bị công khai (Chỉ đọc - Ẩn danh).
/// Chỉ cung cấp thông tin định danh máy, trạng thái vận hành, thông số kỹ thuật, ảnh và tài liệu hướng dẫn.
/// Tuyệt đối không lộ biểu mẫu nội bộ, lịch sử sửa chữa, định mức linh kiện hay thông tin tài khoản.
/// </summary>
[Route("api/public")]
[AllowAnonymous]
public class PublicController(IPublicQueryService publicQueryService, IThietBiService thietBiService) : ApiControllerBase
{
    [HttpGet("overview")]
    public async Task<IActionResult> GetOverview(CancellationToken ct)
    {
        var (ip, nguon) = ClientNetworkHelper.Resolve(HttpContext);
        return Ok(await publicQueryService.GetOverviewAsync(ip, nguon, ct));
    }

    [HttpGet("filters")]
    public async Task<IActionResult> GetFilters(CancellationToken ct)
        => Ok(await publicQueryService.GetFiltersAsync(ct));

    [HttpGet("thietbi")]
    public async Task<IActionResult> SearchThietBi(
        [FromQuery] string? keyword,
        [FromQuery] string? viTriId,
        [FromQuery] string? nhomId,
        [FromQuery] string? trangThai,
        [FromQuery] bool tree = true,
        CancellationToken ct = default)
        => Ok(await publicQueryService.SearchThietBiAsync(keyword, viTriId, nhomId, trangThai, tree, ct));

    [HttpGet("thietbi/{id}")]
    public async Task<IActionResult> GetDetail(string id, CancellationToken ct)
        => FromResult(await publicQueryService.GetDetailAsync(id, ct));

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
}

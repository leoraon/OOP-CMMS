using CMMS.Backend.Security;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMMS.Backend.Controllers;

[Route("api/bieumau")]
[Authorize] // 1.4: Mở chung cho toàn bộ người dùng đăng nhập nội bộ, chặn hoàn toàn ở vùng Công khai
public class BieuMauController(IBieuMauService svc) : ApiControllerBase
{
    [HttpGet]
    public async Task<IActionResult> GetAll()
        => FromResult(await svc.GetAllAsync());

    [HttpGet("{id}/download")]
    public async Task<IActionResult> Download(string id, [FromQuery] bool inline = false)
    {
        var res = await svc.DownloadAsync(id);
        if (!res.Found) return NotFound(ApiResponse<object>.Fail(res.Error));
        return FileInlineOrAttachment(res.Bytes, res.ContentType, res.FileName, inline);
    }

    [HttpPost("{id}/upload")]
    [Consumes("multipart/form-data")]
    [RequirePermission(MaQuyen.SYSTEM_CONFIG)]
    public async Task<IActionResult> UploadVersion(string id, IFormFile file)
        => FromResult(await svc.UploadVersionAsync(id, file));
}

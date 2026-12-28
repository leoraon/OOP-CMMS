using CMMS.Backend.Security;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMMS.Backend.Controllers;

[Route("api/hethong")]
[Authorize]
[RequirePermission(MaQuyen.BACKUP_EXECUTE)]
public class HeThongBackupController(IBackupService backupService) : ApiControllerBase
{
    [HttpGet("backup-json")]
    public async Task<IActionResult> ExportBackupJson(CancellationToken ct)
    {
        var (bytes, fileName) = await backupService.ExportBackupJsonAsync(CurrentTaiKhoanId, ct);
        return File(bytes, "application/json", fileName);
    }
}

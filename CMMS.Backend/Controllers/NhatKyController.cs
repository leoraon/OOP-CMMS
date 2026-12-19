using CMMS.Backend.Helpers;
using CMMS.Backend.Security;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMMS.Backend.Controllers;

[Route("api/nhatky")]
[Authorize]
[RequirePermission(MaQuyen.AUDIT_VIEW, MaQuyen.KPI_MONITOR, MaQuyen.REPORT_VIEW_ALL)]
public class NhatKyController(INhatKyService svc) : ApiControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Search(
        [FromQuery] int? taiKhoanId,
        [FromQuery] string? loaiThaoTac,
        [FromQuery] string? nguonTruyCap,
        [FromQuery] string? diaChiIP,
        [FromQuery] DateTime? tuNgay,
        [FromQuery] DateTime? denNgay,
        [FromQuery] string? keyword)
        => FromResult(await svc.SearchAsync(new NhatKyFilterReq
        {
            TaiKhoanId = taiKhoanId,
            LoaiThaoTac = loaiThaoTac,
            NguonTruyCap = nguonTruyCap,
            DiaChiIP = diaChiIP,
            TuNgay = tuNgay,
            DenNgay = denNgay,
            Keyword = keyword
        }));

    [HttpGet("summary")]
    public async Task<IActionResult> Summary()
    {
        var (ip, nguon) = ClientNetworkHelper.Resolve(HttpContext);
        return FromResult(await svc.GetSummaryAsync(ip, nguon));
    }
}

using CMMS.Backend.Security;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.AspNetCore.Mvc;

namespace CMMS.Backend.Controllers;

[ApiController]
public abstract class ApiControllerBase : ControllerBase
{
    protected int CurrentTaiKhoanId => User.GetTaiKhoanId();
    protected string CurrentNhanVienId => User.GetNhanVienId();
    protected int CurrentVaiTroId => User.GetVaiTroId();

    protected bool IsOperatorScopeOnly =>
        User.HasPermission(MaQuyen.REQUEST_CREATE, MaQuyen.WO_ACCEPTANCE_SIGN, MaQuyen.DEVICE_STATUS_VIEW)
        && !User.HasPermission(
            MaQuyen.REQUEST_APPROVE,
            MaQuyen.WO_CREATE_DISPATCH,
            MaQuyen.WO_EXECUTE,
            MaQuyen.REPORT_VIEW_ALL,
            MaQuyen.KPI_MONITOR,
            MaQuyen.REPORT_MAINTENANCE_VIEW);

    protected bool IsTechnicianScopeOnly =>
        User.HasPermission(
            MaQuyen.WO_EXECUTE,
            MaQuyen.CHECKLIST_RECORD,
            MaQuyen.INCIDENT_REPORT_CREATE,
            MaQuyen.MATERIAL_DECLARE)
        && !User.HasPermission(
            MaQuyen.WO_CREATE_DISPATCH,
            MaQuyen.REQUEST_APPROVE,
            MaQuyen.REPORT_VIEW_ALL,
            MaQuyen.KPI_MONITOR,
            MaQuyen.REPORT_MAINTENANCE_VIEW);

    protected IActionResult FromResult<T>(ApiResponse<T> res)
        => res.Success ? Ok(res) : BadRequest(res);

    protected IActionResult FileInlineOrAttachment(byte[] bytes, string contentType, string fileName, bool inline)
    {
        if (!inline)
            return File(bytes, contentType, fileName);

        var safeName = Path.GetFileName(fileName);
        Response.Headers.ContentDisposition = new Microsoft.Net.Http.Headers.ContentDispositionHeaderValue("inline")
        {
            FileName = safeName,
            FileNameStar = safeName
        }.ToString();
        return File(bytes, contentType);
    }
}

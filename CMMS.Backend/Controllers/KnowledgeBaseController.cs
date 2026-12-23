using CMMS.Backend.Security;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMMS.Backend.Controllers;

[Route("api")]
[Authorize]
public class KnowledgeBaseController(IKnowledgeBaseService svc) : ApiControllerBase
{
    [HttpGet("maloi")]
    public async Task<IActionResult> GetApprovedFaultCodes([FromQuery] string? keyword)
        => FromResult(await svc.SearchFaultCodesAsync(
            keyword,
            nhomThietBiId: null,
            phanHeKyThuat: null,
            trangThaiDuyet: CmmsConstants.TrangThaiDuyetMaLoi.DaDuyet));

    [HttpGet("maloi/nang-cao")]
    public async Task<IActionResult> SearchFaultCodes(
        [FromQuery] string? keyword,
        [FromQuery] string? nhomThietBiId,
        [FromQuery] string? phanHeKyThuat,
        [FromQuery] string? trangThaiDuyet)
        => FromResult(await svc.SearchFaultCodesAsync(keyword, nhomThietBiId, phanHeKyThuat, trangThaiDuyet));

    [HttpPost("maloi")]
    [RequirePermission(MaQuyen.DEVICE_MANAGE, MaQuyen.REQUEST_APPROVE)]
    public async Task<IActionResult> CreateApprovedFaultCode([FromBody] FaultCodeProposeReq req)
        => FromResult(await svc.CreateApprovedFaultCodeAsync(req, CurrentNhanVienId, CurrentTaiKhoanId));

    [HttpPost("maloi/de-xuat")]
    [RequirePermission(MaQuyen.INCIDENT_REPORT_CREATE, MaQuyen.WO_EXECUTE, MaQuyen.DEVICE_MANAGE, MaQuyen.REQUEST_APPROVE)]
    public async Task<IActionResult> ProposeFaultCode([FromBody] FaultCodeProposeReq req)
        => FromResult(await svc.ProposeFaultCodeAsync(req, CurrentNhanVienId, CurrentTaiKhoanId));

    [HttpPut("maloi/{id}/duyet")]
    [RequirePermission(MaQuyen.DEVICE_MANAGE, MaQuyen.REQUEST_APPROVE)]
    public async Task<IActionResult> ReviewFaultCode(string id, [FromBody] FaultCodeApproveReq req)
        => FromResult(await svc.ReviewFaultCodeAsync(id, req, CurrentNhanVienId, CurrentTaiKhoanId));

    [HttpGet("trithuc/tim-kiem")]
    public async Task<IActionResult> SearchKnowledgeBase(
        [FromQuery] string? keyword,
        [FromQuery] string? nhomThietBiId,
        [FromQuery] string? maLoiId)
        => FromResult(await svc.SearchKnowledgeBaseAsync(keyword, nhomThietBiId, maLoiId));

    [HttpGet("trithuc/ra-soat-bao-cao")]
    [RequirePermission(MaQuyen.WO_CREATE_DISPATCH, MaQuyen.REPORT_MAINTENANCE_VIEW, MaQuyen.REPORT_VIEW_ALL)]
    public async Task<IActionResult> ReviewClosedReports(
        [FromQuery] string? keyword,
        [FromQuery] string? nhomThietBiId,
        [FromQuery] string? maLoiId,
        [FromQuery] string? trangThaiTriThuc,
        [FromQuery] DateTime? tuNgay,
        [FromQuery] DateTime? denNgay)
        => FromResult(await svc.ReviewClosedIncidentReportsAsync(keyword, nhomThietBiId, maLoiId, trangThaiTriThuc, tuNgay, denNgay));

    [HttpPut("trithuc/baocao-suco/{baoCaoSuCoId:long}/tieu-bieu")]
    [RequirePermission(MaQuyen.WO_CREATE_DISPATCH, MaQuyen.REPORT_MAINTENANCE_VIEW, MaQuyen.REPORT_VIEW_ALL)]
    public async Task<IActionResult> ToggleTypicalLesson(long baoCaoSuCoId, [FromBody] MarkTypicalLessonReq req)
        => FromResult(await svc.ToggleTypicalLessonAsync(baoCaoSuCoId, req.LaBaiHocTieuBieu, CurrentNhanVienId, CurrentTaiKhoanId));

    [HttpPut("trithuc/baocao-suco/{baoCaoSuCoId:long}/gan-ma-loi")]
    [RequirePermission(MaQuyen.DEVICE_MANAGE, MaQuyen.REQUEST_APPROVE, MaQuyen.WO_CREATE_DISPATCH)]
    public async Task<IActionResult> ReassignIncidentFaultCode(
        long baoCaoSuCoId,
        [FromBody] ReassignIncidentFaultCodeReq req)
        => FromResult(await svc.ReassignIncidentFaultCodeAsync(baoCaoSuCoId, req, CurrentNhanVienId, CurrentTaiKhoanId));

    [HttpGet("trithuc/export")]
    [RequirePermission(MaQuyen.WO_CREATE_DISPATCH, MaQuyen.REPORT_MAINTENANCE_VIEW, MaQuyen.REPORT_VIEW_ALL, MaQuyen.INCIDENT_REPORT_CREATE)]
    public async Task<IActionResult> ExportKnowledge(
        [FromQuery] string format = "excel",
        [FromQuery] string? keyword = null,
        [FromQuery] string? nhomThietBiId = null,
        [FromQuery] string? maLoiId = null)
    {
        var res = await svc.ExportKnowledgeReportAsync(format, keyword, nhomThietBiId, maLoiId);
        if (!res.Success)
            return BadRequest(ApiResponse<object>.Fail(res.ErrorMessage));

        return File(res.Bytes, res.ContentType, res.FileName);
    }
}

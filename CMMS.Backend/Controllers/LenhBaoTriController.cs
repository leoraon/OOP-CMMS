using CMMS.Backend.Security;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace CMMS.Backend.Controllers;

[Route("api/lenh")]
[Authorize]
public class LenhBaoTriController(ILenhBaoTriService svc) : ApiControllerBase
{
    [HttpGet]
    [RequirePermission(
        MaQuyen.WO_CREATE_DISPATCH,
        MaQuyen.WO_EXECUTE,
        MaQuyen.CHECKLIST_RECORD,
        MaQuyen.INCIDENT_REPORT_CREATE,
        MaQuyen.MATERIAL_DECLARE,
        MaQuyen.WO_ACCEPTANCE_SIGN,
        MaQuyen.REPORT_MAINTENANCE_VIEW,
        MaQuyen.REPORT_VIEW_ALL,
        MaQuyen.KPI_MONITOR)]
    public async Task<IActionResult> GetDanhSach(
        [FromQuery] string? loaiLenh,
        [FromQuery] string? trangThai,
        [FromQuery] string? thietBiId,
        [FromQuery] string? ktvId,
        [FromQuery] DateTime? tuNgay,
        [FromQuery] DateTime? denNgay)
    {
        var effectiveKtvId = IsTechnicianScopeOnly
            ? (string.IsNullOrWhiteSpace(CurrentNhanVienId) ? "__NONE__" : CurrentNhanVienId)
            : ktvId;
        return FromResult(await svc.GetDanhSachAsync(loaiLenh, trangThai, thietBiId, effectiveKtvId, tuNgay, denNgay));
    }

    [HttpGet("{id}")]
    [RequirePermission(
        MaQuyen.WO_CREATE_DISPATCH,
        MaQuyen.WO_EXECUTE,
        MaQuyen.CHECKLIST_RECORD,
        MaQuyen.INCIDENT_REPORT_CREATE,
        MaQuyen.MATERIAL_DECLARE,
        MaQuyen.WO_ACCEPTANCE_SIGN,
        MaQuyen.REPORT_MAINTENANCE_VIEW,
        MaQuyen.REPORT_VIEW_ALL,
        MaQuyen.KPI_MONITOR)]
    public async Task<IActionResult> GetDetail(string id)
    {
        var res = await svc.GetDetailAsync(id);
        if (res.Success && res.Data != null && IsTechnicianScopeOnly)
        {
            bool isAssigned = res.Data.PhanCong.Any(p =>
                p.KyThuatVienId == CurrentNhanVienId
                && p.TrangThaiPhanCong != CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen);
            if (!isAssigned)
            {
                return StatusCode(StatusCodes.Status403Forbidden,
                    ApiResponse<LenhBaoTriDetailDto>.Fail("Bạn chỉ được phép xem chi tiết các lệnh bảo trì được phân công cho mình."));
            }
        }
        return FromResult(res);
    }

    [HttpPost("tu-yeu-cau")]
    [RequirePermission(MaQuyen.WO_CREATE_DISPATCH)]
    public async Task<IActionResult> TaoTuYeuCau([FromBody] TaoLenhTuYeuCauReq req)
        => FromResult(await svc.TaoLenhTuYeuCauAsync(req, CurrentNhanVienId, CurrentTaiKhoanId));

    [HttpPut("{id}/doi-lich")]
    [RequirePermission(MaQuyen.WO_CREATE_DISPATCH)]
    public async Task<IActionResult> DoiLich(string id, [FromBody] DoiLichLenhReq req)
        => FromResult(await svc.DoiLichAsync(id, req));

    [HttpGet("ho-so-ktv")]
    [RequirePermission(
        MaQuyen.WO_CREATE_DISPATCH,
        MaQuyen.USER_MANAGE,
        MaQuyen.DEVICE_MANAGE,
        MaQuyen.CHECKLIST_MANAGE,
        MaQuyen.REPORT_MAINTENANCE_VIEW,
        MaQuyen.REPORT_VIEW_ALL,
        MaQuyen.KPI_MONITOR)]
    public async Task<IActionResult> GetHoSoKtv(
        [FromQuery] string? thietBiId = null,
        [FromQuery] DateTime? tuGio = null,
        [FromQuery] DateTime? denGio = null)
        => FromResult(await svc.GetHoSoKtvAsync(thietBiId, tuGio, denGio));

    [HttpPut("ktv/{nhanVienId}/chuyen-mon")]
    [RequirePermission(MaQuyen.WO_CREATE_DISPATCH, MaQuyen.USER_MANAGE)]
    public async Task<IActionResult> CapNhatChuyenMon(string nhanVienId, [FromBody] CapNhatChuyenMonKtvReq req)
        => FromResult(await svc.CapNhatChuyenMonKtvAsync(nhanVienId, req));

    [HttpPost("{id}/phan-cong")]
    [RequirePermission(MaQuyen.WO_CREATE_DISPATCH)]
    public async Task<IActionResult> PhanCong(string id, [FromBody] PhanCongKtvReq req)
        => FromResult(await svc.PhanCongKtvAsync(id, req, CurrentNhanVienId));

    [HttpDelete("phan-cong/{phanCongId:long}")]
    [RequirePermission(MaQuyen.WO_CREATE_DISPATCH)]
    public async Task<IActionResult> HuyPhanCong(long phanCongId)
        => FromResult(await svc.HuyPhanCongKtvAsync(phanCongId));

    [HttpPut("{id}/bat-dau")]
    [RequirePermission(MaQuyen.WO_EXECUTE)]
    public async Task<IActionResult> BatDau(string id)
        => FromResult(await svc.BatDauLenhAsync(id, CurrentNhanVienId, CurrentTaiKhoanId));

    [HttpPut("{id}/tam-dung")]
    [RequirePermission(MaQuyen.WO_EXECUTE)]
    public async Task<IActionResult> TamDung(string id, [FromBody] TamDungLenhReq req)
        => FromResult(await svc.TamDungLenhAsync(id, req, CurrentNhanVienId, CurrentTaiKhoanId));

    [HttpPut("{id}/tiep-tuc")]
    [RequirePermission(MaQuyen.WO_EXECUTE)]
    public async Task<IActionResult> TiepTuc(string id)
        => FromResult(await svc.TiepTucLenhAsync(id, CurrentNhanVienId, CurrentTaiKhoanId));

    [HttpPut("{id}/ket-thuc")]
    [RequirePermission(MaQuyen.WO_EXECUTE)]
    public async Task<IActionResult> KetThuc(string id, [FromBody] KetThucLenhReq? req = null)
        => FromResult(await svc.KetThucLenhAsync(id, req ?? new KetThucLenhReq(), CurrentNhanVienId, CurrentTaiKhoanId));

    [HttpPost("{id}/checklist-ketqua")]
    [RequirePermission(MaQuyen.CHECKLIST_RECORD)]
    public async Task<IActionResult> LuuChecklist(string id, [FromBody] List<KetQuaChecklistItemReq> items)
        => FromResult(await svc.LuuKetQuaChecklistAsync(id, items, CurrentNhanVienId));

    [HttpPost("{id}/baocao-suco")]
    [RequirePermission(MaQuyen.INCIDENT_REPORT_CREATE)]
    public async Task<IActionResult> LuuBaoCaoSuCo(string id, [FromBody] BaoCaoSuCoUpsertReq req)
        => FromResult(await svc.LuuBaoCaoSuCoAsync(id, req, CurrentNhanVienId));

    [HttpPost("{id}/nghiem-thu")]
    [RequirePermission(MaQuyen.WO_ACCEPTANCE_SIGN, MaQuyen.WO_CREATE_DISPATCH)]
    public async Task<IActionResult> NghiemThu(string id, [FromBody] NghiemThuLenhReq req)
        => FromResult(await svc.NghiemThuLenhAsync(id, req, CurrentNhanVienId, User.HasPermission(MaQuyen.WO_CREATE_DISPATCH)));

    [HttpPost("{id}/dong-lenh")]
    [RequirePermission(MaQuyen.WO_CREATE_DISPATCH)]
    public async Task<IActionResult> DongLenh(string id)
        => FromResult(await svc.DongLenhAsync(id, CurrentNhanVienId, CurrentTaiKhoanId));

    [HttpPut("{id}/huy")]
    [RequirePermission(MaQuyen.WO_CREATE_DISPATCH)]
    public async Task<IActionResult> HuyLenh(string id, [FromBody] HuyLenhReq? req = null)
        => FromResult(await svc.HuyLenhAsync(id, req ?? new HuyLenhReq(), CurrentTaiKhoanId));
}

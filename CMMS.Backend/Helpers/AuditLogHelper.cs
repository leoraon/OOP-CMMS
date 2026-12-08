using CMMS.Backend.Entities;

namespace CMMS.Backend.Helpers;

public class AuditLogHelper(
    CmmsDbContext db,
    TimeProvider? timeProvider = null,
    IHttpContextAccessor? httpContextAccessor = null)
{
    private readonly TimeProvider _timeProvider = timeProvider ?? TimeProvider.System;

    public async Task WriteAsync(int? taiKhoanId, string loaiThaoTac, string? doiTuongTacDong, string moTaChiTiet)
    {
        var httpContext = httpContextAccessor?.HttpContext;
        var (ip, nguon) = ClientNetworkHelper.Resolve(httpContext);

        var safeLoai = string.IsNullOrWhiteSpace(loaiThaoTac) ? "ThaoTacDuLieu" : loaiThaoTac.Trim();
        if (safeLoai.Length > 50) safeLoai = safeLoai[..50];

        var safeTarget = doiTuongTacDong?.Trim();
        if (safeTarget is { Length: > 100 }) safeTarget = safeTarget[..100];

        db.NHAT_KY_HE_THONG.Add(new NHAT_KY_HE_THONG
        {
            TaiKhoanId = taiKhoanId,
            ThoiDiem = _timeProvider.GetLocalNow().DateTime,
            DiaChiIP = ip,
            NguonTruyCap = nguon,
            LoaiThaoTac = safeLoai,
            DoiTuongTacDong = safeTarget,
            MoTaChiTiet = string.IsNullOrWhiteSpace(moTaChiTiet) ? safeLoai : moTaChiTiet
        });
        await db.SaveChangesAsync();

        if (httpContext != null)
            httpContext.Items["AuditWritten"] = true;
    }
}

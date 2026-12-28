using CMMS.Backend.Helpers;
using CMMS.Backend.Repositories.Interfaces;

namespace CMMS.Backend.Repositories.Adapters;

public sealed class AuditHelperAdapter(AuditLogHelper helper) : IAuditWriter
{
    public Task WriteAsync(int? taiKhoanId, string loaiThaoTac, string? doiTuongTacDong, string moTaChiTiet)
        => helper.WriteAsync(taiKhoanId, loaiThaoTac, doiTuongTacDong, moTaChiTiet);
}

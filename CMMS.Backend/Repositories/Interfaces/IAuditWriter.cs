namespace CMMS.Backend.Repositories.Interfaces;

public interface IAuditWriter
{
    Task WriteAsync(int? taiKhoanId, string loaiThaoTac, string? doiTuongTacDong, string moTaChiTiet);
}

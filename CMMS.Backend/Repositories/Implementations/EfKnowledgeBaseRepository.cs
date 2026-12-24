using CMMS.Backend.Entities;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Shared.Enums;
using Microsoft.EntityFrameworkCore;

namespace CMMS.Backend.Repositories.Implementations;

public sealed class EfKnowledgeBaseRepository(CmmsDbContext db) : IKnowledgeBaseRepository
{
    public Task<List<DANH_MUC_MA_LOI>> QueryFaultCodesAsync(string? nhomThietBiId, string? phanHeKyThuat, string? trangThaiDuyet)
    {
        var q = db.DANH_MUC_MA_LOI.AsNoTracking()
            .Include(m => m.NhomThietBi)
            .Include(m => m.MucUuTienMacDinh)
            .Include(m => m.NguoiDeXuat)
            .Include(m => m.NguoiDuyet)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(nhomThietBiId))
            q = q.Where(m => m.NhomThietBiId == null || m.NhomThietBiId == nhomThietBiId.Trim());
        if (!string.IsNullOrWhiteSpace(phanHeKyThuat))
            q = q.Where(m => m.PhanHeKyThuat == phanHeKyThuat.Trim());
        if (!string.IsNullOrWhiteSpace(trangThaiDuyet))
            q = q.Where(m => m.TrangThaiDuyet == trangThaiDuyet.Trim());

        return q.OrderBy(m => m.TrangThaiDuyet == CmmsConstants.TrangThaiDuyetMaLoi.ChoDuyet ? 0 : 1)
            .ThenBy(m => m.MaLoiId)
            .ToListAsync();
    }

    public Task<DANH_MUC_MA_LOI?> GetFaultCodeDetailedAsync(string maLoiId)
        => db.DANH_MUC_MA_LOI
            .Include(m => m.NhomThietBi)
            .Include(m => m.MucUuTienMacDinh)
            .Include(m => m.NguoiDeXuat)
            .Include(m => m.NguoiDuyet)
            .FirstOrDefaultAsync(m => m.MaLoiId == maLoiId);

    public Task<bool> FaultCodeExistsAsync(string maLoiId)
        => db.DANH_MUC_MA_LOI.AnyAsync(m => m.MaLoiId == maLoiId);

    public Task<bool> EquipmentGroupExistsAsync(string nhomThietBiId)
        => db.NHOM_THIET_BI.AnyAsync(n => n.NhomThietBiId == nhomThietBiId);

    public Task<bool> PriorityExistsAsync(int mucUuTienId)
        => db.CAU_HINH_MUC_UU_TIEN.AnyAsync(u => u.MucUuTienId == mucUuTienId);

    public async Task AddFaultCodeAsync(DANH_MUC_MA_LOI entity)
        => await db.DANH_MUC_MA_LOI.AddAsync(entity);

    public async Task<List<KnowledgeReportRow>> QueryClosedKnowledgeRowsAsync(
        string? nhomThietBiId,
        string? maLoiId,
        bool? curatedFilter,
        DateTime? fromDate = null,
        DateTime? toDate = null,
        bool includeNonClosedWorkOrders = false)
    {
        // QT-11: Mặc định chỉ lấy báo cáo sự cố thuộc lệnh ĐÃ ĐÓNG (DaDong);
        // riêng luồng rà soát mã dự phòng LOI-CHUA-PHAN-LOAI cho phép xem toàn bộ lệnh chưa hủy (DangThucHien/DaHoanThanh/DaNghiemThu/DaDong).
        var q = db.BAO_CAO_SU_CO.AsNoTracking()
            .Include(b => b.LenhBaoTri).ThenInclude(l => l.ThietBi).ThenInclude(t => t.NhomThietBi)
            .Include(b => b.MaLoiChinhThuc)
            .Include(b => b.NguoiLapBaoCao)
            .Where(includeNonClosedWorkOrders
                ? b => b.LenhBaoTri.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaHuy
                : b => b.LenhBaoTri.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DaDong);

        if (!string.IsNullOrWhiteSpace(nhomThietBiId))
            q = q.Where(b => b.LenhBaoTri.ThietBi.NhomThietBiId == nhomThietBiId.Trim());

        if (!string.IsNullOrWhiteSpace(maLoiId))
        {
            var normalizedFaultId = maLoiId.Trim().ToUpperInvariant();
            q = q.Where(b => b.MaLoiChinhThucId == normalizedFaultId);
        }

        if (curatedFilter.HasValue)
        {
            var isCurated = curatedFilter.Value;
            q = q.Where(b => EF.Property<bool>(b, "LaBaiHocTieuBieu") == isCurated);
        }

        if (fromDate.HasValue)
        {
            var start = fromDate.Value.Date;
            q = q.Where(b => (b.LenhBaoTri.ThoiDiemThucTeKetThuc ?? b.LenhBaoTri.ThoiGianDuKienKetThuc) >= start);
        }

        if (toDate.HasValue)
        {
            var endExclusive = toDate.Value.Date.AddDays(1);
            q = q.Where(b => (b.LenhBaoTri.ThoiDiemThucTeKetThuc ?? b.LenhBaoTri.ThoiGianDuKienKetThuc) < endExclusive);
        }

        return await q
            .OrderByDescending(b => EF.Property<bool>(b, "LaBaiHocTieuBieu"))
            .ThenByDescending(b => b.LenhBaoTri.ThoiDiemThucTeKetThuc ?? b.LenhBaoTri.ThoiGianDuKienKetThuc)
            .Select(b => new KnowledgeReportRow(
                b.BaoCaoSuCoId,
                b.LenhBaoTriId,
                b.LenhBaoTri.ThietBiId,
                b.LenhBaoTri.ThietBi.TenThietBi,
                b.LenhBaoTri.ThietBi.NhomThietBiId,
                b.LenhBaoTri.ThietBi.NhomThietBi.TenNhom,
                b.MaLoiChinhThucId,
                b.MaLoiChinhThuc.TenLoaiSuCo,
                b.MaLoiChinhThuc.PhanHeKyThuat,
                b.CoDungMay,
                b.ThoiDiemXayRa,
                b.ThoiDiemKhoiPhuc,
                b.MoTaHuHong,
                b.NguyenNhanGocRe,
                b.BienPhapKhacPhuc,
                b.MaLoiChinhThuc.HuongDanXuLyNhanh,
                b.MaLoiChinhThuc.BienPhapPhongNguaChuan,
                b.NguoiLapBaoCaoId,
                b.NguoiLapBaoCao.HoTen,
                b.LenhBaoTri.ThoiDiemThucTeKetThuc,
                EF.Property<bool>(b, "LaBaiHocTieuBieu"),
                b.LenhBaoTri.TrangThaiLenh))
            .ToListAsync();
    }

    public Task<int> CountUnclassifiedIncidentReportsAsync()
        => db.BAO_CAO_SU_CO.AsNoTracking()
            .CountAsync(b => b.MaLoiChinhThucId == CmmsConstants.MaLoiHeThong.ChuaPhanLoai
                          && b.LenhBaoTri.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaHuy);

    public async Task<(BAO_CAO_SU_CO? Report, string? WorkOrderStatus)> GetIncidentReportWithWoStatusAsync(long baoCaoSuCoId)
    {
        var report = await db.BAO_CAO_SU_CO
            .Include(b => b.LenhBaoTri)
            .FirstOrDefaultAsync(b => b.BaoCaoSuCoId == baoCaoSuCoId);
        return report is null ? (null, null) : (report, report.LenhBaoTri.TrangThaiLenh);
    }

    public void SetTypicalLessonFlag(BAO_CAO_SU_CO report, bool isTypical)
        => db.Entry(report).Property("LaBaiHocTieuBieu").CurrentValue = isTypical;
}

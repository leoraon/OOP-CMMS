using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Shared.Enums;
using Microsoft.EntityFrameworkCore;

namespace CMMS.Backend.Repositories.Implementations;

public sealed class EfYeuCauRepository(CmmsDbContext db) : IYeuCauRepository
{
    public Task<List<CAU_HINH_MUC_UU_TIEN>> GetAllPrioritiesOrderedAsync()
        => db.CAU_HINH_MUC_UU_TIEN.AsNoTracking()
            .OrderBy(m => m.ThuTuUuTien)
            .ToListAsync();

    public async Task<CAU_HINH_MUC_UU_TIEN?> FindPriorityAsync(int mucUuTienId)
        => await db.CAU_HINH_MUC_UU_TIEN.FindAsync(mucUuTienId);

    public Task<bool> PriorityExistsAsync(int mucUuTienId)
        => db.CAU_HINH_MUC_UU_TIEN.AnyAsync(u => u.MucUuTienId == mucUuTienId);

    public Task<bool> PriorityConflictOtherAsync(int excludeId, string tenMucUuTien, int thuTuUuTien)
        => db.CAU_HINH_MUC_UU_TIEN.AnyAsync(m =>
            m.MucUuTienId != excludeId && (m.TenMucUuTien == tenMucUuTien || m.ThuTuUuTien == thuTuUuTien));

    public Task<List<YEU_CAU_BAO_TRI>> QueryRequestsAsync(string? trangThai, string? nguoiBaoId, bool chiQuaHan, DateTime localNow)
    {
        var q = db.YEU_CAU_BAO_TRI.AsNoTracking()
            .Include(y => y.ThietBi)
            .Include(y => y.NguoiBao)
            .Include(y => y.MucUuTienDeXuat)
            .Include(y => y.MucUuTienChinhThuc)
            .Include(y => y.MaLoi)
            .Include(y => y.NguoiDuyet)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(trangThai))
            q = q.Where(y => y.TrangThaiYeuCau == trangThai);

        if (!string.IsNullOrWhiteSpace(nguoiBaoId))
            q = q.Where(y => y.NguoiBaoId == nguoiBaoId);

        if (chiQuaHan)
            q = q.Where(y => y.TrangThaiYeuCau == CmmsConstants.TrangThaiYeuCau.ChoTiepNhan && y.HanPhanHoi < localNow);

        return q.ToListAsync();
    }

    public Task<YEU_CAU_BAO_TRI?> GetDetailedAsync(string yeuCauId)
        => db.YEU_CAU_BAO_TRI.AsNoTracking()
            .Include(y => y.ThietBi)
            .Include(y => y.NguoiBao)
            .Include(y => y.MucUuTienDeXuat)
            .Include(y => y.MucUuTienChinhThuc)
            .Include(y => y.MaLoi)
            .Include(y => y.NguoiDuyet)
            .FirstOrDefaultAsync(y => y.YeuCauId == yeuCauId);

    public Task<YEU_CAU_BAO_TRI?> GetWithEquipmentAsync(string yeuCauId)
        => db.YEU_CAU_BAO_TRI
            .Include(y => y.ThietBi)
            .FirstOrDefaultAsync(y => y.YeuCauId == yeuCauId);

    public Task<YEU_CAU_BAO_TRI?> GetReadOnlyAsync(string yeuCauId)
        => db.YEU_CAU_BAO_TRI.AsNoTracking().FirstOrDefaultAsync(y => y.YeuCauId == yeuCauId);

    public async Task<YEU_CAU_BAO_TRI?> FindAsync(string yeuCauId)
        => await db.YEU_CAU_BAO_TRI.FindAsync(yeuCauId);

    public Task<bool> HasLinkedWorkOrderAsync(string yeuCauId)
        => db.LENH_BAO_TRI.AnyAsync(l => l.YeuCauId == yeuCauId);

    public Task<string> NextMonthlyCodeAsync(DateTime now)
        => CodeGeneratorHelper.NextMonthlyCodeAsync(db.YEU_CAU_BAO_TRI.Select(y => y.YeuCauId), "YC", now);

    public async Task<THIET_BI?> FindEquipmentAsync(string thietBiId)
        => await db.THIET_BI.FindAsync(thietBiId);

    public Task<bool> FaultCodeExistsAsync(string maLoiId)
        => db.DANH_MUC_MA_LOI.AnyAsync(
            m => m.MaLoiId == maLoiId && m.TrangThaiDuyet == CmmsConstants.TrangThaiDuyetMaLoi.DaDuyet);

    public Task<bool> HasOtherStoppingRequestAsync(string thietBiId, string excludeYeuCauId)
        => db.YEU_CAU_BAO_TRI.AnyAsync(y =>
            y.ThietBiId == thietBiId && y.YeuCauId != excludeYeuCauId
            && y.MayDangDung
            && (y.TrangThaiYeuCau == CmmsConstants.TrangThaiYeuCau.ChoTiepNhan
                || y.TrangThaiYeuCau == CmmsConstants.TrangThaiYeuCau.DaPheDuyet
                || y.TrangThaiYeuCau == CmmsConstants.TrangThaiYeuCau.DangXuLy));

    public Task<bool> HasActiveWorkOrderAsync(string thietBiId)
        => db.LENH_BAO_TRI.AnyAsync(l =>
            l.ThietBiId == thietBiId
            && (l.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DangThucHien
                || l.TrangThaiLenh == CmmsConstants.TrangThaiLenh.TamDung));

    public Task<bool> IsAttachmentReferencedByOtherAsync(string attachmentPath, string excludeYeuCauId)
        => db.YEU_CAU_BAO_TRI.AnyAsync(y =>
            y.YeuCauId != excludeYeuCauId
            && y.DuongDanAnhSuCo == attachmentPath);

    public async Task AddAsync(YEU_CAU_BAO_TRI entity)
        => await db.YEU_CAU_BAO_TRI.AddAsync(entity);
}

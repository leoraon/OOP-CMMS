using CMMS.Backend.Entities;
using CMMS.Backend.Repositories.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace CMMS.Backend.Repositories.Implementations;

public sealed class EfBackupRepository(CmmsDbContext db) : IBackupRepository
{
    public async Task<BackupDatabaseSnapshotData> LoadSnapshotDataAsync(CancellationToken ct = default)
    {
        var taiKhoans = await db.TAI_KHOAN.AsNoTracking()
            .Select(t => new BackupTaiKhoanSnapshot(
                t.TaiKhoanId,
                t.NhanVienId,
                t.TenDangNhap,
                t.VaiTroId,
                t.TrangThaiTaiKhoan,
                t.SoLanDangNhapSai,
                t.ThoiDiemMoKhoaTam,
                t.NgayTao,
                t.NguoiDuyetId))
            .ToListAsync(ct);

        return new BackupDatabaseSnapshotData(
            VAI_TRO: await db.VAI_TRO.AsNoTracking().ToListAsync(ct),
            VAI_TRO_QUYEN: await db.VAI_TRO_QUYEN.AsNoTracking().ToListAsync(ct),
            THU_VIEN_BIEU_MAU: await db.THU_VIEN_BIEU_MAU.AsNoTracking().ToListAsync(ct),
            PHAN_XUONG_BO_PHAN: await db.PHAN_XUONG_BO_PHAN.AsNoTracking().ToListAsync(ct),
            NHAN_VIEN: await db.NHAN_VIEN.AsNoTracking().ToListAsync(ct),
            TAI_KHOAN: taiKhoans,
            NHOM_THIET_BI: await db.NHOM_THIET_BI.AsNoTracking().ToListAsync(ct),
            DANH_MUC_MA_LOI: await db.DANH_MUC_MA_LOI.AsNoTracking().ToListAsync(ct),
            THIET_BI: await db.THIET_BI.AsNoTracking().ToListAsync(ct),
            THONG_SO_THIET_BI: await db.THONG_SO_THIET_BI.AsNoTracking().ToListAsync(ct),
            CAU_HINH_MUC_UU_TIEN: await db.CAU_HINH_MUC_UU_TIEN.AsNoTracking().ToListAsync(ct),
            YEU_CAU_BAO_TRI: await db.YEU_CAU_BAO_TRI.AsNoTracking().ToListAsync(ct),
            MAU_CHECKLIST: await db.MAU_CHECKLIST.AsNoTracking().ToListAsync(ct),
            HANG_MUC_CHECKLIST: await db.HANG_MUC_CHECKLIST.AsNoTracking().ToListAsync(ct),
            KE_HOACH_BAO_TRI: await db.KE_HOACH_BAO_TRI.AsNoTracking().ToListAsync(ct),
            LENH_BAO_TRI: await db.LENH_BAO_TRI.AsNoTracking().ToListAsync(ct),
            CHUYEN_MON_KTV: await db.CHUYEN_MON_KTV.AsNoTracking().ToListAsync(ct),
            PHAN_CONG_KTV: await db.PHAN_CONG_KTV.AsNoTracking().ToListAsync(ct),
            KET_QUA_CHECKLIST: await db.KET_QUA_CHECKLIST.AsNoTracking().ToListAsync(ct),
            BAO_CAO_SU_CO: await db.BAO_CAO_SU_CO.AsNoTracking().ToListAsync(ct),
            PHU_TUNG: await db.PHU_TUNG.AsNoTracking().ToListAsync(ct),
            DINH_MUC_LINH_KIEN: await db.DINH_MUC_LINH_KIEN.AsNoTracking().ToListAsync(ct),
            PHIEU_CAP_NHAT_TON_KHO: await db.PHIEU_CAP_NHAT_TON_KHO.AsNoTracking().ToListAsync(ct),
            CHI_TIET_CAP_NHAT_TON_KHO: await db.CHI_TIET_CAP_NHAT_TON_KHO.AsNoTracking().ToListAsync(ct),
            PHIEU_DU_TRU_XUAT_DUNG: await db.PHIEU_DU_TRU_XUAT_DUNG.AsNoTracking().ToListAsync(ct),
            CHI_TIET_PHIEU_XUAT: await db.CHI_TIET_PHIEU_XUAT.AsNoTracking().ToListAsync(ct),
            NHAT_KY_HE_THONG: await db.NHAT_KY_HE_THONG.AsNoTracking().OrderByDescending(n => n.NhatKyId).Take(500).ToListAsync(ct));
    }
}

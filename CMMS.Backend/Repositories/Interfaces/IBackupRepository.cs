using CMMS.Backend.Entities;

namespace CMMS.Backend.Repositories.Interfaces;

public sealed record BackupTaiKhoanSnapshot(
    int TaiKhoanId,
    string NhanVienId,
    string TenDangNhap,
    int VaiTroId,
    string TrangThaiTaiKhoan,
    int SoLanDangNhapSai,
    DateTime? ThoiDiemMoKhoaTam,
    DateTime NgayTao,
    string? NguoiDuyetId);

public sealed record BackupDatabaseSnapshotData(
    List<VAI_TRO> VAI_TRO,
    List<VAI_TRO_QUYEN> VAI_TRO_QUYEN,
    List<THU_VIEN_BIEU_MAU> THU_VIEN_BIEU_MAU,
    List<PHAN_XUONG_BO_PHAN> PHAN_XUONG_BO_PHAN,
    List<NHAN_VIEN> NHAN_VIEN,
    List<BackupTaiKhoanSnapshot> TAI_KHOAN,
    List<NHOM_THIET_BI> NHOM_THIET_BI,
    List<DANH_MUC_MA_LOI> DANH_MUC_MA_LOI,
    List<THIET_BI> THIET_BI,
    List<THONG_SO_THIET_BI> THONG_SO_THIET_BI,
    List<CAU_HINH_MUC_UU_TIEN> CAU_HINH_MUC_UU_TIEN,
    List<YEU_CAU_BAO_TRI> YEU_CAU_BAO_TRI,
    List<MAU_CHECKLIST> MAU_CHECKLIST,
    List<HANG_MUC_CHECKLIST> HANG_MUC_CHECKLIST,
    List<KE_HOACH_BAO_TRI> KE_HOACH_BAO_TRI,
    List<LENH_BAO_TRI> LENH_BAO_TRI,
    List<CHUYEN_MON_KTV> CHUYEN_MON_KTV,
    List<PHAN_CONG_KTV> PHAN_CONG_KTV,
    List<KET_QUA_CHECKLIST> KET_QUA_CHECKLIST,
    List<BAO_CAO_SU_CO> BAO_CAO_SU_CO,
    List<PHU_TUNG> PHU_TUNG,
    List<DINH_MUC_LINH_KIEN> DINH_MUC_LINH_KIEN,
    List<PHIEU_CAP_NHAT_TON_KHO> PHIEU_CAP_NHAT_TON_KHO,
    List<CHI_TIET_CAP_NHAT_TON_KHO> CHI_TIET_CAP_NHAT_TON_KHO,
    List<PHIEU_DU_TRU_XUAT_DUNG> PHIEU_DU_TRU_XUAT_DUNG,
    List<CHI_TIET_PHIEU_XUAT> CHI_TIET_PHIEU_XUAT,
    List<NHAT_KY_HE_THONG> NHAT_KY_HE_THONG);

public interface IBackupRepository
{
    Task<BackupDatabaseSnapshotData> LoadSnapshotDataAsync(CancellationToken ct = default);
}

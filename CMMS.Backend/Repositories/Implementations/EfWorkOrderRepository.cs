using CMMS.Backend.Entities;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.Enums;
using Microsoft.EntityFrameworkCore;

namespace CMMS.Backend.Repositories.Implementations;

public sealed class EfLenhBaoTriRepository(CmmsDbContext db) : ILenhBaoTriRepository
{
    public Task<List<LENH_BAO_TRI>> QueryWorkOrdersAsync(
        string? loaiLenh,
        string? trangThai,
        string? thietBiId,
        string? ktvId,
        DateTime? tuNgay,
        DateTime? denNgay)
    {
        var q = db.LENH_BAO_TRI.AsNoTracking()
            .Include(l => l.ThietBi)
            .Include(l => l.MucUuTien)
            .Include(l => l.NguoiBanGiao)
            .Include(l => l.NguoiKyNhan)
            .Include(l => l.PhanCongKtvs)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(thietBiId))
            q = q.Where(l => l.ThietBiId == thietBiId.Trim());
        if (!string.IsNullOrWhiteSpace(loaiLenh))
            q = q.Where(l => l.LoaiLenh == loaiLenh.Trim());
        if (!string.IsNullOrWhiteSpace(trangThai))
            q = q.Where(l => l.TrangThaiLenh == trangThai.Trim());
        if (!string.IsNullOrWhiteSpace(ktvId))
        {
            var trimmedKtv = ktvId.Trim();
            q = q.Where(l => l.PhanCongKtvs.Any(p =>
                p.KyThuatVienId == trimmedKtv && p.TrangThaiPhanCong != CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen));
        }
        if (tuNgay.HasValue)
            q = q.Where(l => l.ThoiGianDuKienBatDau >= tuNgay.Value);
        if (denNgay.HasValue)
            q = q.Where(l => l.ThoiGianDuKienBatDau <= denNgay.Value);

        return q.OrderBy(l => l.MucUuTien.ThuTuUuTien)
            .ThenByDescending(l => l.ThoiGianDuKienBatDau)
            .ToListAsync();
    }

    public Task<PHAN_CONG_KTV?> GetAssignmentWithWorkOrderAsync(long phanCongId)
        => db.PHAN_CONG_KTV
            .Include(p => p.LenhBaoTri).ThenInclude(l => l.PhanCongKtvs)
            .FirstOrDefaultAsync(p => p.PhanCongId == phanCongId);

    public Task<bool> ExistsWorkOrderAsync(string lenhBaoTriId)
        => db.LENH_BAO_TRI.AnyAsync(l => l.LenhBaoTriId == lenhBaoTriId);

    public Task<string?> GetWorkOrderStatusAsync(string lenhBaoTriId)
        => db.LENH_BAO_TRI.AsNoTracking()
            .Where(l => l.LenhBaoTriId == lenhBaoTriId)
            .Select(l => l.TrangThaiLenh)
            .FirstOrDefaultAsync();

    public Task<bool> IsTechnicianAssignedAsync(string lenhBaoTriId, string nhanVienId)
        => db.PHAN_CONG_KTV.AsNoTracking().AnyAsync(p =>
            p.LenhBaoTriId == lenhBaoTriId
            && p.KyThuatVienId == nhanVienId
            && p.TrangThaiPhanCong != CmmsConstants.TrangThaiPhanCong.HuyDieuChuyen);

    public Task<LENH_BAO_TRI?> GetDetailReadOnlyAsync(string lenhBaoTriId)
        => db.LENH_BAO_TRI.AsNoTracking()
            .Include(x => x.ThietBi)
            .Include(x => x.MucUuTien)
            .Include(x => x.NguoiBanGiao)
            .Include(x => x.NguoiKyNhan)
            .Include(x => x.PhanCongKtvs).ThenInclude(p => p.KyThuatVien)
            .Include(x => x.KetQuaChecklists).ThenInclude(k => k.HangMuc)
            .Include(x => x.KetQuaChecklists).ThenInclude(k => k.NguoiKiemTra)
            .Include(x => x.BaoCaoSuCo!).ThenInclude(b => b.MaLoiChinhThuc)
            .Include(x => x.BaoCaoSuCo!).ThenInclude(b => b.NguoiLapBaoCao)
            .Include(x => x.YeuCau!).ThenInclude(y => y.MaLoi)
            .Include(x => x.PhieuDuTruXuatDungs).ThenInclude(p => p.ChiTiets).ThenInclude(c => c.PhuTung)
            .FirstOrDefaultAsync(x => x.LenhBaoTriId == lenhBaoTriId);

    public Task<LENH_BAO_TRI?> GetWithRescheduleInfoAsync(string lenhBaoTriId)
        => db.LENH_BAO_TRI
            .Include(l => l.ThietBi).Include(l => l.MucUuTien)
            .Include(l => l.NguoiBanGiao).Include(l => l.NguoiKyNhan)
            .Include(l => l.PhanCongKtvs).ThenInclude(p => p.KyThuatVien)
            .FirstOrDefaultAsync(l => l.LenhBaoTriId == lenhBaoTriId);

    public Task<LENH_BAO_TRI?> GetWithEquipmentAsync(string lenhBaoTriId)
        => db.LENH_BAO_TRI.Include(l => l.ThietBi).FirstOrDefaultAsync(l => l.LenhBaoTriId == lenhBaoTriId);

    public Task<LENH_BAO_TRI?> GetWithAssignmentsAndEquipmentAsync(string lenhBaoTriId)
        => db.LENH_BAO_TRI
            .Include(l => l.ThietBi)
            .Include(l => l.PhanCongKtvs).ThenInclude(p => p.KyThuatVien)
            .FirstOrDefaultAsync(l => l.LenhBaoTriId == lenhBaoTriId);

    public Task<LENH_BAO_TRI?> GetWithAssignmentsAndReportAsync(string lenhBaoTriId)
        => db.LENH_BAO_TRI
            .Include(l => l.PhanCongKtvs)
            .Include(l => l.BaoCaoSuCo)
            .FirstOrDefaultAsync(l => l.LenhBaoTriId == lenhBaoTriId);

    public Task<LENH_BAO_TRI?> GetWithChecklistsAndAssignmentsAsync(string lenhBaoTriId)
        => db.LENH_BAO_TRI
            .Include(l => l.KetQuaChecklists)
            .Include(l => l.PhanCongKtvs)
            .FirstOrDefaultAsync(l => l.LenhBaoTriId == lenhBaoTriId);

    public Task<LENH_BAO_TRI?> GetWithAssignmentsAsync(string lenhBaoTriId)
        => db.LENH_BAO_TRI
            .Include(l => l.PhanCongKtvs)
            .FirstOrDefaultAsync(l => l.LenhBaoTriId == lenhBaoTriId);

    public async Task<(YEU_CAU_BAO_TRI? Request, string? EquipmentStatus, bool HasExistingActiveWo)> GetRequestForWorkOrderCreationAsync(string yeuCauId)
    {
        var yc = await db.YEU_CAU_BAO_TRI.Include(y => y.ThietBi).FirstOrDefaultAsync(y => y.YeuCauId == yeuCauId);
        if (yc == null) return (null, null, false);
        bool hasWo = await db.LENH_BAO_TRI.AnyAsync(l => l.YeuCauId == yeuCauId && l.TrangThaiLenh != CmmsConstants.TrangThaiLenh.DaHuy);
        return (yc, yc.ThietBi.TrangThaiVanHanh, hasWo);
    }

    public void MarkRequestInProgress(YEU_CAU_BAO_TRI req)
        => req.MarkInProgress();

    public Task<List<string>> GetWorkOrderCodesWithPrefixAsync(string prefix)
        => db.LENH_BAO_TRI.Where(l => l.LenhBaoTriId.StartsWith(prefix)).Select(l => l.LenhBaoTriId).ToListAsync();

    public async Task AddWorkOrderAsync(LENH_BAO_TRI lenh) => await db.LENH_BAO_TRI.AddAsync(lenh);

    public Task<string?> GetEquipmentGroupIdAsync(string thietBiId)
        => db.THIET_BI.AsNoTracking().Where(t => t.ThietBiId == thietBiId).Select(t => t.NhomThietBiId).FirstOrDefaultAsync();

    public Task<List<NHAN_VIEN>> QueryTechniciansWithSkillsAsync(bool filterAvailableOnly, string? targetNhomId)
    {
        var query = db.NHAN_VIEN.AsNoTracking()
            .Include(n => n.TaiKhoan)
            .Include(n => n.ChuyenMonKtvs).ThenInclude(c => c.NhomThietBi)
            .Where(n => n.TrangThai == CmmsConstants.TrangThaiNhanVien.DangLamViec
                     && (n.TaiKhoan != null && n.TaiKhoan.VaiTroId == CmmsConstants.VaiTroIds.KyThuatVien
                         || n.ChuyenMonKtvs.Any()));

        if (filterAvailableOnly)
            query = query.Where(n => n.TrangThaiSanSang != CmmsConstants.TrangThaiSanSang.NghiPhep);

        if (targetNhomId != null)
            query = query.Where(n => n.ChuyenMonKtvs.Any(c => c.NhomThietBiId == targetNhomId));

        return query.OrderBy(n => n.NhanVienId).ToListAsync();
    }

    public Task<HashSet<string>> GetBusyTechnicianIdsInWindowAsync(DateTime start, DateTime end)
        => db.PHAN_CONG_KTV.AsNoTracking()
            .Where(p => (p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DaGiao
                         || p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DangLam)
                     && p.KhungGioBatDau < end
                     && start < p.KhungGioKetThuc)
            .Select(p => p.KyThuatVienId)
            .Distinct()
            .ToHashSetAsync();

    public Task<NHAN_VIEN?> FindEmployeeAsync(string nhanVienId)
        => db.NHAN_VIEN.FindAsync(nhanVienId).AsTask();

    public Task<bool> EquipmentGroupExistsAsync(string nhomThietBiId)
        => db.NHOM_THIET_BI.AnyAsync(n => n.NhomThietBiId == nhomThietBiId);

    public async Task ReplaceTechnicianSkillsAsync(string nhanVienId, List<(string NhomId, string? GhiChu)> skills)
    {
        var old = db.CHUYEN_MON_KTV.Where(c => c.NhanVienId == nhanVienId);
        db.CHUYEN_MON_KTV.RemoveRange(old);
        foreach (var (nhomId, ghiChu) in skills)
            await db.CHUYEN_MON_KTV.AddAsync(CHUYEN_MON_KTV.Create(nhanVienId, nhomId, ghiChu));
    }

    public Task<bool> HasSkillForGroupAsync(string ktvId, string nhomThietBiId)
        => db.CHUYEN_MON_KTV.AnyAsync(c => c.NhanVienId == ktvId && c.NhomThietBiId == nhomThietBiId);

    public Task<bool> HasOverlappingAssignmentSameWoAsync(string lenhBaoTriId, string ktvId, DateTime start, DateTime end)
        => db.PHAN_CONG_KTV.AnyAsync(p =>
            p.LenhBaoTriId == lenhBaoTriId
            && p.KyThuatVienId == ktvId
            && (p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DaGiao || p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DangLam)
            && p.KhungGioBatDau < end
            && start < p.KhungGioKetThuc);

    public Task<List<PHAN_CONG_KTV>> GetOverlappingAssignmentsOtherWosAsync(string excludeWoId, string ktvId, DateTime start, DateTime end)
        => db.PHAN_CONG_KTV
            .Include(p => p.LenhBaoTri).ThenInclude(l => l.PhanCongKtvs)
            .Where(p => p.KyThuatVienId == ktvId
                     && p.LenhBaoTriId != excludeWoId
                     && (p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DaGiao
                         || p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DangLam)
                     && p.KhungGioBatDau < end
                     && start < p.KhungGioKetThuc)
            .ToListAsync();

    public Task<string?> FindOtherRunningWoForKtvAsync(string excludeWoId, string ktvId, HashSet<long> excludedAssignmentIds)
        => db.PHAN_CONG_KTV.AsNoTracking()
            .Where(p => p.KyThuatVienId == ktvId
                     && !excludedAssignmentIds.Contains(p.PhanCongId)
                     && p.LenhBaoTriId != excludeWoId
                     && p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DangLam
                     && p.LenhBaoTri.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DangThucHien)
            .Select(p => p.LenhBaoTriId)
            .FirstOrDefaultAsync();

    public Task<List<PHAN_CONG_KTV>> GetActiveAssignmentsByWoAsync(string lenhBaoTriId)
        => db.PHAN_CONG_KTV
            .Where(p => p.LenhBaoTriId == lenhBaoTriId && p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DangLam)
            .ToListAsync();

    public async Task<DateTime> GetLastActiveSegmentStartAsync(string lenhBaoTriId, DateTime fallbackStart)
    {
        var lastResume = await db.NHAT_KY_HE_THONG.AsNoTracking()
            .Where(n => n.DoiTuongTacDong == lenhBaoTriId
                     && (n.MoTaChiTiet.StartsWith("[WO_START]") || n.MoTaChiTiet.StartsWith("[WO_RESUME]")))
            .OrderByDescending(n => n.ThoiDiem)
            .Select(n => (DateTime?)n.ThoiDiem)
            .FirstOrDefaultAsync();
        return lastResume ?? fallbackStart;
    }

    public Task<bool> HasPauseHistoryAsync(string lenhBaoTriId)
        => db.NHAT_KY_HE_THONG.AsNoTracking()
            .AnyAsync(n => n.DoiTuongTacDong == lenhBaoTriId && n.MoTaChiTiet.StartsWith("[WO_PAUSE]"));

    public async Task AddAssignmentAsync(PHAN_CONG_KTV assignment)
        => await db.PHAN_CONG_KTV.AddAsync(assignment);

    public async Task RefreshTechnicianReadinessAsync(IEnumerable<string> ktvIds)
    {
        var ids = ktvIds.Distinct().ToList();
        if (ids.Count == 0) return;

        var busyIds = await db.PHAN_CONG_KTV
            .Where(p => ids.Contains(p.KyThuatVienId)
                     && p.TrangThaiPhanCong == CmmsConstants.TrangThaiPhanCong.DangLam
                     && p.LenhBaoTri.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DangThucHien)
            .Select(p => p.KyThuatVienId)
            .Distinct()
            .ToHashSetAsync();

        var ktvs = await db.NHAN_VIEN.Where(n => ids.Contains(n.NhanVienId)).ToListAsync();
        foreach (var ktv in ktvs)
        {
            if (ktv.TrangThaiSanSang == CmmsConstants.TrangThaiSanSang.NghiPhep) continue;
            ktv.SetReadiness(busyIds.Contains(ktv.NhanVienId)
                ? CmmsConstants.TrangThaiSanSang.DangBan
                : CmmsConstants.TrangThaiSanSang.SanSang);
        }
    }

    public Task<string?> GetChecklistTemplateIdForPlanAsync(string keHoachId)
        => db.KE_HOACH_BAO_TRI.Where(k => k.KeHoachId == keHoachId).Select(k => k.MauChecklistId).FirstOrDefaultAsync();

    public Task<Dictionary<int, HANG_MUC_CHECKLIST>> GetChecklistItemsByIdsAsync(List<int> hangMucIds)
        => db.HANG_MUC_CHECKLIST.Where(h => hangMucIds.Contains(h.HangMucId)).ToDictionaryAsync(h => h.HangMucId);

    public Task<List<int>> GetRequiredChecklistItemIdsAsync(string mauChecklistId)
        => db.HANG_MUC_CHECKLIST.Where(h => h.MauChecklistId == mauChecklistId).Select(h => h.HangMucId).ToListAsync();

    public Task<List<int>> GetRecordedChecklistItemIdsAsync(string lenhBaoTriId)
        => db.KET_QUA_CHECKLIST.Where(q => q.LenhBaoTriId == lenhBaoTriId).Select(q => q.HangMucId).Distinct().ToListAsync();

    public void ReplaceChecklistResults(LENH_BAO_TRI wo, IEnumerable<KET_QUA_CHECKLIST> newResults)
    {
        db.KET_QUA_CHECKLIST.RemoveRange(wo.KetQuaChecklists);
        db.KET_QUA_CHECKLIST.AddRange(newResults);
    }

    public Task<DANH_MUC_MA_LOI?> FindFaultCodeAsync(string maLoiId)
        => db.DANH_MUC_MA_LOI.FirstOrDefaultAsync(m => m.MaLoiId == maLoiId);

    public Task<bool> HasIncidentReportAsync(string lenhBaoTriId)
        => db.BAO_CAO_SU_CO.AnyAsync(b => b.LenhBaoTriId == lenhBaoTriId);

    public Task<bool> IsTypicalLessonAsync(long baoCaoSuCoId)
        => db.BAO_CAO_SU_CO.AsNoTracking()
            .Where(b => b.BaoCaoSuCoId == baoCaoSuCoId)
            .Select(b => EF.Property<bool>(b, "LaBaiHocTieuBieu"))
            .FirstOrDefaultAsync();

    public void AttachIncidentReport(LENH_BAO_TRI wo, BAO_CAO_SU_CO report)
        => db.BAO_CAO_SU_CO.Add(report);
}

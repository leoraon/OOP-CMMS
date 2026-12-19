using CMMS.Backend.Entities;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.EntityFrameworkCore;

namespace CMMS.Backend.Services.Implementations;

public class NhatKyService(CmmsDbContext db, TimeProvider? timeProvider = null) : INhatKyService
{
    private readonly TimeProvider _timeProvider = timeProvider ?? TimeProvider.System;

    public async Task<ApiResponse<List<NhatKyDto>>> SearchAsync(NhatKyFilterReq filter)
    {
        if (filter.TuNgay.HasValue && filter.DenNgay.HasValue)
        {
            var denCheck = filter.DenNgay.Value.TimeOfDay == TimeSpan.Zero
                ? filter.DenNgay.Value.Date.AddDays(1).AddTicks(-1)
                : filter.DenNgay.Value;
            if (filter.TuNgay.Value.Date > filter.DenNgay.Value.Date || filter.TuNgay.Value > denCheck)
                return ApiResponse<List<NhatKyDto>>.Fail("Từ ngày không được lớn hơn đến ngày.");
        }

        var q = db.NHAT_KY_HE_THONG.AsNoTracking()
            .Include(n => n.TaiKhoan).ThenInclude(t => t!.NhanVien)
            .AsQueryable();

        if (filter.TaiKhoanId.HasValue)
            q = q.Where(n => n.TaiKhoanId == filter.TaiKhoanId.Value);

        if (!string.IsNullOrWhiteSpace(filter.LoaiThaoTac))
            q = q.Where(n => n.LoaiThaoTac == filter.LoaiThaoTac.Trim());

        if (!string.IsNullOrWhiteSpace(filter.NguonTruyCap))
            q = q.Where(n => n.NguonTruyCap == filter.NguonTruyCap.Trim());

        if (!string.IsNullOrWhiteSpace(filter.DiaChiIP))
        {
            var ipKw = filter.DiaChiIP.Trim();
            q = q.Where(n => n.DiaChiIP != null && n.DiaChiIP.Contains(ipKw));
        }

        if (filter.TuNgay.HasValue)
            q = q.Where(n => n.ThoiDiem >= filter.TuNgay.Value);

        if (filter.DenNgay.HasValue)
        {
            var den = filter.DenNgay.Value.TimeOfDay == TimeSpan.Zero
                ? filter.DenNgay.Value.Date.AddDays(1).AddTicks(-1)
                : filter.DenNgay.Value;
            q = q.Where(n => n.ThoiDiem <= den);
        }

        if (!string.IsNullOrWhiteSpace(filter.Keyword))
        {
            var kw = filter.Keyword.Trim();
            q = q.Where(n => n.MoTaChiTiet.Contains(kw)
                          || (n.DoiTuongTacDong != null && n.DoiTuongTacDong.Contains(kw))
                          || (n.DiaChiIP != null && n.DiaChiIP.Contains(kw))
                          || n.LoaiThaoTac.Contains(kw)
                          || (n.TaiKhoan != null && (n.TaiKhoan.TenDangNhap.Contains(kw) || n.TaiKhoan.NhanVien.HoTen.Contains(kw))));
        }

        var list = await q
            .OrderByDescending(n => n.ThoiDiem)
            .ThenByDescending(n => n.NhatKyId)
            .Take(500)
            .Select(n => new NhatKyDto
            {
                NhatKyId = n.NhatKyId,
                TaiKhoanId = n.TaiKhoanId,
                TenDangNhap = n.TaiKhoan != null ? n.TaiKhoan.TenDangNhap : null,
                HoTenNhanVien = n.TaiKhoan != null ? n.TaiKhoan.NhanVien.HoTen : null,
                ThoiDiem = n.ThoiDiem,
                DiaChiIP = n.DiaChiIP,
                NguonTruyCap = n.NguonTruyCap,
                LoaiThaoTac = n.LoaiThaoTac,
                DoiTuongTacDong = n.DoiTuongTacDong,
                MoTaChiTiet = n.MoTaChiTiet
            })
            .ToListAsync();

        return ApiResponse<List<NhatKyDto>>.Ok(list);
    }

    public async Task<ApiResponse<NhatKySummaryDto>> GetSummaryAsync(string? currentIp, string currentSource)
    {
        var since24h = _timeProvider.GetLocalNow().DateTime.AddHours(-24);
        var logs = await db.NHAT_KY_HE_THONG.AsNoTracking()
            .Select(n => new { n.NguonTruyCap, n.ThoiDiem, n.LoaiThaoTac })
            .ToListAsync();

        return ApiResponse<NhatKySummaryDto>.Ok(new NhatKySummaryDto
        {
            TongSoBanGhi = logs.Count,
            SoTruyCapLan = logs.Count(l => l.NguonTruyCap == CmmsConstants.NguonTruyCap.Lan),
            SoTruyCapInternet = logs.Count(l => l.NguonTruyCap == CmmsConstants.NguonTruyCap.Internet),
            SoThaoTacInternet24h = logs.Count(l => l.NguonTruyCap == CmmsConstants.NguonTruyCap.Internet && l.ThoiDiem >= since24h),
            SoDangNhapThatBai24h = logs.Count(l => l.LoaiThaoTac == CmmsConstants.LoaiThaoTacLog.DangNhapThatBai && l.ThoiDiem >= since24h),
            NguonHienTai = currentSource,
            DiaChiIPHienTai = currentIp
        });
    }
}

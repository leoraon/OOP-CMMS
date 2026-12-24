using CMMS.Backend.Entities;
using CMMS.Backend.Helpers.Exporters;
using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.Extensions.DependencyInjection;

namespace CMMS.Backend.Services.Implementations;

/// <summary>
/// Phần A (TV2): Báo cáo BC1, BC4, BC5 và điều phối xuất Excel/PDF theo Decorator + Strategy Pattern (IReportExporter).
/// Sử dụng IDashboardQueryRepository để hoàn toàn tách biệt EF Core khỏi Service TV2.
/// </summary>
public partial class BaoCaoService : IBaoCaoService
{
    private readonly IEnumerable<IReportExporter> exporters;
    private readonly IDashboardQueryRepository _queryRepo;
    private readonly ITv1ReportQueryRepository _tv1ReportRepo;
    private readonly TimeProvider _timeProvider;

    private DateTime LocalNow => _timeProvider.GetLocalNow().DateTime;

    [ActivatorUtilitiesConstructor]
    public BaoCaoService(
        IEnumerable<IReportExporter> exporters,
        IDashboardQueryRepository queryRepo,
        ITv1ReportQueryRepository tv1ReportRepo,
        TimeProvider? timeProvider = null)
    {
        this.exporters = exporters;
        _queryRepo = queryRepo;
        _tv1ReportRepo = tv1ReportRepo;
        _timeProvider = timeProvider ?? TimeProvider.System;
    }

    internal BaoCaoService(
        CmmsDbContext db,
        IEnumerable<IReportExporter> exporters,
        TimeProvider? timeProvider = null)
        : this(exporters, new EfDashboardQueryRepository(db), new EfTv1ReportQueryRepository(db), timeProvider) { }

    internal BaoCaoService(
        IEnumerable<IReportExporter> exporters,
        IDashboardQueryRepository queryRepo,
        TimeProvider? timeProvider = null)
        : this(exporters, queryRepo, null!, timeProvider) { }

    public async Task<ApiResponse<Bc1TongHopDto>> GetBc1TongHopAsync(ReportFilterReq filter)
    {
        if (!TryNormalizeRange(filter, out var start, out var end, out var rangeErr))
            return ApiResponse<Bc1TongHopDto>.Fail(rangeErr!);

        var tbStatuses = await _queryRepo.GetEquipmentStatusesAsync();
        var ycStatuses = await _queryRepo.GetRequestStatusesInRangeAsync(start, end);
        var wos = await _queryRepo.GetWorkOrdersInRangeAsync(start, end);

        var pmClosed = wos
            .Where(l => l.LoaiLenh == CmmsConstants.LoaiLenh.BaoTriPhongNgua && l.TrangThaiLenh == CmmsConstants.TrangThaiLenh.DaDong)
            .ToList();
        int dungHan = pmClosed.Count(l => l.ThoiDiemThucTeKetThuc.HasValue && l.ThoiDiemThucTeKetThuc.Value <= l.ThoiGianDuKienKetThuc);
        int treHan = pmClosed.Count - dungHan;
        double tyLe = pmClosed.Count > 0 ? Math.Round(dungHan * 100.0 / pmClosed.Count, 1) : 100.0;

        var completedAssignments = await _queryRepo.GetCompletedAssignmentsInRangeAsync(start, end);
        decimal tongGioCong = completedAssignments.Sum(a => a.ActualHours);

        var incidentReports = await _queryRepo.GetIncidentReportsInRangeWithFaultAndWoAsync(start, end);
        double tongDungMay = Math.Round(incidentReports.Sum(b =>
            b.CoDungMay && b.ThoiDiemXayRa.HasValue && b.ThoiDiemKhoiPhuc.HasValue
                ? Math.Max(0, (b.ThoiDiemKhoiPhuc.Value - b.ThoiDiemXayRa.Value).TotalHours)
                : 0), 2);

        decimal tongXuat = await _queryRepo.GetConfirmedPartUsageTotalInRangeAsync(start, end);

        return ApiResponse<Bc1TongHopDto>.Ok(new Bc1TongHopDto
        {
            TuNgay = start,
            DenNgay = end,
            ThietBiTheoTrangThai = tbStatuses.GroupBy(x => x).Select(g => new TrangThaiCountDto { TrangThai = g.Key, SoLuong = g.Count() }).ToList(),
            YeuCauTheoTrangThai = ycStatuses.GroupBy(x => x).Select(g => new TrangThaiCountDto { TrangThai = g.Key, SoLuong = g.Count() }).ToList(),
            LenhTheoLoai = wos.GroupBy(l => l.LoaiLenh).Select(g => new TrangThaiCountDto { TrangThai = g.Key, SoLuong = g.Count() }).ToList(),
            LenhTheoTrangThai = wos.GroupBy(l => l.TrangThaiLenh).Select(g => new TrangThaiCountDto { TrangThai = g.Key, SoLuong = g.Count() }).ToList(),
            SoKeHoachPmDungHan = dungHan,
            SoKeHoachPmTreHan = treHan,
            TyLePmDungHanPhanTram = tyLe,
            TongGioCongKtv = tongGioCong,
            TongGioDungMaySuCo = tongDungMay,
            TongSoLuongPhuTungXuat = tongXuat
        });
    }

    public async Task<ApiResponse<List<Bc4SuCoMaLoiDto>>> GetBc4SuCoTheoMaLoiAsync(ReportFilterReq filter)
    {
        if (!TryNormalizeRange(filter, out var start, out var end, out var rangeErr))
            return ApiResponse<List<Bc4SuCoMaLoiDto>>.Fail(rangeErr!);

        var items = await _queryRepo.GetIncidentReportsInRangeWithFaultAndWoAsync(start, end);

        var result = items
            .GroupBy(b => new { b.MaLoiChinhThucId, b.MaLoiChinhThuc.TenLoaiSuCo })
            .Select(g => new Bc4SuCoMaLoiDto
            {
                MaLoiId = g.Key.MaLoiChinhThucId,
                TenLoaiSuCo = g.Key.TenLoaiSuCo,
                SoLanXayRa = g.Count(),
                TongGioDungMay = Math.Round(g.Sum(b =>
                    b.CoDungMay && b.ThoiDiemXayRa.HasValue && b.ThoiDiemKhoiPhuc.HasValue
                        ? Math.Max(0, (b.ThoiDiemKhoiPhuc.Value - b.ThoiDiemXayRa.Value).TotalHours)
                        : 0), 2),
                DanhSachNguyenNhanGoc = g.Select(b => b.NguyenNhanGocRe).Distinct().ToList()
            })
            .OrderByDescending(x => x.SoLanXayRa)
            .ThenByDescending(x => x.TongGioDungMay)
            .ToList();

        return ApiResponse<List<Bc4SuCoMaLoiDto>>.Ok(result);
    }

    public async Task<ApiResponse<Bc5KhoiLuongKtvDto>> GetBc5KhoiLuongKtvAsync(ReportFilterReq filter)
    {
        if (!TryNormalizeRange(filter, out var start, out var end, out var rangeErr))
            return ApiResponse<Bc5KhoiLuongKtvDto>.Fail(rangeErr!);

        var items = await _queryRepo.GetCompletedAssignmentsInRangeAsync(start, end);

        var byKtv = items
            .GroupBy(a => new { a.Id, EmpName = a.EmpName ?? string.Empty, UnitName = a.UnitName ?? string.Empty })
            .Select(g => new Bc5KtvItemDto
            {
                NhanVienId = g.Key.Id,
                HoTen = g.Key.EmpName,
                TenDonVi = g.Key.UnitName,
                SoLenhThamGia = g.Select(x => x.LenhBaoTriId).Distinct(StringComparer.OrdinalIgnoreCase).Count(),
                TongGioCong = g.Sum(x => x.ActualHours)
            })
            .OrderByDescending(x => x.TongGioCong)
            .ToList();

        var byDept = items
            .GroupBy(a => new { UnitId = a.UnitId ?? string.Empty, UnitName = a.UnitName ?? string.Empty })
            .Select(g => new Bc5BoPhanItemDto
            {
                DonViId = g.Key.UnitId,
                TenDonVi = g.Key.UnitName,
                SoLuotThamGia = g.Select(x => (Id: x.Id.ToUpperInvariant(), Wo: x.LenhBaoTriId.ToUpperInvariant())).Distinct().Count(),
                TongGioCong = g.Sum(x => x.ActualHours)
            })
            .OrderByDescending(x => x.TongGioCong)
            .ToList();

        return ApiResponse<Bc5KhoiLuongKtvDto>.Ok(new Bc5KhoiLuongKtvDto
        {
            TheoKyThuatVien = byKtv,
            TheoBoPhan = byDept
        });
    }

    public async Task<(bool Ok, byte[] Bytes, string ContentType, string FileName, string Error)> ExportAsync(
        string reportCode, string format, ReportFilterReq filter)
    {
        var exporter = exporters.FirstOrDefault(e => e.FormatName.Equals(format.Trim(), StringComparison.OrdinalIgnoreCase));
        if (exporter == null)
            return (false, [], string.Empty, string.Empty, $"Không hỗ trợ định dạng xuất '{format}' (chỉ hỗ trợ Excel, PDF).");

        var code = reportCode.Trim().ToUpperInvariant();
        string title;
        List<string> headers;
        List<List<string>> rows = [];

        switch (code)
        {
            case "BC1":
                var r1 = await GetBc1TongHopAsync(filter);
                if (!r1.Success || r1.Data == null) return (false, [], string.Empty, string.Empty, r1.Message);
                var bc1 = r1.Data;
                title = "BÁO CÁO TỔNG HỢP HOẠT ĐỘNG BẢO TRÌ (BC1)";
                headers = ["Chỉ tiêu thống kê", "Giá trị"];
                rows.Add(["Tỷ lệ PM hoàn thành đúng hạn (%)", $"{bc1.TyLePmDungHanPhanTram:0.0}% ({ReportFormatHelper.FormatInt(bc1.SoKeHoachPmDungHan)}/{ReportFormatHelper.FormatInt(bc1.SoKeHoachPmDungHan + bc1.SoKeHoachPmTreHan)})"]);
                rows.Add(["Tổng giờ công kỹ thuật viên", $"{ReportFormatHelper.FormatDecimal(bc1.TongGioCongKtv)} giờ"]);
                rows.Add(["Tổng thời gian dừng máy do sự cố", $"{ReportFormatHelper.FormatDouble(bc1.TongGioDungMaySuCo)} giờ"]);
                rows.Add(["Tổng số lượng phụ tùng đã xuất dùng", ReportFormatHelper.FormatDecimal(bc1.TongSoLuongPhuTungXuat)]);
                foreach (var x in bc1.ThietBiTheoTrangThai) rows.Add([$"Thiết bị [{FormatTrangThaiThietBi(x.TrangThai)}]", ReportFormatHelper.FormatInt(x.SoLuong)]);
                foreach (var x in bc1.YeuCauTheoTrangThai) rows.Add([$"Yêu cầu báo hỏng [{FormatTrangThaiYeuCau(x.TrangThai)}]", ReportFormatHelper.FormatInt(x.SoLuong)]);
                foreach (var x in bc1.LenhTheoLoai) rows.Add([$"Lệnh theo loại [{FormatLoaiLenh(x.TrangThai)}]", ReportFormatHelper.FormatInt(x.SoLuong)]);
                foreach (var x in bc1.LenhTheoTrangThai) rows.Add([$"Lệnh theo trạng thái [{FormatTrangThaiLenh(x.TrangThai)}]", ReportFormatHelper.FormatInt(x.SoLuong)]);
                break;

            case "BC2":
                var r2 = await GetBc2DanhSachThietBiAsync(filter);
                if (!r2.Success || r2.Data == null) return (false, [], string.Empty, string.Empty, r2.Message);
                var bc2 = r2.Data;
                title = "BÁO CÁO DANH SÁCH VÀ TÌNH TRẠNG THIẾT BỊ (BC2)";
                headers = ["Mã TB", "Tên thiết bị", "Nhóm", "Vị trí", "Bộ phận QL", "Tuổi (ngày)", "Trạng thái"];
                rows = bc2.Select(x => new List<string> { x.ThietBiId, x.TenThietBi, x.TenNhomThietBi, x.TenViTriLapDat, x.TenBoPhanQuanLy, ReportFormatHelper.FormatInt(x.TuoiThoNgay), FormatTrangThaiThietBi(x.TrangThaiVanHanh) }).ToList();
                break;

            case "BC3":
                var r3 = await GetBc3TienDoPmAsync(filter);
                if (!r3.Success || r3.Data == null) return (false, [], string.Empty, string.Empty, r3.Message);
                var bc3 = r3.Data;
                title = "BÁO CÁO TIẾN ĐỘ BẢO TRÌ PHÒNG NGỪA (BC3)";
                headers = ["Mã KH", "Tên kế hoạch", "Thiết bị", "Đến hạn", "Mã lệnh", "Kết quả"];
                rows = bc3.Select(x => new List<string> { x.KeHoachId, x.TenKeHoach, x.TenThietBi, x.NgayDenHanTiepTheo.ToString("dd/MM/yyyy"), x.LenhBaoTriId ?? "-", FormatNhomKetQuaPm(x.NhomKetQua) }).ToList();
                break;

            case "BC4":
                var r4 = await GetBc4SuCoTheoMaLoiAsync(filter);
                if (!r4.Success || r4.Data == null) return (false, [], string.Empty, string.Empty, r4.Message);
                var bc4 = r4.Data;
                title = "BÁO CÁO TẦN SUẤT SỰ CỐ THEO MÃ LỖI (BC4)";
                headers = ["Mã lỗi", "Loại sự cố", "Số lần", "Tổng giờ dừng máy", "Nguyên nhân gốc tiêu biểu"];
                rows = bc4.Select(x => new List<string> { x.MaLoiId, x.TenLoaiSuCo, ReportFormatHelper.FormatInt(x.SoLanXayRa), ReportFormatHelper.FormatDouble(x.TongGioDungMay), string.Join(" | ", x.DanhSachNguyenNhanGoc.Take(2)) }).ToList();
                break;

            case "BC5":
                var r5 = await GetBc5KhoiLuongKtvAsync(filter);
                if (!r5.Success || r5.Data == null) return (false, [], string.Empty, string.Empty, r5.Message);
                var bc5 = r5.Data;
                title = "BÁO CÁO KHỐI LƯỢNG CÔNG VIỆC VÀ GIỜ CÔNG KTV (BC5)";
                headers = ["Mã NV", "Họ tên KTV", "Đơn vị", "Số lệnh / lượt tham gia", "Tổng giờ công"];
                rows = bc5.TheoKyThuatVien.Select(x => new List<string> { x.NhanVienId, x.HoTen, x.TenDonVi, ReportFormatHelper.FormatInt(x.SoLenhThamGia), ReportFormatHelper.FormatDecimal(x.TongGioCong) }).ToList();
                foreach (var bp in bc5.TheoBoPhan)
                    rows.Add(["[TỔNG BỘ PHẬN]", bp.DonViId, bp.TenDonVi, ReportFormatHelper.FormatInt(bp.SoLuotThamGia), ReportFormatHelper.FormatDecimal(bp.TongGioCong)]);
                break;

            case "BC6":
                var r6 = await GetBc6TonKhoToiThieuAsync(filter);
                if (!r6.Success || r6.Data == null) return (false, [], string.Empty, string.Empty, r6.Message);
                var bc6 = r6.Data;
                title = "BÁO CÁO TỒN KHO VÀ PHỤ TÙNG DƯỚI MỨC TỐI THIỂU (BC6)";
                headers = ["Mã PT", "Tên phụ tùng", "ĐVT", "Tồn hiện có", "Đang dự trù", "Khả dụng", "Tối thiểu", "Cảnh báo"];
                rows = bc6.Select(x => new List<string> { x.PhuTungId, x.TenPhuTung, x.DonViTinh, ReportFormatHelper.FormatDecimal(x.SoLuongTonHienCo), ReportFormatHelper.FormatDecimal(x.SoLuongDangDuTru), ReportFormatHelper.FormatDecimal(x.TonKhoKhaDung), ReportFormatHelper.FormatDecimal(x.MucTonToiThieu), x.IsDuoiMucToiThieu ? "DƯỚI TỐI THIỂU" : "Đủ" }).ToList();
                break;

            case "BC7":
                var r7 = await GetBc7XuatTonDoiChieuAsync(filter);
                if (!r7.Success || r7.Data == null) return (false, [], string.Empty, string.Empty, r7.Message);
                var bc7 = r7.Data;
                title = "BÁO CÁO XUẤT - TỒN VÀ ĐỐI CHIẾU DỰ TRÙ - THỰC DÙNG (BC7)";
                if (bc7.DoiChieuDuTruThucDung.Count > 0)
                {
                    headers = ["Phiếu xuất", "Lệnh BT", "Mã PT", "Tên phụ tùng", "KTV khai báo", "Dự trù", "Thực dùng", "Chênh lệch", "Giải trình"];
                    rows = bc7.DoiChieuDuTruThucDung.Select(x => new List<string> { x.PhieuXuatId, x.LenhBaoTriId, x.PhuTungId, x.TenPhuTung, x.TenNguoiKhaiBao ?? "-", ReportFormatHelper.FormatDecimal(x.SoLuongDuTru), ReportFormatHelper.FormatDecimal(x.SoLuongThucDung), ReportFormatHelper.FormatSignedDelta(x.ChenhLech), x.GhiChuGiaiTrinh ?? "" }).ToList();
                }
                else
                {
                    headers = ["Mã PT", "Tên phụ tùng", "ĐVT", "Tổng bổ sung", "Tổng xuất dùng", "Tồn cuối kỳ"];
                    rows = bc7.BienDongTheoPhuTung.Select(x => new List<string> { x.PhuTungId, x.TenPhuTung, x.DonViTinh, ReportFormatHelper.FormatDecimal(x.TongBoSung), ReportFormatHelper.FormatDecimal(x.TongXuatDung), ReportFormatHelper.FormatDecimal(x.TonCuoiKyHienCo) }).ToList();
                }
                break;

            default:
                return (false, [], string.Empty, string.Empty, "Mã báo cáo không hợp lệ (chấp nhận BC1..BC7).");
        }

        TryNormalizeRange(filter, out var nStart, out var nEnd, out _);
        var subtitle = $"Kỳ dữ liệu: {nStart:dd/MM/yyyy} – {nEnd:dd/MM/yyyy} | Xuất lúc: {LocalNow:dd/MM/yyyy HH:mm}";
        var bytes = exporter.Export(title, subtitle, headers, rows);
        var fileName = $"{code}_CMMS_{LocalNow:yyyyMMdd_HHmm}.{exporter.FileExtension.TrimStart('.')}";
        return (true, bytes, exporter.ContentType, fileName, string.Empty);
    }

    private static string FormatTrangThaiThietBi(string status) => status switch
    {
        CmmsConstants.TrangThaiThietBi.DangHoatDong => "Đang hoạt động",
        CmmsConstants.TrangThaiThietBi.DungDoSuCo => "Dừng do sự cố",
        CmmsConstants.TrangThaiThietBi.DangBaoTri => "Đang bảo trì",
        CmmsConstants.TrangThaiThietBi.DuPhong => "Dự phòng",
        CmmsConstants.TrangThaiThietBi.NgungSuDung => "Ngừng sử dụng",
        _ => status
    };

    private static string FormatTrangThaiYeuCau(string status) => status switch
    {
        CmmsConstants.TrangThaiYeuCau.ChoTiepNhan => "Chờ tiếp nhận",
        CmmsConstants.TrangThaiYeuCau.DaPheDuyet => "Đã phê duyệt",
        CmmsConstants.TrangThaiYeuCau.TuChoi => "Từ chối",
        CmmsConstants.TrangThaiYeuCau.DangXuLy => "Đang xử lý",
        CmmsConstants.TrangThaiYeuCau.HoanThanh => "Hoàn thành",
        CmmsConstants.TrangThaiYeuCau.DaHuy => "Đã hủy",
        _ => status
    };

    private static string FormatLoaiLenh(string type) => type switch
    {
        CmmsConstants.LoaiLenh.BaoTriSuCo => "Bảo trì sự cố",
        CmmsConstants.LoaiLenh.BaoTriPhongNgua => "Bảo trì phòng ngừa",
        _ => type
    };

    private static string FormatTrangThaiLenh(string status) => status switch
    {
        CmmsConstants.TrangThaiLenh.MoiTao => "Mới tạo",
        CmmsConstants.TrangThaiLenh.DaPhanCong => "Đã phân công",
        CmmsConstants.TrangThaiLenh.DangThucHien => "Đang thực hiện",
        CmmsConstants.TrangThaiLenh.TamDung => "Tạm dừng",
        CmmsConstants.TrangThaiLenh.DaHoanThanh => "Đã hoàn thành",
        CmmsConstants.TrangThaiLenh.DaNghiemThu => "Đã nghiệm thu",
        CmmsConstants.TrangThaiLenh.DaDong => "Đã đóng",
        CmmsConstants.TrangThaiLenh.DaHuy => "Đã hủy",
        _ => status
    };

    private static string FormatNhomKetQuaPm(string status) => status switch
    {
        "HoanThanhDungHan" => "Hoàn thành đúng hạn",
        "HoanThanhTreHan" => "Hoàn thành trễ hạn",
        "DangQuaHan" => "Đang quá hạn",
        "ChuaThucHien" => "Chưa thực hiện",
        _ => status
    };

    internal static bool TryNormalizeRange(ReportFilterReq filter, out DateTime start, out DateTime end, out string? error)
    {
        start = filter.TuNgay.Date;
        end = filter.DenNgay.TimeOfDay == TimeSpan.Zero
            ? filter.DenNgay.Date.AddDays(1).AddTicks(-1)
            : filter.DenNgay;
        if (filter.TuNgay.Date > filter.DenNgay.Date || start > end)
        {
            error = "Từ ngày không được lớn hơn đến ngày.";
            return false;
        }
        error = null;
        return true;
    }
}

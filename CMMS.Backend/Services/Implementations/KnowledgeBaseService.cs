using System.Text.RegularExpressions;
using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Helpers.Exporters;
using CMMS.Backend.Helpers.Search;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Events;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.Domain.Abstractions;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Services.Implementations;

public sealed class KnowledgeBaseService(
    IKnowledgeBaseRepository repo,
    IUnitOfWork uow,
    ISearchScoringStrategy searchStrategy,
    DocumentSubmissionValidator documentValidator,
    IDomainEventBus eventBus,
    IAuditWriter audit,
    IEnumerable<IReportExporter> exporters,
    TimeProvider? timeProvider = null) : IKnowledgeBaseService
{
    private readonly TimeProvider _timeProvider = timeProvider ?? TimeProvider.System;
    private DateTime LocalNow => _timeProvider.GetLocalNow().DateTime;

    public async Task<ApiResponse<List<FaultCodeDetailDto>>> SearchFaultCodesAsync(
        string? query,
        string? nhomThietBiId = null,
        string? phanHeKyThuat = null,
        string? trangThaiDuyet = null)
    {
        var items = await repo.QueryFaultCodesAsync(nhomThietBiId, phanHeKyThuat, trangThaiDuyet);
        var hasQuery = !string.IsNullOrWhiteSpace(query);

        var mapped = new List<FaultCodeDetailDto>(items.Count);
        foreach (var item in items)
        {
            var match = searchStrategy.Evaluate(
                query,
                item.TenLoaiSuCo,
                item.MoTaDauHieu,
                item.MaLoiId,
                item.HuongDanXuLyNhanh,
                item.BienPhapPhongNguaChuan,
                item.NhomThietBi?.TenNhom);

            if (hasQuery && !match.IsMatch)
                continue;

            mapped.Add(MapFaultDto(item, hasQuery ? match.Score : 0, match.MatchedTerms));
        }

        var ordered = hasQuery
            ? mapped.OrderByDescending(x => x.MatchScore)
                .ThenBy(x => x.TrangThaiDuyet == CmmsConstants.TrangThaiDuyetMaLoi.DaDuyet ? 0 : 1)
                .ThenBy(x => x.MaLoiId)
                .ToList()
            : mapped;

        return ApiResponse<List<FaultCodeDetailDto>>.Ok(ordered);
    }

    public async Task<IReadOnlyList<FaultCodeDetailDto>> SuggestFaultCodesAsync(
        string naturalQuery,
        string? nhomThietBiId = null,
        CancellationToken ct = default)
    {
        var res = await SearchFaultCodesAsync(
            naturalQuery,
            nhomThietBiId,
            phanHeKyThuat: null,
            trangThaiDuyet: CmmsConstants.TrangThaiDuyetMaLoi.DaDuyet);

        return res.Data?
            .Where(x => !string.Equals(x.MaLoiId, CmmsConstants.MaLoiHeThong.ChuaPhanLoai, StringComparison.OrdinalIgnoreCase))
            .Take(5)
            .ToList() ?? [];
    }

    public Task<ApiResponse<FaultCodeDetailDto>> CreateApprovedFaultCodeAsync(
        FaultCodeProposeReq req,
        string actorNhanVienId,
        int actorTaiKhoanId)
        => CreateFaultCodeInternalAsync(req, actorNhanVienId, actorTaiKhoanId, directApprove: true);

    public Task<ApiResponse<FaultCodeDetailDto>> ProposeFaultCodeAsync(
        FaultCodeProposeReq req,
        string actorNhanVienId,
        int actorTaiKhoanId)
        => CreateFaultCodeInternalAsync(req, actorNhanVienId, actorTaiKhoanId, directApprove: false);

    private async Task<ApiResponse<FaultCodeDetailDto>> CreateFaultCodeInternalAsync(
        FaultCodeProposeReq req,
        string actorNhanVienId,
        int actorTaiKhoanId,
        bool directApprove)
    {
        if (string.IsNullOrWhiteSpace(req.TenLoaiSuCo) || string.IsNullOrWhiteSpace(req.MoTaDauHieu))
            return ApiResponse<FaultCodeDetailDto>.Fail("Bắt buộc nhập tên loại sự cố và mô tả dấu hiệu nhận biết.");

        var tenSuCo = req.TenLoaiSuCo.Trim();
        var moTa = req.MoTaDauHieu.Trim();
        if (tenSuCo.Length > 100)
            return ApiResponse<FaultCodeDetailDto>.Fail("Tên loại sự cố tối đa 100 ký tự.");
        if (moTa.Length > 255)
            return ApiResponse<FaultCodeDetailDto>.Fail("Mô tả dấu hiệu tối đa 255 ký tự.");

        string code;
        if (string.IsNullOrWhiteSpace(req.MaLoiId))
        {
            code = await ResolveUniqueAutoFaultCodeAsync(tenSuCo);
        }
        else
        {
            code = req.MaLoiId.Trim().ToUpperInvariant();
            if (code.Length > 20)
                return ApiResponse<FaultCodeDetailDto>.Fail("Mã lỗi chuẩn hóa tối đa 20 ký tự.");
            if (await repo.FaultCodeExistsAsync(code))
                return ApiResponse<FaultCodeDetailDto>.Fail($"Mã lỗi '{code}' đã tồn tại trong danh mục.");
        }

        if (!string.IsNullOrWhiteSpace(req.NhomThietBiId) && !await repo.EquipmentGroupExistsAsync(req.NhomThietBiId.Trim()))
            return ApiResponse<FaultCodeDetailDto>.Fail($"Nhóm thiết bị '{req.NhomThietBiId}' không tồn tại.");

        if (req.MucUuTienMacDinhId.HasValue && !await repo.PriorityExistsAsync(req.MucUuTienMacDinhId.Value))
            return ApiResponse<FaultCodeDetailDto>.Fail($"Mức ưu tiên '{req.MucUuTienMacDinhId}' không tồn tại.");

        var phanHe = NormalizePhanHe(req.PhanHeKyThuat);
        var defaultOrigin = directApprove
            ? CmmsConstants.NguonGocMaLoi.ManualNsx
            : CmmsConstants.NguonGocMaLoi.ThucTeXuong;
        var nguonGoc = NormalizeNguonGoc(req.NguonGocMaLoi, defaultOrigin);
        var now = LocalNow;

        var entity = directApprove
            ? DANH_MUC_MA_LOI.CreateApproved(
                code,
                tenSuCo,
                moTa,
                req.NhomThietBiId,
                phanHe,
                nguonGoc,
                req.MucUuTienMacDinhId,
                req.HuongDanXuLyNhanh,
                req.BienPhapPhongNguaChuan,
                actorNhanVienId,
                now)
            : DANH_MUC_MA_LOI.ProposeByTechnician(
                code,
                tenSuCo,
                moTa,
                req.NhomThietBiId,
                phanHe,
                nguonGoc,
                req.MucUuTienMacDinhId,
                req.HuongDanXuLyNhanh,
                req.BienPhapPhongNguaChuan,
                actorNhanVienId,
                now);

        var auditLabel = documentValidator.ValidateAndBuildAuditLabel(entity);
        await repo.AddFaultCodeAsync(entity);
        await uow.SaveChangesAsync();

        if (directApprove)
        {
            await audit.WriteAsync(
                actorTaiKhoanId > 0 ? actorTaiKhoanId : null,
                CmmsConstants.LoaiThaoTacLog.PheDuyetMaLoi,
                entity.MaLoiId,
                $"Tạo & phê duyệt chuẩn hóa mã lỗi {auditLabel}.");

            var savedApproved = await repo.GetFaultCodeDetailedAsync(entity.MaLoiId) ?? entity;
            return ApiResponse<FaultCodeDetailDto>.Ok(
                MapFaultDto(savedApproved, 0, []),
                "Đã thêm và áp dụng chính thức mã lỗi chuẩn hóa mới.");
        }

        await eventBus.PublishAsync(new FaultCodeProposedEvent(entity.MaLoiId, entity.TenLoaiSuCo, actorNhanVienId, now));
        await audit.WriteAsync(
            actorTaiKhoanId > 0 ? actorTaiKhoanId : null,
            CmmsConstants.LoaiThaoTacLog.DeXuatMaLoi,
            entity.MaLoiId,
            $"Đề xuất mã lỗi mới {auditLabel} từ hiện trường chờ Trưởng bộ phận duyệt.");

        var saved = await repo.GetFaultCodeDetailedAsync(entity.MaLoiId) ?? entity;
        return ApiResponse<FaultCodeDetailDto>.Ok(
            MapFaultDto(saved, 0, []),
            "Đã gửi đề xuất mã lỗi mới (trạng thái ChoDuyet).");
    }

    public async Task<ApiResponse<FaultCodeDetailDto>> ReviewFaultCodeAsync(
        string maLoiId,
        FaultCodeApproveReq req,
        string actorNhanVienId,
        int actorTaiKhoanId)
    {
        var entity = await repo.GetFaultCodeDetailedAsync(maLoiId.Trim().ToUpperInvariant());
        if (entity is null)
            return ApiResponse<FaultCodeDetailDto>.Fail($"Không tìm thấy mã lỗi '{maLoiId}'.");

        if (req.TenLoaiSuCo is not null && req.TenLoaiSuCo.Trim().Length > 100)
            return ApiResponse<FaultCodeDetailDto>.Fail("Tên loại sự cố tối đa 100 ký tự.");
        if (req.MoTaDauHieu is not null && req.MoTaDauHieu.Trim().Length > 255)
            return ApiResponse<FaultCodeDetailDto>.Fail("Mô tả dấu hiệu tối đa 255 ký tự.");

        if (!string.IsNullOrWhiteSpace(req.NhomThietBiId) && !await repo.EquipmentGroupExistsAsync(req.NhomThietBiId.Trim()))
            return ApiResponse<FaultCodeDetailDto>.Fail($"Nhóm thiết bị '{req.NhomThietBiId}' không tồn tại.");

        if (req.MucUuTienMacDinhId < 0)
            return ApiResponse<FaultCodeDetailDto>.Fail($"Mức ưu tiên '{req.MucUuTienMacDinhId}' không hợp lệ.");

        if (req.MucUuTienMacDinhId is > 0 && !await repo.PriorityExistsAsync(req.MucUuTienMacDinhId.Value))
            return ApiResponse<FaultCodeDetailDto>.Fail($"Mức ưu tiên '{req.MucUuTienMacDinhId}' không tồn tại.");

        var priorStatus = entity.TrangThaiDuyet;
        var now = LocalNow;
        if (req.PheDuyet)
        {
            if (entity.IsSystemFallback && !string.IsNullOrWhiteSpace(req.NhomThietBiId))
                return ApiResponse<FaultCodeDetailDto>.Fail(
                    $"Không thể giới hạn nhóm thiết bị cho mã lỗi dự phòng toàn hệ thống '{CmmsConstants.MaLoiHeThong.ChuaPhanLoai}'.");

            entity.Approve(
                actorNhanVienId,
                now,
                req.TenLoaiSuCo,
                req.MoTaDauHieu,
                req.NhomThietBiId,
                req.PhanHeKyThuat is null ? null : NormalizePhanHe(req.PhanHeKyThuat),
                req.NguonGocMaLoi is null ? null : NormalizeNguonGoc(req.NguonGocMaLoi, entity.NguonGocMaLoi),
                req.MucUuTienMacDinhId,
                req.HuongDanXuLyNhanh,
                req.BienPhapPhongNguaChuan);
        }
        else
        {
            if (entity.IsSystemFallback)
                return ApiResponse<FaultCodeDetailDto>.Fail(
                    $"Không thể ngừng áp dụng mã lỗi dự phòng hệ thống '{CmmsConstants.MaLoiHeThong.ChuaPhanLoai}'.");

            entity.Deactivate(actorNhanVienId, now);
        }

        var auditLabel = documentValidator.ValidateAndBuildAuditLabel(entity);
        await uow.SaveChangesAsync();

        var actionDesc = req.PheDuyet
            ? (priorStatus == CmmsConstants.TrangThaiDuyetMaLoi.DaDuyet
                ? $"Cập nhật chuẩn hóa mã lỗi {auditLabel}."
                : $"Phê duyệt chuẩn hóa mã lỗi {auditLabel}.")
            : $"Ngừng áp dụng mã lỗi {auditLabel}. Ghi chú: {req.GhiChuDuyet}";
        if (req.PheDuyet && !string.IsNullOrWhiteSpace(req.GhiChuDuyet))
            actionDesc = $"{actionDesc} Ghi chú: {req.GhiChuDuyet.Trim()}";

        await audit.WriteAsync(
            actorTaiKhoanId > 0 ? actorTaiKhoanId : null,
            CmmsConstants.LoaiThaoTacLog.PheDuyetMaLoi,
            entity.MaLoiId,
            actionDesc);

        var saved = await repo.GetFaultCodeDetailedAsync(entity.MaLoiId) ?? entity;
        var msg = req.PheDuyet
            ? (priorStatus == CmmsConstants.TrangThaiDuyetMaLoi.DaDuyet
                ? "Đã cập nhật chuẩn hóa mã lỗi."
                : "Đã phê duyệt áp dụng mã lỗi.")
            : "Đã chuyển mã lỗi sang trạng thái NgungApDung.";
        return ApiResponse<FaultCodeDetailDto>.Ok(MapFaultDto(saved, 0, []), msg);
    }

    public async Task<ApiResponse<KnowledgeSearchResponseDto>> SearchKnowledgeBaseAsync(
        string? query,
        string? nhomThietBiId = null,
        string? maLoiId = null)
        => ApiResponse<KnowledgeSearchResponseDto>.Ok(
            await BuildKnowledgeSearchResultAsync(query, nhomThietBiId, maLoiId, curatedFilter: true));

    public async Task<ApiResponse<KnowledgeSearchResponseDto>> ReviewClosedIncidentReportsAsync(
        string? query,
        string? nhomThietBiId = null,
        string? maLoiId = null,
        string? curationStatus = null,
        DateTime? fromDate = null,
        DateTime? toDate = null)
    {
        var normalizedStatus = curationStatus?.Trim().ToLowerInvariant();
        bool isFallbackFilter = string.Equals(
            maLoiId?.Trim(),
            CmmsConstants.MaLoiHeThong.ChuaPhanLoai,
            StringComparison.OrdinalIgnoreCase);

        bool? curatedFilter = normalizedStatus switch
        {
            "curated" or "approved" => true,
            "all" => null,
            _ => isFallbackFilter ? null : false // Khi lọc mã dự phòng LOI-CHUA-PHAN-LOAI: không bỏ sót phiếu bất kể cờ LaBaiHocTieuBieu
        };

        bool includeNonClosedWorkOrders = isFallbackFilter && curatedFilter != true;

        return ApiResponse<KnowledgeSearchResponseDto>.Ok(
            await BuildKnowledgeSearchResultAsync(
                query,
                nhomThietBiId,
                maLoiId,
                curatedFilter,
                fromDate,
                toDate,
                includeNonClosedWorkOrders));
    }

    private async Task<KnowledgeSearchResponseDto> BuildKnowledgeSearchResultAsync(
        string? query,
        string? nhomThietBiId,
        string? maLoiId,
        bool? curatedFilter,
        DateTime? fromDate = null,
        DateTime? toDate = null,
        bool includeNonClosedWorkOrders = false)
    {
        var rawRows = await repo.QueryClosedKnowledgeRowsAsync(
            nhomThietBiId,
            maLoiId,
            curatedFilter,
            fromDate,
            toDate,
            includeNonClosedWorkOrders);
        var unclassifiedCount = await repo.CountUnclassifiedIncidentReportsAsync();
        var tokens = searchStrategy.ExtractTokens(query);
        bool hasQuery = tokens.Count > 0;

        var articles = new List<KnowledgeArticleDto>(rawRows.Count);
        foreach (var row in rawRows)
        {
            var match = searchStrategy.Evaluate(
                query,
                row.TenLoaiSuCo,
                row.MoTaHuHong,
                row.NguyenNhanGocRe,
                row.BienPhapKhacPhuc,
                row.TenThietBi,
                row.BienPhapPhongNguaChuan);

            if (hasQuery && !match.IsMatch)
                continue;

            int finalScore = hasQuery ? match.Score + (row.LaBaiHocTieuBieu ? 15 : 0) : (row.LaBaiHocTieuBieu ? 10 : 1);
            double downtimeHours = row.CoDungMay && row.ThoiDiemXayRa.HasValue && row.ThoiDiemKhoiPhuc.HasValue
                ? Math.Round(Math.Max(0, (row.ThoiDiemKhoiPhuc.Value - row.ThoiDiemXayRa.Value).TotalHours), 2)
                : 0d;

            articles.Add(new KnowledgeArticleDto
            {
                BaoCaoSuCoId = row.BaoCaoSuCoId,
                LenhBaoTriId = row.LenhBaoTriId,
                TrangThaiLenh = row.TrangThaiLenh,
                ThietBiId = row.ThietBiId,
                TenThietBi = row.TenThietBi,
                NhomThietBiId = row.NhomThietBiId,
                TenNhomThietBi = row.TenNhomThietBi,
                MaLoiId = row.MaLoiId,
                TenLoaiSuCo = row.TenLoaiSuCo,
                PhanHeKyThuat = row.PhanHeKyThuat,
                CoDungMay = row.CoDungMay,
                TongGioDungMay = downtimeHours,
                MoTaHuHong = row.MoTaHuHong,
                NguyenNhanGocRe = row.NguyenNhanGocRe,
                BienPhapKhacPhuc = row.BienPhapKhacPhuc,
                HuongDanXuLyNhanh = row.HuongDanXuLyNhanh,
                BienPhapPhongNguaChuan = row.BienPhapPhongNguaChuan,
                NguoiLapBaoCaoId = row.NguoiLapBaoCaoId,
                TenNguoiLapBaoCao = row.TenNguoiLapBaoCao,
                ThoiDiemHoanThanh = row.ThoiDiemHoanThanh,
                LaBaiHocTieuBieu = row.LaBaiHocTieuBieu,
                MatchScore = finalScore,
                MatchedTerms = match.MatchedTerms.ToList()
            });
        }

        var ordered = articles
            .OrderByDescending(a => a.MatchScore)
            .ThenByDescending(a => a.LaBaiHocTieuBieu)
            .ThenByDescending(a => a.ThoiDiemHoanThanh ?? DateTime.MinValue)
            .ToList();

        return new KnowledgeSearchResponseDto
        {
            Query = query ?? string.Empty,
            ExtractedKeywords = tokens.ToList(),
            TotalMatched = ordered.Count,
            TypicalCount = ordered.Count(a => a.LaBaiHocTieuBieu),
            UnclassifiedCount = unclassifiedCount,
            Items = ordered
        };
    }

    public async Task<ApiResponse<bool>> ToggleTypicalLessonAsync(
        long baoCaoSuCoId,
        bool laBaiHocTieuBieu,
        string actorNhanVienId,
        int actorTaiKhoanId)
    {
        var (report, woStatus) = await repo.GetIncidentReportWithWoStatusAsync(baoCaoSuCoId);
        if (report is null)
            return ApiResponse<bool>.Fail($"Không tìm thấy báo cáo sự cố ID={baoCaoSuCoId}.");

        // QT-11: Chỉ ca từ Lệnh bảo trì đã ĐÓNG mới được chọn lọc đưa vào Cơ sở tri thức chính thức
        if (woStatus != CmmsConstants.TrangThaiLenh.DaDong)
            return ApiResponse<bool>.Fail("Chỉ có thể đưa báo cáo từ Lệnh bảo trì đã hoàn tất nghiệm thu & đóng lệnh (DaDong) vào Cơ sở tri thức.");

        if (laBaiHocTieuBieu
            && string.Equals(report.MaLoiChinhThucId, CmmsConstants.MaLoiHeThong.ChuaPhanLoai, StringComparison.OrdinalIgnoreCase))
        {
            return ApiResponse<bool>.Fail(
                $"Báo cáo sự cố #{baoCaoSuCoId} ({report.LenhBaoTriId}) đang gắn mã dự phòng '{CmmsConstants.MaLoiHeThong.ChuaPhanLoai}'. Vui lòng gán lại mã lỗi chuẩn hóa trước khi đưa vào Cơ sở tri thức chính thức.");
        }

        repo.SetTypicalLessonFlag(report, laBaiHocTieuBieu);
        await uow.SaveChangesAsync();

        await audit.WriteAsync(
            actorTaiKhoanId > 0 ? actorTaiKhoanId : null,
            CmmsConstants.LoaiThaoTacLog.DanhDauBaiHocTieuBieu,
            $"BAO_CAO_SU_CO:{baoCaoSuCoId}",
            laBaiHocTieuBieu
                ? $"Chọn lọc đưa sự cố {report.LenhBaoTriId} vào Cơ sở tri thức chính thức."
                : $"Gỡ sự cố {report.LenhBaoTriId} khỏi Cơ sở tri thức chính thức.");

        return ApiResponse<bool>.Ok(
            true,
            laBaiHocTieuBieu
                ? "Đã đưa báo cáo sự cố vào Cơ sở tri thức chính thức."
                : "Đã gỡ báo cáo khỏi Cơ sở tri thức chính thức.");
    }

    public async Task<ApiResponse<bool>> ReassignIncidentFaultCodeAsync(
        long baoCaoSuCoId,
        ReassignIncidentFaultCodeReq req,
        string actorNhanVienId,
        int actorTaiKhoanId)
    {
        if (string.IsNullOrWhiteSpace(req.MaLoiMoiId))
            return ApiResponse<bool>.Fail("Vui lòng chọn mã lỗi chuẩn hóa mới để gán lại.");

        var targetCode = req.MaLoiMoiId.Trim().ToUpperInvariant();
        if (string.Equals(targetCode, CmmsConstants.MaLoiHeThong.ChuaPhanLoai, StringComparison.OrdinalIgnoreCase))
            return ApiResponse<bool>.Fail(
                $"Vui lòng chọn mã lỗi chuẩn hóa cụ thể thay vì mã dự phòng hệ thống '{CmmsConstants.MaLoiHeThong.ChuaPhanLoai}'.");

        var targetFault = await repo.GetFaultCodeDetailedAsync(targetCode);
        if (targetFault is null)
            return ApiResponse<bool>.Fail($"Mã lỗi '{targetCode}' không tồn tại trong danh mục.");

        if (targetFault.TrangThaiDuyet != CmmsConstants.TrangThaiDuyetMaLoi.DaDuyet)
            return ApiResponse<bool>.Fail(
                $"Mã lỗi '{targetCode}' đang ở trạng thái '{targetFault.TrangThaiDuyet}', chỉ được gán lại sang mã lỗi đã phê duyệt (DaDuyet).");

        var (report, woStatus) = await repo.GetIncidentReportWithWoStatusAsync(baoCaoSuCoId);
        if (report is null)
            return ApiResponse<bool>.Fail($"Không tìm thấy báo cáo sự cố ID={baoCaoSuCoId}.");

        if (woStatus == CmmsConstants.TrangThaiLenh.DaHuy)
            return ApiResponse<bool>.Fail("Không thể gán lại mã lỗi cho báo cáo thuộc lệnh bảo trì đã hủy.");

        var oldCode = report.MaLoiChinhThucId;
        if (string.Equals(oldCode, targetCode, StringComparison.OrdinalIgnoreCase))
            return ApiResponse<bool>.Fail($"Báo cáo sự cố #{baoCaoSuCoId} đã mang mã lỗi '{targetCode}' rồi.");

        // Dùng phương thức UpdateReport có sẵn của BAO_CAO_SU_CO (bảo toàn 100% trường dữ liệu khác, không chỉnh sửa POCO TV1)
        report.UpdateReport(
            targetCode,
            report.CoDungMay,
            report.ThoiDiemXayRa,
            report.ThoiDiemKhoiPhuc,
            report.MoTaHuHong,
            report.NguyenNhanGocRe,
            report.MucDoAnhHuongPhanTram,
            report.BienPhapKhacPhuc,
            report.NguoiLapBaoCaoId);

        await uow.SaveChangesAsync();

        var notePart = string.IsNullOrWhiteSpace(req.GhiChu) ? string.Empty : $" Ghi chú: {req.GhiChu.Trim()}";
        await audit.WriteAsync(
            actorTaiKhoanId > 0 ? actorTaiKhoanId : null,
            CmmsConstants.LoaiThaoTacLog.PheDuyetMaLoi,
            $"BAO_CAO_SU_CO:{baoCaoSuCoId}",
            $"Gán lại mã lỗi báo cáo sự cố #{baoCaoSuCoId} ({report.LenhBaoTriId}) bởi {actorNhanVienId}: {oldCode} → {targetCode}.{notePart}");

        return ApiResponse<bool>.Ok(
            true,
            $"Đã gán lại mã lỗi cho báo cáo #{baoCaoSuCoId} ({report.LenhBaoTriId}): {oldCode} → {targetCode}.");
    }

    public async Task<(bool Success, byte[] Bytes, string ContentType, string FileName, string ErrorMessage)> ExportKnowledgeReportAsync(
        string format,
        string? query,
        string? nhomThietBiId,
        string? maLoiId)
    {
        var exporter = exporters.FirstOrDefault(e =>
            string.Equals(e.FormatName, format.Trim(), StringComparison.OrdinalIgnoreCase));
        if (exporter is null)
            return (false, [], string.Empty, string.Empty, $"Không hỗ trợ định dạng kết xuất '{format}'.");

        var search = await BuildKnowledgeSearchResultAsync(query, nhomThietBiId, maLoiId, curatedFilter: true);
        var rowsData = search.Items;

        var title = "CƠ SỞ TRI THỨC BẢO TRÌ & HỌC LIỆU SỰ CỐ ĐÃ CHỌN LỌC";
        var subtitle = $"Từ khóa: {(string.IsNullOrWhiteSpace(query) ? "(Tất cả)" : query)} | Số bài học chuẩn hóa: {rowsData.Count}";
        var headers = new List<string>
        {
            "Lệnh BT", "Thiết bị", "Mã lỗi", "Loại sự cố", "Phân hệ",
            "Hiện tượng hư hỏng", "Nguyên nhân gốc rễ", "Biện pháp khắc phục", "Phòng ngừa chuẩn", "Tiêu biểu"
        };
        var rows = rowsData.Select(x => new List<string>
        {
            x.LenhBaoTriId,
            x.TenThietBi,
            x.MaLoiId,
            x.TenLoaiSuCo,
            x.PhanHeKyThuat,
            x.MoTaHuHong,
            x.NguyenNhanGocRe,
            x.BienPhapKhacPhuc,
            x.BienPhapPhongNguaChuan ?? "-",
            x.LaBaiHocTieuBieu ? "Tiêu biểu" : ""
        }).ToList();

        var bytes = exporter.Export(title, subtitle, headers, rows);
        var fileName = $"Co_So_Tri_Thuc_Bao_Tri_{LocalNow:yyyyMMdd_HHmm}.{exporter.FileExtension.TrimStart('.')}";
        return (true, bytes, exporter.ContentType, fileName, string.Empty);
    }

    private async Task<string> ResolveUniqueAutoFaultCodeAsync(string tenLoaiSuCo)
    {
        var baseCode = BuildStandardFaultCode(tenLoaiSuCo);
        if (!await repo.FaultCodeExistsAsync(baseCode))
            return baseCode;

        for (int suffix = 2; suffix <= 999; suffix++)
        {
            var tail = $"-{suffix}";
            var maxPrefixLen = 20 - tail.Length;
            var prefix = baseCode.Length > maxPrefixLen ? baseCode[..maxPrefixLen].TrimEnd('-') : baseCode;
            var candidate = $"{prefix}{tail}";
            if (!await repo.FaultCodeExistsAsync(candidate))
                return candidate;
        }

        return $"LOI-{Guid.NewGuid():N}"[..20].ToUpperInvariant();
    }

    private static string BuildStandardFaultCode(string tenLoaiSuCo)
    {
        var norm = TextSearchHelper.Normalize(tenLoaiSuCo).ToUpperInvariant();
        var slug = Regex.Replace(norm, @"[^A-Z0-9]+", "-").Trim('-');
        if (string.IsNullOrWhiteSpace(slug)) slug = "SU-CO-MOI";
        var combined = $"LOI-{slug}";
        return combined.Length > 20 ? combined[..20].TrimEnd('-') : combined;
    }

    private static string NormalizePhanHe(string? input)
        => input?.Trim() switch
        {
            CmmsConstants.PhanHeKyThuat.CoKhi or
            CmmsConstants.PhanHeKyThuat.Dien or
            CmmsConstants.PhanHeKyThuat.ThuyLuc or
            CmmsConstants.PhanHeKyThuat.KhiNen or
            CmmsConstants.PhanHeKyThuat.DieuKhienCnc or
            CmmsConstants.PhanHeKyThuat.Nhiet or
            CmmsConstants.PhanHeKyThuat.Chung => input.Trim(),
            _ => CmmsConstants.PhanHeKyThuat.CoKhi
        };

    private static string NormalizeNguonGoc(string? input, string fallback)
        => input?.Trim() switch
        {
            CmmsConstants.NguonGocMaLoi.ManualNsx or
            CmmsConstants.NguonGocMaLoi.TieuChuanIso or
            CmmsConstants.NguonGocMaLoi.PhanTichFmea or
            CmmsConstants.NguonGocMaLoi.ThucTeXuong => input.Trim(),
            _ => fallback
        };

    private static FaultCodeDetailDto MapFaultDto(DANH_MUC_MA_LOI m, int score, IReadOnlyList<string> matchedTerms) => new()
    {
        MaLoiId = m.MaLoiId,
        TenLoaiSuCo = m.TenLoaiSuCo,
        MoTaDauHieu = m.MoTaDauHieu,
        NhomThietBiId = m.NhomThietBiId,
        TenNhomThietBi = m.NhomThietBi?.TenNhom,
        PhanHeKyThuat = m.PhanHeKyThuat,
        NguonGocMaLoi = m.NguonGocMaLoi,
        MucUuTienMacDinhId = m.MucUuTienMacDinhId,
        TenMucUuTienMacDinh = m.MucUuTienMacDinh?.TenMucUuTien,
        HuongDanXuLyNhanh = m.HuongDanXuLyNhanh,
        BienPhapPhongNguaChuan = m.BienPhapPhongNguaChuan,
        TrangThaiDuyet = m.TrangThaiDuyet,
        NguoiDeXuatId = m.NguoiDeXuatId,
        TenNguoiDeXuat = m.NguoiDeXuat?.HoTen,
        NguoiDuyetId = m.NguoiDuyetId,
        TenNguoiDuyet = m.NguoiDuyet?.HoTen,
        NgayCapNhat = m.NgayCapNhat,
        MatchScore = score,
        MatchedTerms = matchedTerms.ToList()
    };
}

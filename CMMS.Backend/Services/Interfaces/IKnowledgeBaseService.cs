using CMMS.Backend.Services.Contracts;
using CMMS.Shared.DTOs;
using CMMS.Shared.DTOs.Common;

namespace CMMS.Backend.Services.Interfaces;

public interface IKnowledgeBaseService : IKnowledgeBaseQueryPort
{
    Task<ApiResponse<List<FaultCodeDetailDto>>> SearchFaultCodesAsync(
        string? query,
        string? nhomThietBiId = null,
        string? phanHeKyThuat = null,
        string? trangThaiDuyet = null);

    Task<ApiResponse<FaultCodeDetailDto>> CreateApprovedFaultCodeAsync(
        FaultCodeProposeReq req,
        string actorNhanVienId,
        int actorTaiKhoanId);

    Task<ApiResponse<FaultCodeDetailDto>> ProposeFaultCodeAsync(
        FaultCodeProposeReq req,
        string actorNhanVienId,
        int actorTaiKhoanId);

    Task<ApiResponse<FaultCodeDetailDto>> ReviewFaultCodeAsync(
        string maLoiId,
        FaultCodeApproveReq req,
        string actorNhanVienId,
        int actorTaiKhoanId);

    Task<ApiResponse<KnowledgeSearchResponseDto>> SearchKnowledgeBaseAsync(
        string? query,
        string? nhomThietBiId = null,
        string? maLoiId = null);

    Task<ApiResponse<KnowledgeSearchResponseDto>> ReviewClosedIncidentReportsAsync(
        string? query,
        string? nhomThietBiId = null,
        string? maLoiId = null,
        string? curationStatus = null,
        DateTime? fromDate = null,
        DateTime? toDate = null);

    Task<ApiResponse<bool>> ToggleTypicalLessonAsync(
        long baoCaoSuCoId,
        bool laBaiHocTieuBieu,
        string actorNhanVienId,
        int actorTaiKhoanId);

    Task<ApiResponse<bool>> ReassignIncidentFaultCodeAsync(
        long baoCaoSuCoId,
        ReassignIncidentFaultCodeReq req,
        string actorNhanVienId,
        int actorTaiKhoanId);

    Task<(bool Success, byte[] Bytes, string ContentType, string FileName, string ErrorMessage)> ExportKnowledgeReportAsync(
        string format,
        string? query,
        string? nhomThietBiId,
        string? maLoiId);
}

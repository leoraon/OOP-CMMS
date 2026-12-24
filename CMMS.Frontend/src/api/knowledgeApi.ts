import client, { mediaHelper } from './client';
import { ApiResponse } from '../types/common';
import {
  FaultCodeApproveReq,
  FaultCodeDetailDto,
  FaultCodeProposeReq,
  KnowledgeSearchResponseDto,
  MarkTypicalLessonReq,
  ReassignIncidentFaultCodeReq,
} from '../types/knowledge';

export const knowledgeApi = {
  async searchFaultCodes(params?: {
    keyword?: string;
    nhomThietBiId?: string;
    phanHeKyThuat?: string;
    trangThaiDuyet?: string;
  }): Promise<ApiResponse<FaultCodeDetailDto[]>> {
    const res = await client.get<ApiResponse<FaultCodeDetailDto[]>>('/api/maloi/nang-cao', {
      params,
    });
    return res.data;
  },

  async createApprovedFaultCode(req: FaultCodeProposeReq): Promise<ApiResponse<FaultCodeDetailDto>> {
    const res = await client.post<ApiResponse<FaultCodeDetailDto>>('/api/maloi', req);
    return res.data;
  },

  async proposeFaultCode(req: FaultCodeProposeReq): Promise<ApiResponse<FaultCodeDetailDto>> {
    const res = await client.post<ApiResponse<FaultCodeDetailDto>>('/api/maloi/de-xuat', req);
    return res.data;
  },

  async reviewFaultCode(
    id: string,
    req: FaultCodeApproveReq
  ): Promise<ApiResponse<FaultCodeDetailDto>> {
    const res = await client.put<ApiResponse<FaultCodeDetailDto>>(
      `/api/maloi/${encodeURIComponent(id)}/duyet`,
      req
    );
    return res.data;
  },

  async searchKnowledgeBase(params?: {
    keyword?: string;
    nhomThietBiId?: string;
    maLoiId?: string;
  }): Promise<ApiResponse<KnowledgeSearchResponseDto>> {
    const res = await client.get<ApiResponse<KnowledgeSearchResponseDto>>(
      '/api/trithuc/tim-kiem',
      { params }
    );
    return res.data;
  },

  async reviewClosedReports(params?: {
    keyword?: string;
    nhomThietBiId?: string;
    maLoiId?: string;
    trangThaiTriThuc?: 'pending' | 'curated' | 'all';
    tuNgay?: string;
    denNgay?: string;
  }): Promise<ApiResponse<KnowledgeSearchResponseDto>> {
    const res = await client.get<ApiResponse<KnowledgeSearchResponseDto>>(
      '/api/trithuc/ra-soat-bao-cao',
      { params }
    );
    return res.data;
  },

  async toggleTypicalLesson(
    baoCaoSuCoId: number,
    laBaiHocTieuBieu: boolean
  ): Promise<ApiResponse<boolean>> {
    const body: MarkTypicalLessonReq = { laBaiHocTieuBieu };
    const res = await client.put<ApiResponse<boolean>>(
      `/api/trithuc/baocao-suco/${baoCaoSuCoId}/tieu-bieu`,
      body
    );
    return res.data;
  },

  async reassignIncidentFaultCode(
    baoCaoSuCoId: number,
    req: ReassignIncidentFaultCodeReq
  ): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/trithuc/baocao-suco/${baoCaoSuCoId}/gan-ma-loi`,
      req
    );
    return res.data;
  },

  async exportKnowledge(
    format: 'excel' | 'pdf',
    params?: {
      keyword?: string;
      nhomThietBiId?: string;
      maLoiId?: string;
    }
  ): Promise<boolean> {
    const ext = format === 'pdf' ? 'pdf' : 'xlsx';
    return mediaHelper.downloadFile('/api/trithuc/export', `Co_So_Tri_Thuc_Bao_Tri.${ext}`, {
      params: { format, ...params },
    });
  },
};

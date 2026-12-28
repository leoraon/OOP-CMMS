import client, { mediaHelper } from './client';
import { ApiResponse } from '../types/common';
import { PhuTungDto } from '../types/catalog';
import { ThietBiListDto } from '../types/equipmentMaintenance';
import {
  Bc1TongHopDto,
  Bc3TienDoPmItemDto,
  Bc4SuCoMaLoiDto,
  Bc5KhoiLuongKtvDto,
  Bc7XuatTonDoiChieuDto,
  DashboardSummaryDto,
  ExportFormatType,
  ReportCodeType,
  ReportFilterReq,
} from '../types/inventoryReport';

export const reportApi = {
  // 6.1 Giám sát hoạt động bảo trì tức thời (Dashboard Realtime)
  async getDashboardSummary(): Promise<ApiResponse<DashboardSummaryDto>> {
    const res = await client.get<ApiResponse<DashboardSummaryDto>>(
      '/api/dashboard/summary'
    );
    return res.data;
  },

  // 6.2 & 6.3 Lập 7 báo cáo quản trị (BC1 đến BC7)
  async getBc1(filter: ReportFilterReq): Promise<ApiResponse<Bc1TongHopDto>> {
    const res = await client.get<ApiResponse<Bc1TongHopDto>>('/api/baocao/bc1', {
      params: filter,
    });
    return res.data;
  },

  async getBc2(filter: ReportFilterReq): Promise<ApiResponse<ThietBiListDto[]>> {
    const res = await client.get<ApiResponse<ThietBiListDto[]>>('/api/baocao/bc2', {
      params: filter,
    });
    return res.data;
  },

  async getBc3(filter: ReportFilterReq): Promise<ApiResponse<Bc3TienDoPmItemDto[]>> {
    const res = await client.get<ApiResponse<Bc3TienDoPmItemDto[]>>('/api/baocao/bc3', {
      params: filter,
    });
    return res.data;
  },

  async getBc4(filter: ReportFilterReq): Promise<ApiResponse<Bc4SuCoMaLoiDto[]>> {
    const res = await client.get<ApiResponse<Bc4SuCoMaLoiDto[]>>('/api/baocao/bc4', {
      params: filter,
    });
    return res.data;
  },

  async getBc5(filter: ReportFilterReq): Promise<ApiResponse<Bc5KhoiLuongKtvDto>> {
    const res = await client.get<ApiResponse<Bc5KhoiLuongKtvDto>>('/api/baocao/bc5', {
      params: filter,
    });
    return res.data;
  },

  async getBc6(filter: ReportFilterReq): Promise<ApiResponse<PhuTungDto[]>> {
    const res = await client.get<ApiResponse<PhuTungDto[]>>('/api/baocao/bc6', {
      params: filter,
    });
    return res.data;
  },

  async getBc7(filter: ReportFilterReq): Promise<ApiResponse<Bc7XuatTonDoiChieuDto>> {
    const res = await client.get<ApiResponse<Bc7XuatTonDoiChieuDto>>('/api/baocao/bc7', {
      params: filter,
    });
    return res.data;
  },

  // 6.4 Kết xuất báo cáo (Excel .xlsx / PDF .pdf)
  async exportReport(
    reportCode: ReportCodeType,
    format: ExportFormatType,
    filter: ReportFilterReq
  ): Promise<boolean> {
    const ext = format === 'excel' ? 'xlsx' : 'pdf';
    return mediaHelper.downloadFile(
      `/api/baocao/${encodeURIComponent(reportCode)}/export`,
      `${reportCode}_${new Date().toISOString().slice(0, 10)}.${ext}`,
      {
        params: {
          format,
          ...filter,
        },
      }
    );
  },
};

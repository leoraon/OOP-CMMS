import client from './client';
import { ApiResponse } from '../types/common';
import {
  PublicFiltersDto,
  PublicOverviewDto,
  PublicThietBiDetailDto,
  PublicThietBiItemDto,
} from '../types/public';

export const publicApi = {
  async getOverview(): Promise<ApiResponse<PublicOverviewDto>> {
    const res = await client.get<ApiResponse<PublicOverviewDto>>('/api/public/overview');
    return res.data;
  },

  async getFilters(): Promise<ApiResponse<PublicFiltersDto>> {
    const res = await client.get<ApiResponse<PublicFiltersDto>>('/api/public/filters');
    return res.data;
  },

  async searchThietBi(params: {
    keyword?: string;
    viTriId?: string;
    nhomId?: string;
    trangThai?: string;
    tree?: boolean;
  }): Promise<ApiResponse<PublicThietBiItemDto[]>> {
    const res = await client.get<ApiResponse<PublicThietBiItemDto[]>>('/api/public/thietbi', {
      params,
    });
    return res.data;
  },

  async getDetail(id: string): Promise<ApiResponse<PublicThietBiDetailDto>> {
    const res = await client.get<ApiResponse<PublicThietBiDetailDto>>(
      `/api/public/thietbi/${encodeURIComponent(id)}`
    );
    return res.data;
  },

  getAnhUrl(id: string): string {
    return `/api/public/thietbi/${encodeURIComponent(id)}/anh`;
  },

  getTaiLieuUrl(id: string): string {
    return `/api/public/thietbi/${encodeURIComponent(id)}/tai-lieu`;
  },
};

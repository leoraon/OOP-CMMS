import client from './client';
import { ApiResponse } from '../types/common';
import {
  BaoCaoSuCoDto,
  BaoCaoSuCoUpsertReq,
  DoiLichLenhReq,
  DuyetYeuCauReq,
  KeHoachBaoTriDto,
  KeHoachUpsertReq,
  KetQuaChecklistDto,
  KetQuaChecklistItemReq,
  KetThucLenhReq,
  KhaiBaoThucDungReq,
  LenhBaoTriDetailDto,
  LenhBaoTriDto,
  LichBaoTriDuKienItemDto,
  LichSuBaoTriThietBiDto,
  NghiemThuLenhReq,
  PhanCongKtvDto,
  PhanCongKtvReq,
  PhieuDuTruXuatDto,
  SyncWorkOrdersResultDto,
  TaoLenhTuYeuCauReq,
  TaoPhieuDuTruReq,
  TaoSuaYeuCauReq,
  YeuCauBaoTriDto,
} from '../types/equipmentMaintenance';

export const maintenanceApi = {
  // 4.1 Tiếp nhận & Xử lý yêu cầu sự cố (/api/yeucau)
  async getYeuCaus(params?: {
    trangThai?: string;
    nguoiBaoId?: string;
    chiQuaHan?: boolean;
  }): Promise<ApiResponse<YeuCauBaoTriDto[]>> {
    const res = await client.get<ApiResponse<YeuCauBaoTriDto[]>>('/api/yeucau', {
      params,
    });
    return res.data;
  },

  async createYeuCau(req: TaoSuaYeuCauReq): Promise<ApiResponse<YeuCauBaoTriDto>> {
    const res = await client.post<ApiResponse<YeuCauBaoTriDto>>('/api/yeucau', req);
    return res.data;
  },

  async updateYeuCau(
    id: string,
    req: TaoSuaYeuCauReq
  ): Promise<ApiResponse<YeuCauBaoTriDto>> {
    const res = await client.put<ApiResponse<YeuCauBaoTriDto>>(
      `/api/yeucau/${encodeURIComponent(id)}`,
      req
    );
    return res.data;
  },

  async huyYeuCau(id: string): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/yeucau/${encodeURIComponent(id)}/huy`
    );
    return res.data;
  },

  async duyetHoacTuChoiYeuCau(
    id: string,
    req: DuyetYeuCauReq
  ): Promise<ApiResponse<YeuCauBaoTriDto>> {
    const res = await client.put<ApiResponse<YeuCauBaoTriDto>>(
      `/api/yeucau/${encodeURIComponent(id)}/duyet`,
      req
    );
    return res.data;
  },

  async uploadAnhSuCo(file: File): Promise<ApiResponse<string>> {
    const fd = new FormData();
    fd.append('file', file);
    const res = await client.post<ApiResponse<string>>('/api/yeucau/upload-anh', fd);
    return res.data;
  },

  getAnhSuCoUrl(id: string): string {
    return `/api/yeucau/${encodeURIComponent(id)}/anh`;
  },

  // 4.2 Quản lý kế hoạch bảo trì phòng ngừa (/api/kehoach)
  async getKeHoachs(params?: {
    thietBiId?: string;
    trangThai?: string;
    chiQuaHan?: boolean;
  }): Promise<ApiResponse<KeHoachBaoTriDto[]>> {
    const res = await client.get<ApiResponse<KeHoachBaoTriDto[]>>('/api/kehoach', {
      params,
    });
    return res.data;
  },

  async createKeHoach(req: KeHoachUpsertReq): Promise<ApiResponse<KeHoachBaoTriDto>> {
    const res = await client.post<ApiResponse<KeHoachBaoTriDto>>('/api/kehoach', req);
    return res.data;
  },

  async updateKeHoach(
    id: string,
    req: KeHoachUpsertReq
  ): Promise<ApiResponse<KeHoachBaoTriDto>> {
    const res = await client.put<ApiResponse<KeHoachBaoTriDto>>(
      `/api/kehoach/${encodeURIComponent(id)}`,
      req
    );
    return res.data;
  },

  async updateTrangThaiKeHoach(
    id: string,
    trangThaiMoi: string
  ): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/kehoach/${encodeURIComponent(id)}/trang-thai`,
      null,
      { params: { trangThaiMoi } }
    );
    return res.data;
  },

  async getLichSuKeHoach(id: string): Promise<ApiResponse<LichSuBaoTriThietBiDto[]>> {
    const res = await client.get<ApiResponse<LichSuBaoTriThietBiDto[]>>(
      `/api/kehoach/${encodeURIComponent(id)}/lich-su`
    );
    return res.data;
  },

  async getLichDuKien(params?: {
    tuNgay?: string;
    denNgay?: string;
    thietBiId?: string;
    nhomThietBiId?: string;
  }): Promise<ApiResponse<LichBaoTriDuKienItemDto[]>> {
    const res = await client.get<ApiResponse<LichBaoTriDuKienItemDto[]>>(
      '/api/kehoach/du-kien',
      { params }
    );
    return res.data;
  },

  async syncWorkOrders(): Promise<ApiResponse<SyncWorkOrdersResultDto>> {
    const res = await client.post<ApiResponse<SyncWorkOrdersResultDto>>(
      '/api/kehoach/sync-work-orders'
    );
    return res.data;
  },

  // 4.3 & 4.4 Điều phối, Thực hiện & Nghiệm thu Lệnh bảo trì (/api/lenh)
  async getLenhBaoTris(params?: {
    loaiLenh?: string;
    trangThai?: string;
    thietBiId?: string;
    ktvId?: string;
    tuNgay?: string;
    denNgay?: string;
  }): Promise<ApiResponse<LenhBaoTriDto[]>> {
    const res = await client.get<ApiResponse<LenhBaoTriDto[]>>('/api/lenh', {
      params,
    });
    return res.data;
  },

  async getLenhDetail(id: string): Promise<ApiResponse<LenhBaoTriDetailDto>> {
    const res = await client.get<ApiResponse<LenhBaoTriDetailDto>>(
      `/api/lenh/${encodeURIComponent(id)}`
    );
    return res.data;
  },

  async taoLenhTuYeuCau(req: TaoLenhTuYeuCauReq): Promise<ApiResponse<LenhBaoTriDto>> {
    const res = await client.post<ApiResponse<LenhBaoTriDto>>(
      '/api/lenh/tu-yeu-cau',
      req
    );
    return res.data;
  },

  async doiLichLenh(id: string, req: DoiLichLenhReq): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/lenh/${encodeURIComponent(id)}/doi-lich`,
      req
    );
    return res.data;
  },

  async phanCongKtv(
    id: string,
    req: PhanCongKtvReq
  ): Promise<ApiResponse<PhanCongKtvDto>> {
    const res = await client.post<ApiResponse<PhanCongKtvDto>>(
      `/api/lenh/${encodeURIComponent(id)}/phan-cong`,
      req
    );
    return res.data;
  },

  async huyPhanCongKtv(phanCongId: number): Promise<ApiResponse<boolean>> {
    const res = await client.delete<ApiResponse<boolean>>(
      `/api/lenh/phan-cong/${phanCongId}`
    );
    return res.data;
  },

  async batDauLenh(id: string): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/lenh/${encodeURIComponent(id)}/bat-dau`
    );
    return res.data;
  },

  async tamDungLenh(id: string, lyDoTamDung: string): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/lenh/${encodeURIComponent(id)}/tam-dung`,
      { lyDoTamDung }
    );
    return res.data;
  },

  async tiepTucLenh(id: string): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/lenh/${encodeURIComponent(id)}/tiep-tuc`
    );
    return res.data;
  },

  async ketThucLenh(id: string, req: KetThucLenhReq = {}): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/lenh/${encodeURIComponent(id)}/ket-thuc`,
      req
    );
    return res.data;
  },

  async luuKetQuaChecklist(
    id: string,
    items: KetQuaChecklistItemReq[]
  ): Promise<ApiResponse<KetQuaChecklistDto[]>> {
    const res = await client.post<ApiResponse<KetQuaChecklistDto[]>>(
      `/api/lenh/${encodeURIComponent(id)}/checklist-ketqua`,
      items
    );
    return res.data;
  },

  async luuBaoCaoSuCo(
    id: string,
    req: BaoCaoSuCoUpsertReq
  ): Promise<ApiResponse<BaoCaoSuCoDto>> {
    const res = await client.post<ApiResponse<BaoCaoSuCoDto>>(
      `/api/lenh/${encodeURIComponent(id)}/baocao-suco`,
      req
    );
    return res.data;
  },

  async nghiemThuLenh(id: string, req: NghiemThuLenhReq): Promise<ApiResponse<boolean>> {
    const res = await client.post<ApiResponse<boolean>>(
      `/api/lenh/${encodeURIComponent(id)}/nghiem-thu`,
      req
    );
    return res.data;
  },

  async dongLenh(id: string): Promise<ApiResponse<boolean>> {
    const res = await client.post<ApiResponse<boolean>>(
      `/api/lenh/${encodeURIComponent(id)}/dong-lenh`
    );
    return res.data;
  },

  async huyLenh(id: string, lyDoHuy?: string): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/lenh/${encodeURIComponent(id)}/huy`,
      { lyDoHuy }
    );
    return res.data;
  },

  // 4.3.4 & 4.4.4 Phiếu dự trù & xuất dùng phụ tùng theo lệnh (/api/phieuxuat)
  async taoPhieuDuTru(req: TaoPhieuDuTruReq): Promise<ApiResponse<PhieuDuTruXuatDto>> {
    const res = await client.post<ApiResponse<PhieuDuTruXuatDto>>(
      '/api/phieuxuat/du-tru',
      req
    );
    return res.data;
  },

  async huyPhieuDuTru(phieuXuatId: string): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/phieuxuat/${encodeURIComponent(phieuXuatId)}/huy`
    );
    return res.data;
  },

  async khaiBaoThucDung(
    phieuXuatId: string,
    req: KhaiBaoThucDungReq
  ): Promise<ApiResponse<PhieuDuTruXuatDto>> {
    const res = await client.put<ApiResponse<PhieuDuTruXuatDto>>(
      `/api/phieuxuat/${encodeURIComponent(phieuXuatId)}/khai-bao`,
      req
    );
    return res.data;
  },

  async duyetVuotDuTru(
    phieuXuatId: string,
    laPheDuyet: boolean,
    ghiChu?: string
  ): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/phieuxuat/${encodeURIComponent(phieuXuatId)}/duyet-vuot`,
      { laPheDuyet, ghiChu }
    );
    return res.data;
  },

  async xacNhanXuatDung(phieuXuatId: string): Promise<ApiResponse<boolean>> {
    const res = await client.put<ApiResponse<boolean>>(
      `/api/phieuxuat/${encodeURIComponent(phieuXuatId)}/xac-nhan-xuat`
    );
    return res.data;
  },
};

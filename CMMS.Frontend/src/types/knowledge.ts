export const FALLBACK_FAULT_CODE_ID = 'LOI-CHUA-PHAN-LOAI';

export const isSystemFallbackFaultCode = (maLoiId?: string | null): boolean =>
  (maLoiId ?? '').trim().toUpperCase() === FALLBACK_FAULT_CODE_ID;

export const PhanHeKyThuatLabelMap: Record<string, { label: string; color: string }> = {
  CoKhi: { label: 'Cơ khí', color: 'blue' },
  Dien: { label: 'Điện - Điện tử', color: 'gold' },
  ThuyLuc: { label: 'Thủy lực', color: 'cyan' },
  KhiNen: { label: 'Khí nén', color: 'geekblue' },
  DieuKhienCNC: { label: 'Điều khiển CNC / PLC', color: 'purple' },
  Nhiet: { label: 'Nhiệt - Làm mát', color: 'volcano' },
  Chung: { label: 'Chung / Đa phân hệ', color: 'default' },
};

export const NguonGocMaLoiLabelMap: Record<string, { label: string; color: string }> = {
  ManualNSX: { label: 'Tài liệu NSX (OEM)', color: 'cyan' },
  TieuChuanISO: { label: 'Tiêu chuẩn ISO', color: 'geekblue' },
  PhanTichFMEA: { label: 'Phân tích FMEA', color: 'purple' },
  ThucTeXuong: { label: 'Thực tế hiện trường', color: 'orange' },
};

export const TrangThaiDuyetMaLoiMetaMap: Record<string, { text: string; color: string }> = {
  ChoDuyet: { text: 'Chờ phê duyệt', color: 'warning' },
  DaDuyet: { text: 'Đã duyệt áp dụng', color: 'success' },
  NgungApDung: { text: 'Ngừng áp dụng', color: 'default' },
};

export interface FaultCodeDetailDto {
  maLoiId: string;
  tenLoaiSuCo: string;
  moTaDauHieu: string;
  nhomThietBiId?: string | null;
  tenNhomThietBi?: string | null;
  phanHeKyThuat: string;
  nguonGocMaLoi: string;
  mucUuTienMacDinhId?: number | null;
  tenMucUuTienMacDinh?: string | null;
  huongDanXuLyNhanh?: string | null;
  bienPhapPhongNguaChuan?: string | null;
  trangThaiDuyet: string;
  nguoiDeXuatId?: string | null;
  tenNguoiDeXuat?: string | null;
  nguoiDuyetId?: string | null;
  tenNguoiDuyet?: string | null;
  ngayCapNhat?: string | null;
  matchScore: number;
  matchedTerms: string[];
}

export interface FaultCodeProposeReq {
  maLoiId?: string | null;
  tenLoaiSuCo: string;
  moTaDauHieu: string;
  nhomThietBiId?: string | null;
  phanHeKyThuat: string;
  nguonGocMaLoi: string;
  mucUuTienMacDinhId?: number | null;
  huongDanXuLyNhanh?: string | null;
  bienPhapPhongNguaChuan?: string | null;
}

export interface FaultCodeApproveReq {
  pheDuyet: boolean;
  tenLoaiSuCo?: string | null;
  moTaDauHieu?: string | null;
  nhomThietBiId?: string | null;
  phanHeKyThuat?: string | null;
  nguonGocMaLoi?: string | null;
  mucUuTienMacDinhId?: number | null;
  huongDanXuLyNhanh?: string | null;
  bienPhapPhongNguaChuan?: string | null;
  ghiChuDuyet?: string | null;
}

export interface KnowledgeArticleDto {
  baoCaoSuCoId: number;
  lenhBaoTriId: string;
  trangThaiLenh?: string;
  thietBiId: string;
  tenThietBi: string;
  nhomThietBiId?: string | null;
  tenNhomThietBi?: string | null;
  maLoiId: string;
  tenLoaiSuCo: string;
  phanHeKyThuat: string;
  coDungMay: boolean;
  tongGioDungMay: number;
  moTaHuHong: string;
  nguyenNhanGocRe: string;
  bienPhapKhacPhuc: string;
  huongDanXuLyNhanh?: string | null;
  bienPhapPhongNguaChuan?: string | null;
  nguoiLapBaoCaoId: string;
  tenNguoiLapBaoCao?: string | null;
  thoiDiemHoanThanh?: string | null;
  laBaiHocTieuBieu: boolean;
  matchScore: number;
  matchedTerms: string[];
}

export interface KnowledgeSearchResponseDto {
  query: string;
  extractedKeywords: string[];
  totalMatched: number;
  typicalCount: number;
  unclassifiedCount?: number;
  items: KnowledgeArticleDto[];
}

export interface MarkTypicalLessonReq {
  laBaiHocTieuBieu: boolean;
}

export interface ReassignIncidentFaultCodeReq {
  maLoiMoiId: string;
  ghiChu?: string | null;
}

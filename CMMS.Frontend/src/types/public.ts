export interface PublicOverviewDto {
  tongSoThietBi: number;
  dangHoatDong: number;
  dangBaoTri: number;
  dungDoSuCo: number;
  duPhong: number;
  ngungSuDung: number;
  soPhanXuong: number;
  soNhomThietBi: number;
  nguonTruyCap: 'LAN' | 'Internet';
  diaChiIP: string | null;
}

export interface PublicDonViOptionDto {
  donViId: string;
  tenDonVi: string;
  donViChaId: string | null;
  loaiDonVi: string;
}

export interface PublicNhomThietBiOptionDto {
  nhomThietBiId: string;
  tenNhom: string;
  laCumChiTiet: boolean;
}

export interface PublicFiltersDto {
  donVis: PublicDonViOptionDto[];
  nhomThietBis: PublicNhomThietBiOptionDto[];
  trangThais: string[];
}

export interface ThongSoThietBiDto {
  thongSoId: number;
  thietBiId: string;
  tenThongSo: string;
  giaTri: string;
  donViDo: string;
  moTa: string | null;
}

export interface PublicThietBiItemDto {
  thietBiId: string;
  tenThietBi: string;
  thietBiChaId: string | null;
  tenThietBiCha: string | null;
  nhomThietBiId: string;
  tenNhomThietBi: string;
  viTriLapDatId: string;
  tenViTriLapDat: string;
  boPhanQuanLyId: string;
  tenBoPhanQuanLy: string;
  model: string;
  serial: string;
  nhaSanXuat: string;
  ngayDuaVaoSuDung: string;
  chuKyBaoTriKhuyenNghiNgay: number;
  trangThaiVanHanh: string;
  coAnh: boolean;
  coTaiLieu: boolean;
  anhUrl: string | null;
  taiLieuUrl: string | null;
  cumCon?: PublicThietBiItemDto[];
}

export interface PublicThietBiDetailDto {
  thongTinChung: PublicThietBiItemDto;
  congDungMoTa: string;
  luuYAnToan: string | null;
  thongSoKyThuat: ThongSoThietBiDto[];
}

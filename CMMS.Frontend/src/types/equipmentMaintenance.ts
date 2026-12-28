// ============================================================================
// PHÂN HỆ 3.0: QUẢN LÝ TÀI SẢN THIẾT BỊ
// ============================================================================

export interface ThongSoThietBiDto {
  thongSoId: number;
  thietBiId: string;
  tenThongSo: string;
  giaTri: string;
  donViDo?: string | null;
  moTa?: string | null;
}

export interface ThongSoUpsertReq {
  tenThongSo: string;
  giaTri: string;
  donViDo?: string | null;
  moTa?: string | null;
}

export interface DinhMucLinhKienDto {
  dinhMucId: number;
  thietBiId: string;
  phuTungId: string;
  tenPhuTung: string;
  donViTinh: string;
  soLuongDinhMuc: number;
  thayTheDinhKy: boolean;
  viTriLapDat?: string | null;
  tonKhoKhaDung: number;
}

export interface DinhMucUpsertReq {
  thietBiId: string;
  phuTungId: string;
  soLuongDinhMuc: number;
  thayTheDinhKy: boolean;
  viTriLapDat?: string | null;
}

export interface LichSuBaoTriThietBiDto {
  lenhBaoTriId: string;
  loaiLenh: string;
  noiDungCongViec: string;
  thoiDiemThucTeBatDau?: string | null;
  thoiDiemThucTeKetThuc?: string | null;
  trangThaiLenh: string;
  tinhTrangSauBaoTri?: string | null;
  nhanXetNghiemThu?: string | null;
  maLoiChinhThucId?: string | null;
  bienPhapKhacPhuc?: string | null;
  phuTungDaThay: string[];
}

export interface ThietBiListDto {
  thietBiId: string;
  tenThietBi: string;
  thietBiChaId?: string | null;
  tenThietBiCha?: string | null;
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
  tuoiThoNgay: number;
  chuKyBaoTriKhuyenNghiNgay: number;
  trangThaiVanHanh: string;
  duongDanAnh?: string | null;
  duongDanTaiLieu?: string | null;
  cumCon?: ThietBiListDto[];
}

export interface ThietBiUpsertReq {
  thietBiId: string;
  tenThietBi: string;
  thietBiChaId?: string | null;
  nhomThietBiId: string;
  viTriLapDatId: string;
  boPhanQuanLyId: string;
  model: string;
  serial: string;
  nhaSanXuat: string;
  ngayDuaVaoSuDung: string;
  chuKyBaoTriKhuyenNghiNgay: number;
  congDungMoTa: string;
  luuYAnToan?: string | null;
  trangThaiVanHanh: string;
}

export interface PhieuLyLichThietBiDto {
  thongTinChung: ThietBiListDto;
  congDungMoTa: string;
  luuYAnToan?: string | null;
  thongSoKyThuat: ThongSoThietBiDto[];
  dinhMucLinhKien: DinhMucLinhKienDto[];
  lichSuBaoTri: LichSuBaoTriThietBiDto[];
}

// ============================================================================
// PHÂN HỆ 4.0: QUẢN LÝ VẬN HÀNH BẢO TRÌ
// ============================================================================

// 4.1 Tiếp nhận & Xử lý yêu cầu sự cố
export interface YeuCauBaoTriDto {
  yeuCauId: string;
  thietBiId: string;
  tenThietBi: string;
  nguoiBaoId: string;
  tenNguoiBao: string;
  thoiDiemGui: string;
  moTaTrieuChung: string;
  duongDanAnhSuCo?: string | null;
  mayDangDung: boolean;
  mucUuTienDeXuatId: number;
  tenMucUuTienDeXuat: string;
  maMauDeXuat: string;
  thuTuUuTienHienThi: number;
  mucUuTienChinhThucId?: number | null;
  tenMucUuTienChinhThuc?: string | null;
  maMauChinhThuc?: string | null;
  hanPhanHoi: string;
  trangThaiYeuCau: string;
  maLoiId?: string | null;
  tenLoaiSuCo?: string | null;
  nhanDinhNguyenNhanSoBo?: string | null;
  huongXuLy?: string | null;
  nguoiDuyetId?: string | null;
  tenNguoiDuyet?: string | null;
  thoiDiemDuyet?: string | null;
  lyDoTuChoi?: string | null;
  isQuaHanPhanHoi: boolean;
  phanHoiDungHan?: boolean | null;
}

export interface TaoSuaYeuCauReq {
  thietBiId: string;
  moTaTrieuChung: string;
  duongDanAnhSuCo?: string | null;
  mayDangDung: boolean;
  mucUuTienDeXuatId: number;
}

export interface DuyetYeuCauReq {
  laPheDuyet: boolean;
  maLoiId?: string | null;
  nhanDinhNguyenNhanSoBo?: string | null;
  mucUuTienChinhThucId?: number | null;
  huongXuLy?: string | null;
  lyDoTuChoi?: string | null;
}

// 4.2 Quản lý kế hoạch bảo trì phòng ngừa
export interface KeHoachBaoTriDto {
  keHoachId: string;
  tenKeHoach: string;
  thietBiId: string;
  tenThietBi: string;
  mauChecklistId: string;
  tenMauChecklist: string;
  donViChuKy: string;
  giaTriChuKy: number;
  soNgaySinhLenhTruoc: number;
  thoiGianDuKienPhut: number;
  ngayBatDauApDung: string;
  ngayHoanThanhGanNhat?: string | null;
  ngayDenHanTiepTheo: string;
  trangThaiKeHoach: string;
  moTa?: string | null;
  lenhDangMoId?: string | null;
  mocHanMoiNhat?: string | null;
  trangThaiHan: string;
}

export interface KeHoachUpsertReq {
  keHoachId: string;
  tenKeHoach: string;
  thietBiId: string;
  mauChecklistId: string;
  donViChuKy: string;
  giaTriChuKy: number;
  soNgaySinhLenhTruoc: number;
  thoiGianDuKienPhut: number;
  ngayBatDauApDung: string;
  ngayDenHanTiepTheo?: string | null;
  trangThaiKeHoach: string;
  moTa?: string | null;
}

export interface LichBaoTriDuKienItemDto {
  keHoachId: string;
  tenKeHoach: string;
  thietBiId: string;
  tenThietBi: string;
  nhomThietBiId: string;
  tenNhomThietBi: string;
  donViChuKy: string;
  giaTriChuKy: number;
  ngayDuKien: string;
  ngaySinhLenhDuKien: string;
  gioBatDauDuKien: string;
  thoiGianDuKienPhut: number;
  laKyHienTai: boolean;
  lenhDangMoId?: string | null;
  trangThaiDuKien: string;
}

export interface SyncWorkOrdersResultDto {
  soLenhMoiSinh: number;
  danhSachMaLenhMoi: string[];
}

// 4.3 & 4.4 Điều phối, Thực hiện & Nghiệm thu lệnh bảo trì
export interface PhanCongKtvDto {
  phanCongId: number;
  lenhBaoTriId: string;
  kyThuatVienId: string;
  tenKyThuatVien: string;
  caLamViec?: string | null;
  nguoiPhanCongId: string;
  thoiDiemPhanCong: string;
  khungGioBatDau: string;
  khungGioKetThuc: string;
  vaiTroTrongLenh: string;
  soGioCongThucTe: number;
  trangThaiPhanCong: string;
}

export interface PhanCongKtvReq {
  kyThuatVienId: string;
  khungGioBatDau: string;
  khungGioKetThuc: string;
  vaiTroTrongLenh: string;
  choPhepChenNgang: boolean;
  lyDoTamDung?: string | null;
}

export interface KetQuaChecklistDto {
  ketQuaId: number;
  lenhBaoTriId: string;
  hangMucId: number;
  nhomBoPhan: string;
  noiDungCongViec: string;
  kieuKetQua: string;
  giaTriMin?: number | null;
  giaTriMax?: number | null;
  donViDo?: string | null;
  giaTriDoThucTe?: number | null;
  ketLuan: string;
  nguoiKiemTraId: string;
  tenNguoiKiemTra: string;
  thoiDiemKiemTra: string;
  ghiChu?: string | null;
}

export interface KetQuaChecklistItemReq {
  hangMucId: number;
  giaTriDoThucTe?: number | null;
  ketLuan?: string | null;
  ghiChu?: string | null;
}

export interface BaoCaoSuCoDto {
  baoCaoSuCoId: number;
  lenhBaoTriId: string;
  maLoiChinhThucId: string;
  tenLoaiSuCo: string;
  coDungMay: boolean;
  thoiDiemXayRa?: string | null;
  thoiDiemKhoiPhuc?: string | null;
  tongGioDungMay: number;
  moTaHuHong: string;
  nguyenNhanGocRe: string;
  mucDoAnhHuongPhanTram: number;
  bienPhapKhacPhuc: string;
  nguoiLapBaoCaoId: string;
  tenNguoiLap: string;
  laBaiHocTieuBieu?: boolean;
}

export interface BaoCaoSuCoUpsertReq {
  maLoiChinhThucId: string;
  coDungMay: boolean;
  thoiDiemXayRa?: string | null;
  thoiDiemKhoiPhuc?: string | null;
  moTaHuHong: string;
  nguyenNhanGocRe: string;
  mucDoAnhHuongPhanTram: number;
  bienPhapKhacPhuc: string;
}

export interface ChiTietPhieuXuatDto {
  chiTietId: number;
  phuTungId: string;
  tenPhuTung: string;
  donViTinh: string;
  soLuongDuTru: number;
  soLuongThucDung?: number | null;
  chenhLech?: number | null;
  tonKhoHienCo: number;
  tonKhoKhaDung: number;
  ghiChuGiaiTrinh?: string | null;
}

export interface PhieuDuTruXuatDto {
  phieuXuatId: string;
  lenhBaoTriId: string;
  trangThaiLenh?: string | null;
  thietBiId?: string | null;
  tenThietBi?: string | null;
  noiDungCongViec?: string | null;
  nguoiLapDuTruId: string;
  tenNguoiLap: string;
  thoiDiemLap: string;
  nguoiKhaiBaoId?: string | null;
  tenNguoiKhaiBao?: string | null;
  thoiDiemKhaiBao?: string | null;
  nguoiDuyetVuotId?: string | null;
  tenNguoiDuyetVuot?: string | null;
  thoiDiemDuyetVuot?: string | null;
  nguoiXacNhanXuatId?: string | null;
  tenNguoiXacNhanXuat?: string | null;
  thoiDiemXacNhan?: string | null;
  trangThaiPhieu: string;
  ghiChu?: string | null;
  chiTiet: ChiTietPhieuXuatDto[];
}

export interface TaoPhieuDuTruReq {
  lenhBaoTriId: string;
  ghiChu?: string | null;
  chiTiet: {
    phuTungId: string;
    soLuongDuTru: number;
    ghiChuGiaiTrinh?: string | null;
  }[];
}

export interface KhaiBaoThucDungReq {
  chiTiet: {
    phuTungId: string;
    soLuongThucDung: number;
    ghiChuGiaiTrinh?: string | null;
  }[];
}

export interface LenhBaoTriDto {
  lenhBaoTriId: string;
  thietBiId: string;
  tenThietBi: string;
  loaiLenh: string;
  yeuCauId?: string | null;
  keHoachId?: string | null;
  noiDungCongViec: string;
  mucUuTienId: number;
  tenMucUuTien: string;
  maMauHienThi: string;
  thoiGianDuKienBatDau: string;
  thoiGianDuKienKetThuc: string;
  thoiDiemThucTeBatDau?: string | null;
  thoiDiemThucTeKetThuc?: string | null;
  lyDoTamDung?: string | null;
  trangThaiLenh: string;
  tinhTrangSauBaoTri?: string | null;
  nguoiBanGiaoId?: string | null;
  tenNguoiBanGiao?: string | null;
  nguoiKyNhanId?: string | null;
  tenNguoiKyNhan?: string | null;
  thoiDiemNghiemThu?: string | null;
  nhanXetNghiemThu?: string | null;
  nguoiTaoId?: string | null;
  nguoiDuyetDongId?: string | null;
  isTreHan: boolean;
}

export interface LenhBaoTriDetailDto extends LenhBaoTriDto {
  maLoiSoBoId?: string | null;
  tenLoaiSuCoSoBo?: string | null;
  thoiDiemBaoHong?: string | null;
  tongGioCongThucTe?: number;
  phanCong: PhanCongKtvDto[];
  ketQuaChecklist: KetQuaChecklistDto[];
  baoCaoSuCo?: BaoCaoSuCoDto | null;
  phieuVatTu: PhieuDuTruXuatDto[];
}

export interface TaoLenhTuYeuCauReq {
  yeuCauId: string;
  noiDungCongViec: string;
  thoiGianDuKienBatDau: string;
  thoiGianDuKienKetThuc: string;
}

export interface DoiLichLenhReq {
  thoiGianDuKienBatDau: string;
  thoiGianDuKienKetThuc: string;
}

export interface KetThucLenhReq {
  thoiDiemThucTeBatDau?: string | null;
  thoiDiemThucTeKetThuc?: string | null;
  gioCongKtv?: {
    phanCongId: number;
    soGioCongThucTe: number;
  }[];
}

export interface NghiemThuLenhReq {
  nguoiBanGiaoId: string;
  nguoiKyNhanId: string;
  tinhTrangSauBaoTri: string;
  nhanXetNghiemThu?: string | null;
}

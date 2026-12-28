export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T | null;
  warnings?: string[];
}

export const MaQuyen = {
  USER_MANAGE: 'USER_MANAGE',
  ROLE_MANAGE: 'ROLE_MANAGE',
  SYSTEM_CONFIG: 'SYSTEM_CONFIG',
  AUDIT_VIEW: 'AUDIT_VIEW',
  BACKUP_EXECUTE: 'BACKUP_EXECUTE',
  ACCOUNT_APPROVE: 'ACCOUNT_APPROVE',
  STOCK_ADJUST_APPROVE: 'STOCK_ADJUST_APPROVE',
  REPORT_VIEW_ALL: 'REPORT_VIEW_ALL',
  KPI_MONITOR: 'KPI_MONITOR',
  DEVICE_MANAGE: 'DEVICE_MANAGE',
  REQUEST_APPROVE: 'REQUEST_APPROVE',
  WO_CREATE_DISPATCH: 'WO_CREATE_DISPATCH',
  STOCK_PROPOSAL_CREATE: 'STOCK_PROPOSAL_CREATE',
  CHECKLIST_MANAGE: 'CHECKLIST_MANAGE',
  REPORT_MAINTENANCE_VIEW: 'REPORT_MAINTENANCE_VIEW',
  WO_EXECUTE: 'WO_EXECUTE',
  CHECKLIST_RECORD: 'CHECKLIST_RECORD',
  MATERIAL_DECLARE: 'MATERIAL_DECLARE',
  INCIDENT_REPORT_CREATE: 'INCIDENT_REPORT_CREATE',
  REQUEST_CREATE: 'REQUEST_CREATE',
  WO_ACCEPTANCE_SIGN: 'WO_ACCEPTANCE_SIGN',
  DEVICE_STATUS_VIEW: 'DEVICE_STATUS_VIEW',
} as const;

export type MaQuyenType = keyof typeof MaQuyen;

export const PermissionTitleMap: Record<string, string> = {
  USER_MANAGE: 'Quản lý tài khoản & Nhân sự',
  ROLE_MANAGE: 'Quản lý vai trò & Phân quyền',
  SYSTEM_CONFIG: 'Cấu hình tham số & Biểu mẫu',
  AUDIT_VIEW: 'Tra cứu nhật ký hệ thống',
  ACCOUNT_APPROVE: 'Phê duyệt kích hoạt tài khoản',
  CHECKLIST_MANAGE: 'Quản lý mẫu Checklist & Kế hoạch định kỳ',
  DEVICE_MANAGE: 'Quản lý hồ sơ thiết bị & Định mức linh kiện',
  DEVICE_STATUS_VIEW: 'Tra cứu trạng thái & Lịch sử thiết bị',
  REQUEST_CREATE: 'Lập & Theo dõi yêu cầu báo hỏng',
  REQUEST_APPROVE: 'Đánh giá & Phê duyệt yêu cầu báo hỏng',
  WO_CREATE_DISPATCH: 'Khởi tạo, Điều phối & Đóng lệnh bảo trì',
  WO_EXECUTE: 'Thực hiện lệnh bảo trì & Ghi nhận giờ công',
  CHECKLIST_RECORD: 'Ghi nhận kết quả kiểm tra Checklist',
  INCIDENT_REPORT_CREATE: 'Lập báo cáo xử lý sự cố & Dừng máy',
  WO_ACCEPTANCE_SIGN: 'Ký xác nhận nghiệm thu bàn giao thiết bị',
  MATERIAL_DECLARE: 'Khai báo phụ tùng thực tế sử dụng',
  STOCK_PROPOSAL_CREATE: 'Quản lý phụ tùng, Dự trù & Lập phiếu kho',
  STOCK_ADJUST_APPROVE: 'Phê duyệt phiếu bổ sung, Kiểm kê & Vượt dự trù',
  KPI_MONITOR: 'Giám sát bảng điều khiển vận hành (Dashboard)',
  REPORT_VIEW_ALL: 'Xem & Kết xuất toàn bộ báo cáo quản trị',
  REPORT_MAINTENANCE_VIEW: 'Xem & Kết xuất báo cáo thống kê bảo trì',
};

export const PermissionLabelMap: Record<string, string> = {
  USER_MANAGE: 'Quản lý hồ sơ nhân sự, chuyên môn KTV, đề xuất & khóa/mở khóa tài khoản',
  ROLE_MANAGE: 'Quản lý danh mục vai trò, thiết lập phân quyền & gán vai trò tài khoản',
  SYSTEM_CONFIG: 'Cấu hình mức độ ưu tiên SLA & quản lý thư viện biểu mẫu chuẩn BM-01..BM-06',
  AUDIT_VIEW: 'Tra cứu và kiểm toán nhật ký thao tác hệ thống (Mạng LAN & Internet)',
  ACCOUNT_APPROVE: 'Phê duyệt kích hoạt hoặc từ chối đề xuất cấp tài khoản mới',
  CHECKLIST_MANAGE: 'Quản lý danh mục mẫu checklist, hạng mục [Min, Max] & lập kế hoạch bảo trì định kỳ',
  DEVICE_MANAGE: 'Quản lý hồ sơ kỹ thuật thiết bị 2 cấp, thông số kỹ thuật & định mức linh kiện theo thiết bị',
  DEVICE_STATUS_VIEW: 'Tra cứu thông tin vận hành, lưu ý an toàn & lịch sử bảo trì thiết bị',
  REQUEST_CREATE: 'Lập, chỉnh sửa, hủy và theo dõi yêu cầu báo hỏng thiết bị kèm ảnh',
  REQUEST_APPROVE: 'Phân loại mã lỗi, chốt mức ưu tiên và phê duyệt/từ chối yêu cầu báo hỏng',
  WO_CREATE_DISPATCH: 'Khởi tạo, điều chỉnh lịch, phân công KTV và phê duyệt đóng lệnh bảo trì',
  WO_EXECUTE: 'Tiếp nhận và thực hiện lệnh bảo trì, ghi nhận mốc thời gian & giờ công',
  CHECKLIST_RECORD: 'Ghi nhận và cảnh báo kết quả kiểm tra checklist định kỳ',
  INCIDENT_REPORT_CREATE: 'Lập báo cáo xử lý sự cố và tính thời gian dừng máy',
  WO_ACCEPTANCE_SIGN: 'Ký xác nhận biên bản nghiệm thu bàn giao thiết bị (BM-06)',
  MATERIAL_DECLARE: 'Khai báo số lượng phụ tùng thực tế sử dụng trên lệnh bảo trì',
  STOCK_PROPOSAL_CREATE: 'Quản lý danh mục phụ tùng, dự trù/xuất dùng & lập phiếu bổ sung/kiểm kê tồn kho',
  STOCK_ADJUST_APPROVE: 'Phê duyệt phiếu bổ sung tồn kho từ kho ngoài, kiểm kê & duyệt vượt mức dự trù',
  KPI_MONITOR: 'Giám sát hoạt động bảo trì tức thời trên bảng điều khiển (Dashboard Realtime)',
  REPORT_VIEW_ALL: 'Xem, kiểm toán nhật ký từ xa và kết xuất toàn bộ báo cáo quản trị BC1–BC7',
  REPORT_MAINTENANCE_VIEW: 'Xem và kết xuất các báo cáo thống kê bảo trì BC1–BC7',
};

export const LoaiBieuMauLabelMap: Record<string, string> = {
  LyLichThietBi: 'Lý lịch thiết bị',
  BaoHong: 'Báo hỏng sự cố',
  Checklist: 'Kiểm tra định kỳ',
  LenhSuaChua: 'Lệnh bảo trì / sửa chữa',
  DuTruXuatDung: 'Dự trù & Xuất vật tư',
  NghiemThuBanGiao: 'Nghiệm thu & Bàn giao',
};

export const AccountStatusMetaMap: Record<
  string,
  { color: string; text: string }
> = {
  DangHoatDong: { color: 'success', text: 'Đang hoạt động' },
  ChoDuyet: { color: 'warning', text: 'Chờ duyệt' },
  DangKhoa: { color: 'error', text: 'Đang khóa' },
  TuChoi: { color: 'default', text: 'Từ chối' },
};

export const LoaiThaoTacLabelMap: Record<string, { label: string; color: string }> = {
  DangNhap: { label: 'Đăng nhập', color: 'green' },
  DangNhapThatBai: { label: 'Đăng nhập thất bại', color: 'red' },
  DangXuat: { label: 'Đăng xuất', color: 'default' },
  DoiMatKhau: { label: 'Đổi mật khẩu', color: 'blue' },
  CapNhatHoSoCaNhan: { label: 'Cập nhật hồ sơ cá nhân', color: 'cyan' },
  DeXuatTaiKhoan: { label: 'Đề xuất cấp tài khoản', color: 'gold' },
  PheDuyetTaiKhoan: { label: 'Phê duyệt tài khoản', color: 'green' },
  TuChoiTaiKhoan: { label: 'Từ chối tài khoản', color: 'volcano' },
  KhoaTaiKhoan: { label: 'Khóa tài khoản', color: 'red' },
  MoKhoaTaiKhoan: { label: 'Mở khóa tài khoản', color: 'teal' },
  ThayDoiPhanQuyen: { label: 'Thay đổi phân quyền', color: 'purple' },
  GanVaiTroTaiKhoan: { label: 'Gán vai trò tài khoản', color: 'geekblue' },
  QuanLyDanhMuc: { label: 'Quản lý danh mục', color: 'blue' },
  QuanLyThietBi: { label: 'Quản lý thiết bị', color: 'cyan' },
  CapNhatBieuMau: { label: 'Cập nhật biểu mẫu', color: 'geekblue' },
  BaoHongSuCo: { label: 'Báo hỏng sự cố', color: 'orange' },
  QuanLyChecklist: { label: 'Quản lý checklist', color: 'blue' },
  QuanLyKeHoachPM: { label: 'Quản lý kế hoạch định kỳ', color: 'purple' },
  DieuPhoiThucHienLenh: { label: 'Điều phối & thực hiện lệnh', color: 'processing' },
  QuanLyKhoPhuTung: { label: 'Quản lý kho phụ tùng', color: 'cyan' },
  XacNhanBoSungTonKho: { label: 'Xác nhận bổ sung tồn kho', color: 'green' },
  DieuChinhKiemKe: { label: 'Điều chỉnh kiểm kê kho', color: 'gold' },
  TuChoiCapNhatTonKho: { label: 'Từ chối cập nhật kho', color: 'volcano' },
  XacNhanXuatDung: { label: 'Xác nhận xuất dùng vật tư', color: 'teal' },
  PhatLenhBaoTri: { label: 'Phát lệnh bảo trì', color: 'blue' },
  HuyLenhBaoTri: { label: 'Hủy lệnh bảo trì', color: 'red' },
  DuyetDongLenh: { label: 'Phê duyệt đóng lệnh', color: 'green' },
  DeXuatMaLoi: { label: 'Đề xuất mã lỗi mới', color: 'gold' },
  PheDuyetMaLoi: { label: 'Phê duyệt / chuẩn hóa mã lỗi', color: 'cyan' },
  DanhDauBaiHocTieuBieu: { label: 'Đánh dấu bài học tiêu biểu', color: 'orange' },
  TraCuuTriThuc: { label: 'Tra cứu kho tri thức', color: 'geekblue' },
  ThaoTacDuLieu: { label: 'Thao tác dữ liệu', color: 'default' },
};

export const TrangThaiThietBi = {
  DangHoatDong: 'DangHoatDong',
  DangBaoTri: 'DangBaoTri',
  DungDoSuCo: 'DungDoSuCo',
  DuPhong: 'DuPhong',
  NgungSuDung: 'NgungSuDung',
} as const;

export const StatusColorMap: Record<
  string,
  { color: string; tagColor: string; bg: string; text: string }
> = {
  DangHoatDong: {
    color: '#52c41a',
    tagColor: 'success',
    bg: '#f6ffed',
    text: 'Đang hoạt động',
  },
  'Đang hoạt động': {
    color: '#52c41a',
    tagColor: 'success',
    bg: '#f6ffed',
    text: 'Đang hoạt động',
  },
  DangBaoTri: {
    color: '#fa8c16',
    tagColor: 'warning',
    bg: '#fff7e6',
    text: 'Đang bảo trì',
  },
  'Đang bảo trì': {
    color: '#fa8c16',
    tagColor: 'warning',
    bg: '#fff7e6',
    text: 'Đang bảo trì',
  },
  DungDoSuCo: {
    color: '#f5222d',
    tagColor: 'error',
    bg: '#fff1f0',
    text: 'Dừng do sự cố',
  },
  'Dừng do sự cố': {
    color: '#f5222d',
    tagColor: 'error',
    bg: '#fff1f0',
    text: 'Dừng do sự cố',
  },
  DuPhong: {
    color: '#1890ff',
    tagColor: 'processing',
    bg: '#e6f7ff',
    text: 'Dự phòng',
  },
  'Dự phòng': {
    color: '#1890ff',
    tagColor: 'processing',
    bg: '#e6f7ff',
    text: 'Dự phòng',
  },
  NgungSuDung: {
    color: '#8c8c8c',
    tagColor: 'default',
    bg: '#f5f5f5',
    text: 'Ngừng sử dụng',
  },
  'Ngừng sử dụng': {
    color: '#8c8c8c',
    tagColor: 'default',
    bg: '#f5f5f5',
    text: 'Ngừng sử dụng',
  },
};

export const LoaiDonViLabelMap: Record<string, string> = {
  PhanXuong: 'Phân xưởng',
  DayChuyen: 'Dây chuyền',
  BoPhanQuanLy: 'Bộ phận quản lý',
};

export const LoaiDonViColorMap: Record<string, string> = {
  PhanXuong: 'geekblue',
  DayChuyen: 'cyan',
  BoPhanQuanLy: 'purple',
};

export const TrangThaiNhanVienMetaMap: Record<
  string,
  { text: string; color: string }
> = {
  DangLamViec: { text: 'Đang làm việc', color: 'success' },
  DaNghiViec: { text: 'Đã nghỉ việc', color: 'default' },
};

export const CaLamViecLabelMap: Record<string, string> = {
  'Ca 1': 'Ca 1 (06:00 – 14:00)',
  'Ca 2': 'Ca 2 (14:00 – 22:00)',
  'Ca 3': 'Ca 3 (22:00 – 06:00)',
  HanhChinh: 'Ca hành chính',
};

export const TrangThaiSanSangMetaMap: Record<
  string,
  { text: string; color: string }
> = {
  SanSang: { text: 'Sẵn sàng', color: 'success' },
  DangBan: { text: 'Đang bận', color: 'warning' },
  NghiPhep: { text: 'Nghỉ phép', color: 'default' },
};

export const TrangThaiHieuLucMetaMap: Record<
  string,
  { text: string; color: string }
> = {
  DangApDung: { text: 'Đang áp dụng', color: 'success' },
  NgungApDung: { text: 'Ngừng áp dụng', color: 'default' },
};

export const KieuKetQuaLabelMap: Record<string, string> = {
  Dat_KhongDat: 'Đạt / Không đạt',
  NhapSoDo: 'Nhập số đo',
};

export const LoaiPhuTungMetaMap: Record<
  string,
  { text: string; color: string }
> = {
  CoKhi: { text: 'Cơ khí', color: 'geekblue' },
  Dien: { text: 'Điện - Tự động hóa', color: 'purple' },
  TieuHao: { text: 'Vật tư tiêu hao', color: 'cyan' },
  DungCu: { text: 'Dụng cụ bảo trì', color: 'gold' },
};

// --- Ánh xạ Enum Tiếng Việt cho Phân hệ 3.0 & 4.0 ---
export const TrangThaiYeuCauMetaMap: Record<
  string,
  { text: string; color: string }
> = {
  ChoTiepNhan: { text: 'Chờ tiếp nhận', color: 'warning' },
  DaPheDuyet: { text: 'Đã phê duyệt', color: 'processing' },
  DangXuLy: { text: 'Đang xử lý', color: 'cyan' },
  HoanThanh: { text: 'Hoàn thành', color: 'success' },
  TuChoi: { text: 'Từ chối', color: 'error' },
  DaHuy: { text: 'Đã hủy', color: 'default' },
};

export const HuongXuLyLabelMap: Record<string, string> = {
  SuaChuaKhanCap: 'Sửa chữa khẩn cấp',
  SuaChuaTheoKeHoach: 'Sửa chữa theo kế hoạch',
};

export const DonViChuKyLabelMap: Record<string, string> = {
  Ngay: 'Ngày',
  Tuan: 'Tuần',
  Thang: 'Tháng',
  Quy: 'Quý',
  Nam: 'Năm',
};

export const TrangThaiKeHoachMetaMap: Record<
  string,
  { text: string; color: string }
> = {
  DangApDung: { text: 'Đang áp dụng', color: 'success' },
  TamDung: { text: 'Tạm dừng', color: 'warning' },
  NgungApDung: { text: 'Ngừng áp dụng', color: 'default' },
};

export const TrangThaiHanKeHoachMetaMap: Record<
  string,
  { text: string; color: string }
> = {
  BinhThuong: { text: 'Trong hạn', color: 'success' },
  SapDenHan: { text: 'Sắp đến hạn', color: 'warning' },
  QuaHan_ChuaCoLenh: { text: 'Quá hạn (Chưa sinh lệnh)', color: 'error' },
  QuaHan_DangCoLenh: { text: 'Quá hạn (Đang có lệnh mở)', color: 'volcano' },
};

export const TrangThaiDuKienMetaMap: Record<
  string,
  { text: string; color: string }
> = {
  QuaHan: { text: 'Quá hạn', color: 'error' },
  SapDenHan: { text: 'Sắp đến hạn', color: 'warning' },
  DaCoLenh: { text: 'Đã sinh lệnh', color: 'processing' },
  DuKienTuongLai: { text: 'Kỳ dự kiến', color: 'default' },
};

export const LoaiLenhMetaMap: Record<
  string,
  { text: string; color: string }
> = {
  BaoTriSuCo: { text: 'Bảo trì sự cố', color: 'volcano' },
  BaoTriPhongNgua: { text: 'Bảo trì phòng ngừa', color: 'geekblue' },
};

export const TrangThaiLenhMetaMap: Record<
  string,
  { text: string; color: string }
> = {
  MoiTao: { text: 'Mới tạo', color: 'default' },
  DaPhanCong: { text: 'Đã phân công', color: 'processing' },
  DangThucHien: { text: 'Đang thực hiện', color: 'cyan' },
  TamDung: { text: 'Tạm dừng', color: 'warning' },
  DaHoanThanh: { text: 'Đã hoàn thành', color: 'blue' },
  DaNghiemThu: { text: 'Đã nghiệm thu', color: 'purple' },
  DaDong: { text: 'Đã đóng', color: 'success' },
  DaHuy: { text: 'Đã hủy', color: 'error' },
};

export const TinhTrangSauBaoTriMetaMap: Record<
  string,
  { text: string; color: string }
> = {
  DatChuan: { text: 'Đạt chuẩn vận hành', color: 'success' },
  CanTheoDoi: { text: 'Cần theo dõi thêm', color: 'warning' },
};

export const VaiTroTrongLenhLabelMap: Record<string, string> = {
  ThoChinh: 'Thợ chính',
  ThoPhu: 'Thợ phụ',
};

export const TrangThaiPhanCongMetaMap: Record<
  string,
  { text: string; color: string }
> = {
  DaGiao: { text: 'Đã giao việc', color: 'processing' },
  DangLam: { text: 'Đang thực hiện', color: 'cyan' },
  HoanThanh: { text: 'Hoàn thành', color: 'success' },
  HuyDieuChuyen: { text: 'Đã điều chuyển', color: 'default' },
};

export const KetLuanChecklistMetaMap: Record<
  string,
  { text: string; color: string }
> = {
  Dat: { text: 'Đạt', color: 'success' },
  KhongDat: { text: 'Không đạt', color: 'error' },
};

export const TrangThaiPhieuXuatMetaMap: Record<
  string,
  { text: string; color: string }
> = {
  DangDuTru: { text: 'Đang dự trù (Giữ chỗ)', color: 'processing' },
  DaKhaiBaoThucDung: { text: 'Đã khai báo thực dùng', color: 'cyan' },
  ChoDuyetVuotDuTru: { text: 'Chờ duyệt vượt dự trù', color: 'warning' },
  DaXacNhanTruTon: { text: 'Đã xác nhận xuất kho', color: 'success' },
  DaHuy: { text: 'Đã hủy', color: 'default' },
};

// --- Ánh xạ Enum Tiếng Việt cho Phân hệ 5.0 & 6.0 ---
export const LoaiCapNhatKhoMetaMap: Record<
  string,
  { text: string; color: string }
> = {
  BoSungTuKhoNgoai: { text: 'Bổ sung từ kho ngoài', color: 'geekblue' },
  DieuChinhKiemKe: { text: 'Điều chỉnh kiểm kê', color: 'purple' },
};

export const TrangThaiCapNhatKhoMetaMap: Record<
  string,
  { text: string; color: string }
> = {
  ChoXacNhan: { text: 'Chờ Quản lý xác nhận', color: 'warning' },
  DaXacNhan: { text: 'Đã xác nhận cộng/khớp tồn', color: 'success' },
  TuChoi: { text: 'Đã từ chối', color: 'error' },
};

export const NhomKetQuaPmMetaMap: Record<
  string,
  { text: string; color: string }
> = {
  HoanThanhDungHan: { text: 'Hoàn thành đúng hạn', color: 'success' },
  HoanThanhTreHan: { text: 'Hoàn thành trễ hạn', color: 'warning' },
  ChuaThucHien: { text: 'Chưa thực hiện', color: 'processing' },
  DangQuaHan: { text: 'Đang quá hạn', color: 'error' },
};

export function getStatusMeta(status?: string | null) {
  if (!status) {
    return { color: '#8c8c8c', tagColor: 'default', bg: '#f5f5f5', text: '—' };
  }
  return (
    StatusColorMap[status] || {
      color: '#8c8c8c',
      tagColor: 'default',
      bg: '#f5f5f5',
      text: status,
    }
  );
}

export function getLoaiDonViLabel(loai?: string | null): string {
  if (!loai) return '—';
  return LoaiDonViLabelMap[loai] || loai;
}

export function getCaLamViecLabel(ca?: string | null): string {
  if (!ca) return '—';
  return CaLamViecLabelMap[ca] || ca;
}

export function getKieuKetQuaLabel(kieu?: string | null): string {
  if (!kieu) return '—';
  return KieuKetQuaLabelMap[kieu] || kieu;
}

export function getLoaiPhuTungMeta(loai?: string | null): { text: string; color: string } {
  if (!loai) return { text: '—', color: 'default' };
  return LoaiPhuTungMetaMap[loai] || { text: loai, color: 'default' };
}

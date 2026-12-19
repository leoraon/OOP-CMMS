// Thông tin giới thiệu nhà máy & cấu hình hiển thị tách biệt (dễ chỉnh sửa không đụng logic)
export const SITE_CONFIG = {
  brandShort: 'CMMS Cơ khí',
  brandSub: 'Quản lý Bảo trì Thiết bị Nhà máy',
  factoryName: 'NHÀ MÁY GIA CÔNG CƠ KHÍ CHÍNH XÁC CMMS',
  factoryTagline: 'Cổng Thông tin Thiết bị Công khai (3.3) & Hệ thống Quản trị Bảo trì Trực tuyến (LAN + Internet)',
  factoryAddress: 'Khu Công nghiệp Cơ khí Trọng điểm — Phân xưởng CNC, Đột dập, Robot hàn & Động lực',
  hotline: 'Phòng Kỹ thuật – Bảo trì: (024) 3888-9999 | Email: baotri@nhamay.vn',
  publicPolicyNote: 'Chế độ Công khai chỉ hiển thị thông số kỹ thuật, hướng dẫn vận hành PDF và lưu ý an toàn máy móc. Mọi thao tác báo hỏng, xem lịch sử sửa chữa, vật tư và 6 biểu mẫu nội bộ BM-01..BM-06 yêu cầu đăng nhập tài khoản nhân sự.',
  auditPolicyNote: 'Mọi đăng nhập và thao tác thay đổi dữ liệu qua mạng LAN nội bộ hay Internet đều được máy chủ tự động ghi vết bất biến kèm địa chỉ IP.',
  demoAccounts: [
    { role: '1. Quản trị hệ thống', user: 'admin.hung', pass: '123456', note: 'Tài khoản, RBAC, Nhật ký, BM-01..06, Backup' },
    { role: '2. Quản lý nhà máy', user: 'manager.an', pass: '123456', note: 'Duyệt tài khoản, Xác nhận kho, Giám sát IP/Internet, Dashboard' },
    { role: '3. Trưởng BP bảo trì', user: 'lead.trong', pass: '123456', note: 'Duyệt báo hỏng, Lập KH PM, Điều phối KTV, Dự trù & Đóng lệnh' },
    { role: '4. Kỹ thuật viên', user: 'ktv.bale', pass: '123456', note: 'Nhận lệnh, Checklist, Báo cáo sự cố, Khai báo vật tư' },
    { role: '5. Người dùng thiết bị', user: 'op.cuong', pass: '123456', note: 'Báo hỏng kèm ảnh trên điện thoại, Ký nhận nghiệm thu BM-06' }
  ]
};

export const STATUS_META = {
  DangHoatDong: { label: 'Đang hoạt động', cls: 'badge-ok' },
  DangBaoTri: { label: 'Đang bảo trì', cls: 'badge-info' },
  DungDoSuCo: { label: 'Dừng do sự cố', cls: 'badge-danger' },
  DuPhong: { label: 'Dự phòng', cls: 'badge-warn' },
  NgungSuDung: { label: 'Ngừng sử dụng', cls: 'badge-muted' },

  ChoTiepNhan: { label: 'Chờ tiếp nhận', cls: 'badge-warn' },
  DaPheDuyet: { label: 'Đã phê duyệt', cls: 'badge-info' },
  TuChoi: { label: 'Từ chối', cls: 'badge-danger' },
  DangXuLy: { label: 'Đang xử lý', cls: 'badge-info' },
  HoanThanh: { label: 'Hoàn thành', cls: 'badge-ok' },
  DaHuy: { label: 'Đã hủy', cls: 'badge-muted' },

  MoiTao: { label: 'Mới tạo', cls: 'badge-muted' },
  DaPhanCong: { label: 'Đã phân công', cls: 'badge-info' },
  DangThucHien: { label: 'Đang thực hiện', cls: 'badge-warn' },
  TamDung: { label: 'Tạm dừng', cls: 'badge-warn' },
  DaHoanThanh: { label: 'Đã hoàn thành', cls: 'badge-info' },
  DaNghiemThu: { label: 'Đã nghiệm thu', cls: 'badge-ok' },
  DaDong: { label: 'Đã đóng', cls: 'badge-ok' },

  ChoDuyet: { label: 'Chờ duyệt', cls: 'badge-warn' },
  DangKhoa: { label: 'Đang khóa', cls: 'badge-danger' },

  ChoXacNhan: { label: 'Chờ xác nhận', cls: 'badge-warn' },
  DaXacNhan: { label: 'Đã xác nhận', cls: 'badge-ok' },
  DangDuTru: { label: 'Đang dự trù', cls: 'badge-info' },
  DaKhaiBaoThucDung: { label: 'Đã khai báo thực dùng', cls: 'badge-warn' },
  ChoDuyetVuotDuTru: { label: 'Chờ duyệt vượt dự trù', cls: 'badge-danger' },
  DaXacNhanTruTon: { label: 'Đã xuất trừ tồn', cls: 'badge-ok' },

  DangApDung: { label: 'Đang áp dụng', cls: 'badge-ok' },
  NgungApDung: { label: 'Ngừng áp dụng', cls: 'badge-muted' },
  DangLamViec: { label: 'Đang làm việc', cls: 'badge-ok' },
  DaNghiViec: { label: 'Đã nghỉ việc', cls: 'badge-muted' },

  SanSang: { label: 'Sẵn sàng', cls: 'badge-ok' },
  DangBan: { label: 'Đang bận', cls: 'badge-warn' },
  NghiPhep: { label: 'Nghỉ phép', cls: 'badge-muted' },

  Dat: { label: 'Đạt', cls: 'badge-ok' },
  KhongDat: { label: 'Không đạt', cls: 'badge-danger' },
  LAN: { label: 'LAN Nội bộ', cls: 'badge-lan' },
  Internet: { label: 'Internet Từ xa', cls: 'badge-internet' }
};

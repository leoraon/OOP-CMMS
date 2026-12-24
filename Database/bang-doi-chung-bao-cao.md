# BẢNG ĐỐI CHỨNG SỐ LIỆU KIỂM ĐỊNH BÁO CÁO (`seed_data.sql` -> `BC1..BC7` & Cơ sở học liệu `Knowledge Base`)

Tài liệu phục vụ kiểm toán hộp trắng và đối chiếu tính chính xác dữ liệu trên bộ dữ liệu mẫu chuẩn `Database/seed_data.sql` (kỳ dữ liệu tháng 01/2026 – 11/2026).

---

## 1. Tổng hợp Đối chứng Tài sản Thiết bị & Yêu cầu (`BC1`, `BC2`, `6.1 Dashboard`)
- **Tổng số thiết bị (`THIET_BI`):** `25` thiết bị (`20` thiết bị/dây chuyền cấp cha + `5` cụm thiết bị cấp con).
- **Phân bố trạng thái vận hành (`THIET_BI.TrangThaiVanHanh`):**
  - `DangHoatDong`: `23` thiết bị (`92.0%`)
  - `DungDoSuCo`: `2` thiết bị (`TB-CNC-02`, `TB-EP-02` — `8.0%`)
- **Phiếu yêu cầu báo hỏng (`YEU_CAU_BAO_TRI`):** `90` phiếu tổng cộng (`88` phiếu `HoanThanh`, `1` phiếu `ChoTiepNhan` là `YC-2026-CM089`, `1` phiếu `DaPheDuyet` là `YC-2026-CM090`).

---

## 2. Đối chứng Tiến độ Bảo trì Định kỳ (`BC3`) & Lệnh Bảo trì
- **Tổng số lệnh bảo trì đã khởi tạo (`LENH_BAO_TRI`):** `218` lệnh (`130` lệnh `BaoTriPhongNgua` + `88` lệnh `BaoTriSuCo`). Toàn bộ `218` lệnh trong dữ liệu mẫu đều ở trạng thái `DaDong`.
- **Tổng số kế hoạch PM (`KE_HOACH_BAO_TRI`):** `13` kế hoạch.
- **Tỷ lệ hoàn thành PM đúng hạn SLA (`ThoiDiemThucTeKetThuc <= ThoiGianDuKienKetThuc`):**
  - Số lệnh PM hoàn thành đúng hạn: `130 / 130` (`100.0%`).
  - Số lệnh CM hoàn thành đúng hạn: `88 / 88` (`100.0%`).

---

## 3. Đối chứng Pareto Sự cố & Giờ dừng máy (`BC4`)
- **Tổng số báo cáo phân tích sự cố (`BAO_CAO_SU_CO`):** `88` báo cáo (gắn `1-1` với `88` lệnh `BaoTriSuCo` đã đóng).
- **Số ca có dừng máy (`CoDungMay = 1`):** `59 / 88` ca (`67.05%`).
- **Tổng thời gian dừng máy tính động (`TIMESTAMPDIFF(MINUTE, ThoiDiemXayRa, ThoiDiemKhoiPhuc) / 60.0`):** `71.63` giờ.
- **Bảng phân bổ Pareto theo `MaLoiId`:**

| Hạng | `MaLoiId` | Số lần xảy ra (`88`) | Số ca dừng máy (`59`) | Tổng giờ dừng máy (giờ) |
| :---: | :--- | :---: | :---: | :---: |
| 1 | `LOI-CAM-BIEN-PLC` | `29` | `17` | `17.40` |
| 2 | `LOI-BIEN-TAN` | `20` | `16` | `18.03` |
| 3 | `LOI-QUA-NHIET` | `15` | `12` | `16.00` |
| 4 | `LOI-RO-RI-DAU` | `5` | `5` | `10.07` |
| 5 | `LOI-DUT-DAY-DAI` | `5` | `3` | `4.00` |
| 6 | `LOI-CHAY-MOTOR` | `5` | `2` | `2.67` |
| 7 | `LOI-KET-DAO` | `5` | `2` | `0.80` |
| 8 | `LOI-RUNG-LAC` | `4` | `2` | `2.67` |
| **Tổng** | **8 mã lỗi phát sinh** | **`88`** | **`59`** | **`71.63` *(làm tròn tổng phút)*** |

*(Ghi chú: Danh mục chuẩn có `13` mã `DaDuyet` — gồm `12` mã lỗi chuyên môn và `1` mã dự phòng hệ thống `LOI-CHUA-PHAN-LOAI` — cùng `2` mã mới `ChoDuyet` do KTV đề xuất: `LOI-LECH-CHUM-TIA` từ `NV022`, `LOI-XAM-THUC-MOI` từ `NV008`; tổng cộng `15` mã lỗi trong `seed_data.sql` [1.794 dòng].)*

---

## 4. Đối chứng Khối lượng & Giờ công KTV (`BC5`)
- **Tổng lượt phân công (`PHAN_CONG_KTV`):** `306` phân công (trạng thái `HoanThanh`).
- **Tổng giờ công thực tế toàn đội ngũ:** `291.94` giờ công.
- **Top 5 KTV có giờ công thực tế cao nhất trong kỳ:**
  1. `NV024` — `24` lượt phân công — `26.35` giờ
  2. `NV025` — `23` lượt phân công — `24.13` giờ
  3. `NV032` — `16` lượt phân công — `18.60` giờ
  4. `NV034` — `13` lượt phân công — `16.00` giờ
  5. `NV008` — `12` lượt phân công — `15.60` giờ

---

## 5. Đối chứng Kho Phụ tùng & Sai lệch Dự trù – Thực dùng (`BC6`, `BC7`)
- **Danh mục phụ tùng (`PHU_TUNG`):** `16` mã phụ tùng; số mã tồn khả dụng `<= MucTonToiThieu` sau quyết toán mẫu là `0`.
- **Phiếu dự trù & xuất dùng (`PHIEU_DU_TRU_XUAT_DUNG` & `CHI_TIET_PHIEU_XUAT`):** `114` phiếu (`114` dòng chi tiết, đều ở trạng thái `DaXacNhanTruTon`).
- **Tổng số lượng dự trù:** `299` đơn vị | **Tổng số lượng thực dùng:** `307` đơn vị | **Số dòng phát sinh chênh lệch (`SoLuongThucDung != SoLuongDuTru`):** `8` dòng.

---

## 6. Đối chứng Cơ sở Học liệu Sự cố (`Knowledge Base` — QT-11)
- **Tổng số hồ sơ báo cáo sự cố từ lệnh đã đóng (`TrangThaiLenh == 'DaDong'`):** `88` hồ sơ (100% `BAO_CAO_SU_CO` trong seed đều thuộc các lệnh `CM` đã nghiệm thu đóng lệnh).
- **Số bài học kinh nghiệm đã được Quản lý phê duyệt vào Kho Tri thức (`LaBaiHocTieuBieu = 1`):** `8` ca (`BaoCaoSuCoId`: `1`, `2`, `4`, `5`, `11`, `12`, `14`, `18`).
- **Số hồ sơ lệnh đã đóng đang chờ Quản lý rà soát / biên tập (`LaBaiHocTieuBieu = 0`):** `80` hồ sơ (`88 - 8 = 80`), áp dụng quy trình tuyển chọn thủ công theo QT-11 thay vì đưa tự động toàn bộ lệnh đóng vào kho tri thức.

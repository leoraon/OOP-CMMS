# HƯỚNG DẪN BÀN GIAO & GHÉP NỐI TẦNG DÙNG CHUNG CHO THÀNH VIÊN 1 (`leoraon`)

Tài liệu này giúp **TV1 (Quản lý Thiết bị, Yêu cầu Báo hỏng, Kho Phụ tùng & Báo cáo BC2/BC6/BC7)** đồng bộ nhanh vào khung OOP + Clean Architecture mới từ nhánh `feature/shared-oop-foundation` mà **TV2 không hề chạm vào các tệp sở hữu của TV1**.

---

## 1. Cấu trúc mới đã sẵn sàng ở Nhánh Dùng chung (`feature/shared-oop-foundation`)
1. **Bảo mật cấu hình (`appsettings.json`):**
   - `CMMS.Backend/appsettings.json` đã được gỡ khỏi Git tracking (`git rm --cached`) và đưa vào `.gitignore`.
   - Khi clone mới ở máy khác, copy `CMMS.Backend/appsettings.Example.json` -> `CMMS.Backend/appsettings.json` rồi điền chuỗi kết nối MySQL cục bộ & JWT secret.
2. **Ngoại lệ miền thống nhất (`CMMS.Shared/Domain/Exceptions/CmmsDomainException.cs`):**
   - `ValidationException` (`400`), `ForbiddenDomainException` (`403`), `NotFoundDomainException` (`404`), `InvalidStateTransitionException` (`409`), `ConcurrencyConflictException` (`409`), `BusinessRuleException` (`422`).
   - Đã gắn `ExceptionHandlingMiddleware` trong `Program.cs` -> tự động bắt ngoại lệ và trả JSON chuẩn `ApiResponse.Fail(...)`.
3. **Kế thừa & Đa hình Cross-Module LSP (`CMMS.Shared/Domain/Abstractions/`):**
   - `CmmsDocumentBase` + `DocumentSubmissionValidator` (kiểm định mọi chứng từ của cả TV1 và TV2 đa hình không cần `is`/`as`/cast).
4. **Cơ sở dữ liệu mở rộng chuẩn 3NF (`Database/`):**
   - `DANH_MUC_MA_LOI` thêm `NhomThietBiId`, `PhanHeKyThuat`, `NguonGocMaLoi`, `MucUuTienMacDinhId`, `HuongDanXuLyNhanh`, `BienPhapPhongNguaChuan`, `TrangThaiDuyet` (`ChoDuyet|DaDuyet|NgungApDung`), `NguoiDeXuatId`, `NguoiDuyetId`, `NgayCapNhat`.
   - `BAO_CAO_SU_CO` thêm `LaBaiHocTieuBieu` (ánh xạ bằng EF Shadow Property để không sửa `BAO_CAO_SU_CO.cs` của TV1).
   - `LENH_BAO_TRI` & `PHU_TUNG` thêm `RowVersion` (`IsConcurrencyToken` + tự động tăng trong `CmmsDbContext.SaveChangesAsync`).
   - Nếu MySQL đã chạy từ trước, chạy `Database/migrate-web-audit.sql` (Phần 2 idempotent).
5. **Ports & Domain Event Bus (`Services/Contracts/Ports.cs` & `Services/Events/`):**
   - Hiện tại TV2 đã cài tạm `EfKhoInventoryPort` & `EfEquipmentPort` trong `Repositories/Adapters/EfCrossModulePorts.cs` để `develop` biên dịch & chạy test ngay 100%.

---

## 2. Những việc TV1 cần làm trên các nhánh `feature/tv1-*`
1. **Rich Domain Entities của TV1 (`feature/tv1-equipment`, `feature/tv1-incident`, `feature/tv1-inventory`):**
   - Kế thừa `CmmsDocumentBase` cho `YEU_CAU_BAO_TRI` và `PHIEU_DU_TRU_XUAT_DUNG`, ghi đè `ValidateBeforeSubmit()` và `GetAuditLabel()`.
   - Chuyển `SoLuongTonHienCo`, `SoLuongDangDuTru` của `PHU_TUNG` sang `private set`, bổ sung các phương thức domain `Reserve(decimal qty)`, `Consume(decimal reservedQty, decimal actualQty)`, `ReleaseReservation(decimal qty)` kèm kiểm tra âm kho ném `BusinessRuleException`.
2. **Tách DAL khỏi Service TV1 (`ThietBiService`, `KhoService`, `YeuCauService`, `DanhMucService`, `BaoCaoService.PartB`):**
   - Tạo `ITV1Repositories` trong `Repositories/` để 0 còn `using Microsoft.EntityFrameworkCore;` trong Service TV1.
   - Bổ sung tìm kiếm ngôn ngữ tự nhiên `TextSearchHelper.ScoreNatural(...)` trong `ThietBiService`, `KhoService`, và lọc `TrangThaiDuyet == "DaDuyet"` mặc định trong `DanhMucService.GetMaLoiAsync`.
3. **Nối thẳng Port TV1 ↔ TV2 trong `Program.cs`:**
   - Khi `KhoService` và `ThietBiService` sẵn sàng cài đặt `IKhoInventoryPort` & `IEquipmentPort`, đổi đăng ký DI trong `Program.cs` từ `EfKhoInventoryPort` / `EfEquipmentPort` sang Service tương ứng của TV1 (hoặc giữ Adapter tại DAL).
   - Ở `ThietBiService.NgungSuDung`: gọi `IKEHOACH` / Domain Event hoặc phương thức `plan.Deactivate()` trên `KE_HOACH_BAO_TRI` thay vì gán trực tiếp thuộc tính.
4. **Unit Tests TV1 (`CMMS.Backend.Tests/Unit/Tv1/`):**
   - Viết tối thiểu `8–10` Unit Test cô lập dùng Mock/Fake Repository cho `PHU_TUNG` (tính giữ chỗ, xuất vượt dự trù, chặn xuất âm kho), `THIET_BI` (chỉ số cha–con 2 cấp, tuổi thọ máy), `YEU_CAU_BAO_TRI` (SLA quá hạn, không xóa phiếu đã tạo lệnh), `DocumentSubmissionValidator` (LSP).

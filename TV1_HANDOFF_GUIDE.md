<!-- markdownlint-disable MD013 -->

# HƯỚNG DẪN BÀN GIAO &amp; GHÉP NỐI TẦNG DÙNG CHUNG CHO THÀNH VIÊN 1 (`leoraon`)

Tài liệu này giúp **TV1** (Quản lý Thiết bị, Yêu cầu Báo hỏng, Kho Phụ tùng
&amp; Báo cáo BC2/BC3/BC6/BC7) hoàn thiện và tự commit phần sở hữu của mình
trên nhánh `develop` / `feature/tv1-*` đúng theo **Checklist BTL HTTTQL v2026**
(Khóa 1–5, hạn chót **23h59 Chủ Nhật 27/12/2026**), trong khi **TV2 không ghi đè
các tệp nghiệp vụ thuộc quyền TV1**.

---

## 1. Hạ tầng dùng chung &amp; hợp đồng đã chuẩn bị sẵn cho TV1

### 1.1. Bảo mật cấu hình &amp; Clean-room Run

- `CMMS.Backend/appsettings.json` đã được gỡ khỏi Git tracking và đưa vào
  `.gitignore`; `CMMS.Backend/appsettings.Example.json` đã khôi phục sạch mật khẩu
  mẫu `YOUR_MYSQL_PASSWORD`.
- Tập lệnh `scripts/clean-room-start.ps1` đã sẵn sàng để kiểm chứng chạy từ đầu
  trên máy sạch.

### 1.2. Ngoại lệ miền, Inheritance &amp; Cross-Module LSP (`CMMS.Shared/Domain/`)

- `CMMS.Shared/Domain/Exceptions/CmmsDomainException.cs`: `ValidationException`,
  `ForbiddenDomainException`, `NotFoundDomainException`,
  `InvalidStateTransitionException`, `ConcurrencyConflictException`,
  `BusinessRuleException` (tự ánh xạ thành `ApiResponse.Fail(...)` qua
  `ExceptionHandlingMiddleware`).
- `CMMS.Shared/Domain/Abstractions/`: `CmmsDocumentBase` và
  `DocumentSubmissionValidator` cho phép kiểm định đa hình chứng từ TV1 và TV2
  mà không cần `is`, `as` hay ép kiểu.

### 1.3. Strategy &amp; Domain Event Contracts mới

- `CMMS.Shared/Policies/IIncidentSlaPolicy.cs`: hợp đồng GoF **Strategy Pattern**
  (`IncidentSlaContext`, `IIncidentSlaPolicy`) cùng cài đặt mặc định
  `StandardSlaPolicy`.
- `CMMS.Backend/Repositories/Interfaces/ITv1Repositories.cs`: hợp đồng tách DAL
  cho TV1 gồm `IThietBiRepository`, `IYeuCauRepository`, `IKhoRepository` và
  `ITv1ReportQueryRepository`.
- `CMMS.Backend/Services/Events/DomainEvents.cs` &amp;
  `Repositories/Adapters/EfCrossModulePorts.cs`: đã bổ sung sự kiện
  `EquipmentDecommissionedEvent` và Handler TV2 tự gọi `plan.Deactivate()`
  trên `KE_HOACH_BAO_TRI`, đồng thời đã đăng ký DI trong `Program.cs`.
- `CMMS.Backend/Entities/CAU_HINH_MUC_UU_TIEN.cs`: đã bổ sung hàm miền `Update(...)`
  kèm kiểm tra bất biến đầu vào.

---

## 2. Danh sách việc TV1 (`leoraon`) cần trực tiếp code &amp; commit

### 2.1. Nâng cấp Rich Domain Entities TV1 (`1.1`, `1.2`, `1.3`)

- Cho `YEU_CAU_BAO_TRI` và `PHIEU_DU_TRU_XUAT_DUNG` kế thừa `CmmsDocumentBase`,
  ghi đè `ValidateBeforeSubmit()` và `GetAuditLabel()`, siết `private set` +
  hàm chuyển trạng thái miền (`Approve`, `Reject`, `SubmitActualUsage`, ...).
- Nâng cấp `THIET_BI` và `PHU_TUNG`: đưa toàn bộ thuộc tính trạng thái và tồn kho
  (`TrangThaiVanHanh`, `SoLuongTonHienCo`, `SoLuongDangDuTru`) sang
  `private set`; bổ sung các hàm nghiệp vụ `UpdateStatus(...)`, `Reserve(...)`,
  `Consume(...)`, `ReleaseReservation(...)` ném `BusinessRuleException` khi tồn
  khả dụng hoặc dự trù trở thành âm.
- Cập nhật `YeuCauService.UpdateMucUuTienAsync` gọi
  `entity.Update(...)` trên `CAU_HINH_MUC_UU_TIEN` để TV2 có thể khóa `private set`.

### 2.2. GoF Strategy Pattern cho SLA &amp; OCP (`1.4`)

- Bổ sung `CriticalMachineStopSlaPolicy : IIncidentSlaPolicy` (áp dụng khi
  `MayDangDung == true` để rút ngắn 50% thời hạn phản hồi SLA, tối thiểu 15 phút).
- Inject `IEnumerable<IIncidentSlaPolicy>` vào `YeuCauService` (hoặc gọi
  `IKnowledgeBaseQueryPort.SuggestFaultCodesAsync` để gợi ý mã lỗi từ mô tả).
- Chuẩn bị kịch bản mở rộng sống (OCP) như `SafetyHazardSlaPolicy` không cần sửa
  `YeuCauService`.

### 2.3. Tách hoàn toàn EF Core khỏi Service TV1 &amp; nối Event/Ports (`2.x`, `4.2`)

- Tạo Adapter cài đặt `IThietBiRepository`, `IYeuCauRepository`, `IKhoRepository`,
  `ITv1ReportQueryRepository` trong `Repositories/Implementations/`.
- Loại bỏ `CmmsDbContext` và `using Microsoft.EntityFrameworkCore;` khỏi
  `ThietBiService.cs`, `YeuCauService.cs`, `KhoService.cs`, `DanhMucService.cs`,
  `DashboardService.PartB.cs` và `BaoCaoService.PartB.cs`.
- Trong `ThietBiService`, khi chuyển máy sang `NgungSuDung`, bỏ hàm
  `StopActivePlansForDeviceAsync` sửa trực tiếp `KE_HOACH_BAO_TRI` và thay bằng
  `await _eventBus.PublishAsync(new EquipmentDecommissionedEvent(...))`.
- `DanhMucService` không còn xử lý `DANH_MUC_MA_LOI` (toàn bộ API `/api/maloi`, `/api/maloi/de-xuat`, `/api/maloi/{id}/duyet`, `/api/maloi/nang-cao` đã gom về `KnowledgeBaseController` / `IKnowledgeBaseService` của TV2; `GET /api/maloi` chỉ trả bản `DaDuyet`). Khi refactor `YeuCauService.DuyetHoacTuChoiAsync` sang `IYeuCauRepository`, TV1 giữ nguyên điều kiện lọc `m.TrangThaiDuyet == CmmsConstants.TrangThaiDuyetMaLoi.DaDuyet` khi kiểm tra `MaLoiId` sơ bộ.

### 2.4. Bộ Unit Test cô lập TV1 (`4.6`, `5.1` — `[Trait("Category", "Unit")]`)

Tạo `CMMS.Backend.Tests/Unit/Tv1/Tv1CoreUnitTests.cs` (tối thiểu **12 test**
chạy thuần bộ nhớ bằng Fake/Mock Repository, **không chạm CSDL thật**), bao gồm:

- **Tối thiểu 2 test giả lập Port TV2:** mock `IWorkOrderPort` và
  `IKnowledgeBaseQueryPort` khi tạo phiếu kho / gợi ý mã lỗi trên yêu cầu sự cố.
- `PHU_TUNG`: giữ chỗ (`Reserve`), xuất vượt dự trù, chặn xuất gây tồn âm, nhả
  giữ chỗ khi hủy phiếu.
- `THIET_BI`: cấu trúc cha–con tối đa 2 cấp, chặn xóa thiết bị đã có lịch sử,
  phát `EquipmentDecommissionedEvent` khi ngừng sử dụng.
- `YEU_CAU_BAO_TRI` &amp; `IIncidentSlaPolicy`: kiểm tra quá hạn SLA, chiến lược
  `CriticalMachineStopSlaPolicy` vs `StandardSlaPolicy`, khóa xóa phiếu đã gắn lệnh.
- Cross-Module LSP với `DocumentSubmissionValidator` cùng chứng từ `YEU_CAU_BAO_TRI`
  và `PHIEU_DU_TRU_XUAT_DUNG`.

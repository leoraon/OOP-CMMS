# CMMS — Hệ thống Quản lý Bảo trì Thiết bị Nhà máy (Phiên bản Web)

Hệ thống được chuẩn hóa theo **Sơ đồ phân cấp chức năng (BFD) 6 phân hệ Web** (**6 phân hệ, 22 chức năng cấp 2, 58 chức năng lá**), **14 Use Case (`UC-01..UC-14`)**, **12 Views** chung 1 Main Shell + Public Portal, **27 bảng CSDL chuẩn 3NF** (7 bảng `n–n`, 59 khóa ngoại), chuyển đổi sang **kiến trúc Web tập trung** gồm:

- **Vùng công khai (Public Portal — chức năng 3.3):** Cho phép mọi nhân sự trong và ngoài nhà máy truy cập trực tiếp không cần đăng nhập để xem tổng quan tình trạng dây chuyền, tra cứu danh sách máy theo phân xưởng/nhóm thiết bị/trạng thái, xem hồ sơ kỹ thuật 2 cấp (máy cha – cụm chi tiết), thông số kỹ thuật, ảnh máy và tải tài liệu hướng dẫn vận hành (PDF). Tuyệt đối không lộ lịch sử sửa chữa nội bộ, ảnh sự cố, 6 biểu mẫu nội bộ `BM-01..BM-06`, định mức/tồn kho phụ tùng hay dữ liệu tài khoản.
- **Vùng quản trị & tác nghiệp có phân quyền (JWT + RBAC 5 vai trò × 22 quyền):** Tích hợp 6 phân hệ tác nghiệp `1.0 Quản trị hệ thống` → `6.0 Quản lý báo cáo và thống kê` ngay trong SPA Web tại [`CMMS.Backend/wwwroot/index.html`](CMMS.Backend/wwwroot/index.html) (xây dựng từ `CMMS.Frontend/`).
- **Truy cập song song LAN & Internet + Audit Trail đầy đủ:** Hỗ trợ truy cập qua mạng LAN nhà máy (hoạt động ổn định ngay cả khi mất Internet) và qua Internet (Reverse Proxy / Cloudflare Tunnel HTTPS), tự động ghi nhận địa chỉ IP (`DiaChiIP`), nguồn truy cập (`NguonTruyCap = 'LAN' | 'Internet'`) và che trường nhạy cảm (`matKhau`, `token`, `hash`, ...) trong bảng `NHAT_KY_HE_THONG`.

---

## 1. Cấu trúc BFD 6 phân hệ Web

| Phân hệ | Phạm vi chính |
|---|---|
| `1.0 Quản trị hệ thống` | Cấp/phê duyệt tài khoản, đăng nhập & đổi mật khẩu/hồ sơ, khóa/mở tài khoản, vai trò & ma trận 22 quyền, nhật ký kiểm toán (`LAN`/`Internet`), thư viện biểu mẫu `BM-01..BM-06`, sao lưu dữ liệu JSON |
| `2.0 Quản lý danh mục` | Phân xưởng/dây chuyền/bộ phận, nhân viên & kỹ năng/bậc thợ KTV, nhóm thiết bị, mã lỗi chuẩn hóa, cấu hình ưu tiên & SLA, mẫu checklist & ngưỡng `[Min, Max]`, phụ tùng & định mức linh kiện |
| `3.0 Quản lý tài sản thiết bị` | Lý lịch máy & cấu trúc cha–con 2 cấp, thông số kỹ thuật, ảnh máy & PDF vận hành, trạng thái vận hành, lịch sử sửa chữa & phụ tùng đã thay, **3.3 Vùng công khai (`GET /api/public/*`)** |
| `4.0 Quản lý vận hành bảo trì` | Báo hỏng máy kèm ảnh, đánh giá hiện trường & duyệt yêu cầu, lịch bảo trì định kỳ (PM theo thời gian lịch), điều phối & phân công KTV, thực thi lệnh + checklist + báo cáo sự cố, nghiệm thu & đóng lệnh, kho tri thức xử lý lỗi (`QT-10`, `QT-11`) |
| `5.0 Quản lý kho phụ tùng` | Đề xuất điều chỉnh tồn kho (+ duyệt Manager), lập phiếu dự trù vật tư theo lệnh, khai báo thực dùng (+ duyệt vượt dự trù), xác nhận xuất kho & tự động cảnh báo tồn kho thấp |
| `6.0 Quản lý báo cáo và thống kê` | Dashboard tổng quan và **7 báo cáo thống kê (`BC1–BC7`)** có lọc đa kỳ, biểu đồ và kết xuất Excel (`.xlsx`) / PDF (`.pdf`) tiếng Việt chuẩn: `BC1` Tổng hợp bảo trì, `BC2` Danh sách thiết bị, `BC3` Tiến độ PM, `BC4` Sự cố theo mã lỗi, `BC5` Khối lượng KTV, `BC6` Tồn kho tối thiểu, `BC7` Xuất – tồn đối chiếu |

> *Ghi chú phạm vi:* Phiên bản hiện tại chưa triển khai các chỉ số `MTBF`, `MTTR`, `Availability`, `OEE` và chưa hỗ trợ phục hồi dữ liệu JSON tự động (đã ghi nhận rõ ở Mục 6.1–6.2 Hạn chế & Hướng phát triển trong báo cáo).

---

## 2. Cấu trúc thư mục trong giải pháp `CMMS.slnx`

```text
OOP-CMMS/
├── CMMS.slnx                               # Solution .NET 10
├── CMMS.Shared/                            # Enums (MaQuyen, CmmsConstants), Abstractions, Exceptions & DTOs
├── CMMS.Backend/                           # ASP.NET Core Web API + Static Host + Background PM Sync
│   ├── Controllers/                        # 17 Concrete Controllers + ApiControllerBase (0 tham chiếu EF Core)
│   ├── Services/                           # Nghiệp vụ theo BFD 6 phân hệ + Ports/Adapters + Domain Events
│   ├── Repositories/                       # Interfaces, EF Implementations, Adapters (UnitOfWork, Ports)
│   ├── Domain/                             # States (ILenhBaoTriState), Strategies (SLA, Search)
│   ├── Helpers/ & Security/                # Exporters (Excel/PDF + Decorator), ClientNetworkHelper, Audit, FileStorage
│   ├── Entities/                           # CmmsDbContext & 27 thực thể miền (22 Rich Domain + 5 POCO)
│   └── wwwroot/                            # Web SPA build sẵn + Tài nguyên media đồng bộ 131 file seed
│       ├── index.html                      # Entrypoint React/Vite Web Portal + App Shell
│       ├── assets/                         # Bundle JS/CSS đã biên dịch từ CMMS.Frontend/
│       ├── anh-may/, tai-lieu/             # Ảnh & PDF công khai (giữ nguyên toàn bộ file seed)
│       └── anh-su-co/, bieu-mau/, uploads/ # Tài nguyên nội bộ (chặn truy cập ẩn danh trả HTTP 401)
├── CMMS.Frontend/                          # React + TypeScript + Ant Design + Vite SPA
├── scripts/
│   └── clean-room-start.ps1                # Kịch bản kiểm chứng cài đặt sạch từ đầu + /health check
├── CMMS.Backend.Tests/                     # xUnit Unit (0 DB), Integration (SQLite) & WebApplicationFactory E2E
├── Database/
│   ├── create-database.sql                 # DDL chuẩn MySQL 8.0+ (27 bảng 3NF, 7 bảng n–n, 59 FK)
│   ├── seed_data.sql                       # Dữ liệu mẫu (1.794 dòng SQL / 1.658 bản ghi / 27 bảng)
│   ├── migrate-web-audit.sql               # Migration bổ sung DiaChiIP + NguonTruyCap cho CSDL đang chạy
│   ├── schema.dbml & erd-diagram.mmd       # Đặc tả lược đồ & ERD
│   ├── bang-doi-chung-bao-cao.md           # Bảng đối chứng số liệu độc lập với seed_data.sql
│   └── thiet-ke-csdl-vat-ly.md             # Tài liệu thiết kế CSDL vật lý 27 bảng
└── report/                                 # Báo cáo LaTeX (main.tex, chapters/, main.pdf)
```

---

## 3. Khởi tạo CSDL & Chạy thử nghiệm

### Bước 1: Chuẩn bị cấu hình & MySQL 8.0+
- Sao chép `CMMS.Backend/appsettings.Example.json` thành `CMMS.Backend/appsettings.json` rồi điền mật khẩu MySQL và `JwtSettings:SecretKey` (tệp `appsettings.json` đã đưa vào `.gitignore`).
- Tạo mới hoàn toàn: chạy `Database/create-database.sql` sau đó chạy `Database/seed_data.sql`.
- Nâng cấp từ phiên bản CSDL cũ đã có dữ liệu: chạy bổ sung `Database/migrate-web-audit.sql` (an toàn khi chạy lại nhiều lần).
- Kiểm chứng cài sạch một lệnh từ gốc repo:
```powershell
powershell -ExecutionPolicy Bypass -File scripts/clean-room-start.ps1
```

### Bước 2: Chạy Backend + Web SPA trên mạng LAN nhà máy
```powershell
dotnet run --project CMMS.Backend --launch-profile lan
```
- Truy cập nội bộ trên máy chủ: `http://localhost:5189`
- Truy cập từ điện thoại/máy tính bảng/PC cùng Wi-Fi/LAN nhà máy: `http://<IP-LAN-MAY-CHU>:5189` (ví dụ `http://192.168.1.50:5189`). Mở cổng TCP `5189` trên Windows Defender Firewall nếu các máy khác trong LAN cần kết nối vào.
- Tài liệu API tương tác **Scalar API Reference** (môi trường Development): `http://localhost:5189/scalar/v1` (OpenAPI JSON tại `/openapi/v1.json`).

### Bước 3: Mở truy cập Internet an toàn qua Cloudflare Tunnel (tùy chọn demo từ xa)
```powershell
cloudflared tunnel --url http://localhost:5189
```
- Backend đã cấu hình `ForwardedHeaders` (`X-Forwarded-For`, `X-Forwarded-Proto`) để trích xuất IP thật của trình duyệt truy cập từ Internet và gắn nhãn `NguonTruyCap = 'Internet'` trên mọi bản ghi nhật ký thao tác.
- Khi triển khai sau reverse proxy TLS (Nginx/Caddy/IIS/Cloudflare), có thể bật `NetworkSettings:EnforceHttpsRedirection: true` trong `appsettings.json`.

### Bước 4: Chạy kiểm thử tự động
```powershell
# Toàn bộ kiểm thử (Unit + Integration + E2E)
dotnet test CMMS.Backend.Tests/CMMS.Backend.Tests.csproj --no-restore -m:1 --disable-build-servers

# Chỉ chạy Unit Tests thuần bộ nhớ (0 DB)
dotnet test CMMS.Backend.Tests/CMMS.Backend.Tests.csproj --filter "Category=Unit" --no-restore -m:1 --disable-build-servers
```

---

## 4. Tài khoản Demo mặc định (Mật khẩu chung: `123456`)

| Tài khoản | Vai trò | Phạm vi chính |
|---|---|---|
| `admin.hung` | Quản trị hệ thống | Quản trị tài khoản, phân quyền RBAC, nhật ký LAN/Internet, biểu mẫu, sao lưu JSON |
| `manager.an` | Quản lý nhà máy | Phê duyệt cấp tài khoản, duyệt điều chỉnh tồn kho, xem báo cáo & Audit |
| `lead.trong` | Trưởng bộ phận bảo trì | Quản lý danh mục, thiết bị, duyệt báo hỏng, lập lệnh/PM, phân công & đóng lệnh |
| `ktv.bale` | Kỹ thuật viên | Nhận lệnh bảo trì, ghi checklist, báo cáo sự cố, khai báo thực dùng phụ tùng |
| `op.cuong` | Người dùng thiết bị | Gửi yêu cầu báo hỏng kèm ảnh, theo dõi trạng thái, ký nghiệm thu bàn giao |

---

## 5. Tài liệu nộp & Bảo vệ

- **Báo cáo đồ án:** `report/main.pdf` (mã nguồn LaTeX: `report/main.tex` và `report/chapters/`).
- **Slide thuyết trình & Video demo (3–5 phút):** *(Bổ sung đường dẫn hoặc đặt tệp trong thư mục nộp bài trước khi chốt nộp chính thức).*

> **Lưu ý đồng bộ thư mục làm việc:** Nếu sao chép project sang thư mục độc lập khác, cần copy đầy đủ `CMMS.Backend/wwwroot/` (chứa Web SPA và toàn bộ 131 file media) cùng thư mục `Database/` để các đường dẫn tải tài liệu, ảnh và biểu mẫu hoạt động chính xác.

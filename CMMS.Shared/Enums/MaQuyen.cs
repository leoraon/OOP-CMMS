namespace CMMS.Shared.Enums;

/// <summary>
/// Tập mã quyền chuẩn hóa (khớp 100% với bảng VAI_TRO_QUYEN trong seed_data.sql &amp; seed-data.sql).
/// </summary>
public static class MaQuyen
{
    // Vai trò 1: Quản trị hệ thống
    public const string USER_MANAGE = "USER_MANAGE";
    public const string ROLE_MANAGE = "ROLE_MANAGE";
    public const string SYSTEM_CONFIG = "SYSTEM_CONFIG";
    public const string AUDIT_VIEW = "AUDIT_VIEW";
    public const string BACKUP_EXECUTE = "BACKUP_EXECUTE";

    // Vai trò 2: Quản lý nhà máy
    public const string ACCOUNT_APPROVE = "ACCOUNT_APPROVE";
    public const string STOCK_ADJUST_APPROVE = "STOCK_ADJUST_APPROVE";
    public const string REPORT_VIEW_ALL = "REPORT_VIEW_ALL";
    public const string KPI_MONITOR = "KPI_MONITOR";

    // Vai trò 3: Trưởng bộ phận bảo trì
    public const string DEVICE_MANAGE = "DEVICE_MANAGE";
    public const string REQUEST_APPROVE = "REQUEST_APPROVE";
    public const string WO_CREATE_DISPATCH = "WO_CREATE_DISPATCH";
    public const string STOCK_PROPOSAL_CREATE = "STOCK_PROPOSAL_CREATE";
    public const string CHECKLIST_MANAGE = "CHECKLIST_MANAGE";
    public const string REPORT_MAINTENANCE_VIEW = "REPORT_MAINTENANCE_VIEW";

    // Vai trò 4: Kỹ thuật viên
    public const string WO_EXECUTE = "WO_EXECUTE";
    public const string CHECKLIST_RECORD = "CHECKLIST_RECORD";
    public const string MATERIAL_DECLARE = "MATERIAL_DECLARE";
    public const string INCIDENT_REPORT_CREATE = "INCIDENT_REPORT_CREATE";

    // Vai trò 5: Người dùng thiết bị
    public const string REQUEST_CREATE = "REQUEST_CREATE";
    public const string WO_ACCEPTANCE_SIGN = "WO_ACCEPTANCE_SIGN";
    public const string DEVICE_STATUS_VIEW = "DEVICE_STATUS_VIEW";

    public sealed record QuyenInfo(string Code, string TenHienThi, string NhomChucNang);

    /// <summary>
    /// Danh mục các mã quyền chuẩn hiển thị trên ma trận Phân quyền vai trò (6 phân hệ Web CMMS).
    /// Lưu ý: Không đưa định mức linh kiện vào phân hệ 2.0 (thuộc 3.1.4) và không hiển thị chức năng sao lưu/phục hồi CSDL.
    /// </summary>
    public static IReadOnlyList<QuyenInfo> All { get; } =
    [
        new(USER_MANAGE, "Quản lý hồ sơ nhân sự, chuyên môn KTV, đề xuất & khóa/mở khóa tài khoản", "Quản trị hệ thống"),
        new(ROLE_MANAGE, "Quản lý danh mục vai trò, thiết lập ma trận phân quyền & gán vai trò tài khoản", "Quản trị hệ thống"),
        new(SYSTEM_CONFIG, "Cấu hình mức độ ưu tiên SLA & quản lý thư viện biểu mẫu chuẩn BM-01..BM-06", "Quản trị hệ thống"),
        new(AUDIT_VIEW, "Tra cứu và kiểm toán nhật ký thao tác hệ thống (Mạng LAN & Internet)", "Quản trị hệ thống"),
        new(ACCOUNT_APPROVE, "Phê duyệt kích hoạt hoặc từ chối đề xuất cấp tài khoản mới", "Quản trị hệ thống"),

        new(CHECKLIST_MANAGE, "Quản lý danh mục mẫu checklist, hạng mục [Min, Max] & lập kế hoạch bảo trì định kỳ", "Quản lý danh mục"),

        new(DEVICE_MANAGE, "Quản lý hồ sơ kỹ thuật thiết bị 2 cấp, thông số kỹ thuật & định mức linh kiện theo thiết bị", "Tài sản thiết bị"),
        new(DEVICE_STATUS_VIEW, "Tra cứu thông tin vận hành, lưu ý an toàn & lịch sử bảo trì thiết bị", "Tài sản thiết bị"),

        new(REQUEST_CREATE, "Lập, chỉnh sửa, hủy và theo dõi yêu cầu báo hỏng thiết bị kèm ảnh", "Vận hành bảo trì"),
        new(REQUEST_APPROVE, "Phân loại mã lỗi, chốt mức ưu tiên và phê duyệt/từ chối yêu cầu báo hỏng", "Vận hành bảo trì"),
        new(WO_CREATE_DISPATCH, "Khởi tạo, điều chỉnh lịch, phân công KTV và phê duyệt đóng lệnh bảo trì", "Vận hành bảo trì"),
        new(WO_EXECUTE, "Tiếp nhận và thực hiện lệnh bảo trì, ghi nhận mốc thời gian & giờ công", "Vận hành bảo trì"),
        new(CHECKLIST_RECORD, "Ghi nhận và cảnh báo kết quả kiểm tra checklist định kỳ", "Vận hành bảo trì"),
        new(INCIDENT_REPORT_CREATE, "Lập báo cáo xử lý sự cố và tính thời gian dừng máy", "Vận hành bảo trì"),
        new(WO_ACCEPTANCE_SIGN, "Ký xác nhận biên bản nghiệm thu bàn giao thiết bị (BM-06)", "Vận hành bảo trì"),
        new(MATERIAL_DECLARE, "Khai báo số lượng phụ tùng thực tế sử dụng trên lệnh bảo trì", "Vận hành bảo trì"),

        new(STOCK_PROPOSAL_CREATE, "Quản lý danh mục phụ tùng, dự trù/xuất dùng & lập phiếu bổ sung/kiểm kê tồn kho", "Kho phụ tùng & vật tư"),
        new(STOCK_ADJUST_APPROVE, "Phê duyệt phiếu bổ sung tồn kho từ kho ngoài, kiểm kê & duyệt vượt mức dự trù", "Kho phụ tùng & vật tư"),

        new(KPI_MONITOR, "Giám sát hoạt động bảo trì tức thời trên bảng điều khiển (Dashboard Realtime)", "Báo cáo & Thống kê"),
        new(REPORT_VIEW_ALL, "Xem, kiểm toán nhật ký từ xa và kết xuất toàn bộ báo cáo quản trị BC1–BC7", "Báo cáo & Thống kê"),
        new(REPORT_MAINTENANCE_VIEW, "Xem và kết xuất các báo cáo thống kê bảo trì BC1–BC7", "Báo cáo & Thống kê")
    ];

    public static bool IsValid(string code) => code == BACKUP_EXECUTE || All.Any(x => x.Code == code);
}

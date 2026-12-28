namespace CMMS.Shared.Policies;

/// <summary>
/// Ngữ cảnh đầu vào để tính hạn phản hồi SLA cho yêu cầu báo hỏng thiết bị.
/// </summary>
public sealed record IncidentSlaContext(
    int MucUuTienId,
    int BaseThoiHanPhanHoiPhut,
    bool MayDangDung,
    string? NhomThietBiId,
    DateTime ThoiDiemGui);

/// <summary>
/// GoF Strategy Pattern cho chính sách tính SLA tiếp nhận sự cố (TV1 phụ trách cài đặt cụ thể &amp; kiểm thử OCP).
/// Ví dụ TV1 cần triển khai:
/// - StandardSlaPolicy (fallback mặc định: cộng đủ BaseThoiHanPhanHoiPhut)
/// - CriticalMachineStopSlaPolicy (khi MayDangDung == true: siết còn 50% thời hạn tối thiểu 15 phút)
/// - SafetyHazardSlaPolicy (bổ sung sống khi bảo vệ để chứng minh Open/Closed Principle).
/// </summary>
public interface IIncidentSlaPolicy
{
    string PolicyCode { get; }
    bool CanHandle(IncidentSlaContext context);
    DateTime CalculateResponseDeadline(IncidentSlaContext context);
}

/// <summary>
/// Chính sách SLA chuẩn dùng chung cho mức ưu tiên thường khi máy không dừng khẩn cấp.
/// TV1 đăng ký bổ sung các Strategy chuyên biệt ưu tiên cao hơn trước Strategy mặc định này.
/// </summary>
public sealed class StandardSlaPolicy : IIncidentSlaPolicy
{
    public string PolicyCode => "STANDARD_SLA";

    public bool CanHandle(IncidentSlaContext context) => true;

    public DateTime CalculateResponseDeadline(IncidentSlaContext context)
        => context.ThoiDiemGui.AddMinutes(Math.Max(1, context.BaseThoiHanPhanHoiPhut));
}

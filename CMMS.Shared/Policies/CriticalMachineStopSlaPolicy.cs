namespace CMMS.Shared.Policies;

/// <summary>
/// GoF Strategy Pattern (TV1): Chính sách SLA khẩn cấp khi thiết bị đang dừng sản xuất (MayDangDung == true).
/// Rút ngắn 50% thời hạn phản hồi chuẩn (tối thiểu 15 phút) để ưu tiên tiếp nhận và điều phối kỹ thuật viên.
/// </summary>
public sealed class CriticalMachineStopSlaPolicy : IIncidentSlaPolicy
{
    public const int MinimumResponseMinutes = 15;

    public string PolicyCode => "CRITICAL_MACHINE_STOP_SLA";

    public bool CanHandle(IncidentSlaContext context) => context.MayDangDung;

    public DateTime CalculateResponseDeadline(IncidentSlaContext context)
    {
        int reducedMinutes = (int)Math.Ceiling(Math.Max(1, context.BaseThoiHanPhanHoiPhut) * 0.5);
        int effectiveMinutes = Math.Max(MinimumResponseMinutes, reducedMinutes);
        return context.ThoiDiemGui.AddMinutes(effectiveMinutes);
    }
}

namespace CMMS.Backend.Services.Events;

public interface IDomainEvent
{
    Guid EventId { get; }
    DateTime OccurredOn { get; }
}

public interface IDomainEventHandler<in TEvent> where TEvent : IDomainEvent
{
    Task HandleAsync(TEvent domainEvent, CancellationToken ct = default);
}

public interface IDomainEventBus
{
    Task PublishAsync<TEvent>(TEvent domainEvent, CancellationToken ct = default)
        where TEvent : IDomainEvent;
}

public sealed record WorkOrderStartedEvent(
    string LenhBaoTriId,
    string ThietBiId,
    string LoaiLenh,
    DateTime OccurredOn) : IDomainEvent
{
    public Guid EventId { get; } = Guid.NewGuid();
}

public sealed record WorkOrderClosedEvent(
    string LenhBaoTriId,
    string ThietBiId,
    string LoaiLenh,
    string TinhTrangSauBaoTri,
    string? YeuCauId,
    string? KeHoachId,
    DateTime OccurredOn) : IDomainEvent
{
    public Guid EventId { get; } = Guid.NewGuid();
}

public sealed record WorkOrderCancelledEvent(
    string LenhBaoTriId,
    string ThietBiId,
    string? YeuCauId,
    DateTime OccurredOn) : IDomainEvent
{
    public Guid EventId { get; } = Guid.NewGuid();
}

public sealed record FaultCodeProposedEvent(
    string MaLoiId,
    string TenLoaiSuCo,
    string NguoiDeXuatId,
    DateTime OccurredOn) : IDomainEvent
{
    public Guid EventId { get; } = Guid.NewGuid();
}

/// <summary>
/// Sự kiện miền phát sinh khi TV1 chuyển thiết bị sang trạng thái NgungSuDung,
/// để TV2 tự động ngừng áp dụng các kế hoạch bảo trì định kỳ đang hoạt động của thiết bị đó.
/// </summary>
public sealed record EquipmentDecommissionedEvent(
    string ThietBiId,
    string? ActorNhanVienId,
    DateTime OccurredOn) : IDomainEvent
{
    public Guid EventId { get; } = Guid.NewGuid();
}

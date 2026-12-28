using Microsoft.Extensions.DependencyInjection;

namespace CMMS.Backend.Services.Events;

/// <summary>
/// GoF Behavioral Pattern — Observer:
/// Bộ điều phối sự kiện miền trong tiến trình (in-process) cùng Unit of Work,
/// cho phép tách rời TV2 (Lệnh bảo trì / Mã lỗi) và TV1 (Thiết bị / Kho / Yêu cầu) mà vẫn bảo toàn giao dịch ACID.
/// </summary>
public sealed class InProcessDomainEventBus(
    IServiceProvider serviceProvider,
    ILogger<InProcessDomainEventBus> logger) : IDomainEventBus
{
    public async Task PublishAsync<TEvent>(TEvent domainEvent, CancellationToken ct = default)
        where TEvent : IDomainEvent
    {
        var handlers = serviceProvider.GetServices<IDomainEventHandler<TEvent>>();
        foreach (var handler in handlers)
        {
            logger.LogDebug(
                "Dispatching domain event {EventType} ({EventId}) to {Handler}",
                typeof(TEvent).Name,
                domainEvent.EventId,
                handler.GetType().Name);

            await handler.HandleAsync(domainEvent, ct);
        }
    }
}

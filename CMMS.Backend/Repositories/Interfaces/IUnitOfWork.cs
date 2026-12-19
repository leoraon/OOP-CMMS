namespace CMMS.Backend.Repositories.Interfaces;

/// <summary>
/// Hợp đồng Unit of Work quản lý giao dịch ACID thống nhất giữa nhiều Repository &amp; Port chéo phân hệ.
/// </summary>
public interface IUnitOfWork : IAsyncDisposable
{
    Task BeginTransactionAsync(CancellationToken ct = default);
    Task CommitAsync(CancellationToken ct = default);
    Task RollbackAsync(CancellationToken ct = default);
    Task<int> SaveChangesAsync(CancellationToken ct = default);
}

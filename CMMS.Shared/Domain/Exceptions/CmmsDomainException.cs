namespace CMMS.Shared.Domain.Exceptions;

/// <summary>
/// Lớp cơ sở cho mọi ngoại lệ nghiệp vụ trong hệ thống CMMS.
/// Giúp tách biệt lỗi miền nghiệp vụ khỏi lỗi hạ tầng và ánh xạ thống nhất ra HTTP status code.
/// </summary>
public abstract class CmmsDomainException : Exception
{
    public int StatusCode { get; }
    public string ErrorCode { get; }

    protected CmmsDomainException(string message, int statusCode, string errorCode)
        : base(message)
    {
        StatusCode = statusCode;
        ErrorCode = errorCode;
    }
}

public sealed class ValidationException : CmmsDomainException
{
    public ValidationException(string message)
        : base(message, 400, "VALIDATION_ERROR") { }
}

public sealed class ForbiddenDomainException : CmmsDomainException
{
    public ForbiddenDomainException(string message)
        : base(message, 403, "FORBIDDEN") { }
}

public sealed class NotFoundDomainException : CmmsDomainException
{
    public NotFoundDomainException(string message)
        : base(message, 404, "NOT_FOUND") { }
}

public sealed class InvalidStateTransitionException : CmmsDomainException
{
    public InvalidStateTransitionException(string message)
        : base(message, 409, "INVALID_STATE_TRANSITION") { }
}

public sealed class ConcurrencyConflictException : CmmsDomainException
{
    public ConcurrencyConflictException(string message)
        : base(message, 409, "CONCURRENCY_CONFLICT") { }
}

public sealed class BusinessRuleException : CmmsDomainException
{
    public BusinessRuleException(string message)
        : base(message, 422, "BUSINESS_RULE_VIOLATION") { }
}

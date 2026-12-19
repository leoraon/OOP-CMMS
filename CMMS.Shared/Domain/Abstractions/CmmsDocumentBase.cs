using System.ComponentModel.DataAnnotations.Schema;

namespace CMMS.Shared.Domain.Abstractions;

/// <summary>
/// Lớp trừu tượng gốc cho các chứng từ và thực thể danh mục có quy trình phê duyệt/kiểm định trong CMMS.
/// Cho phép áp dụng Đa hình &amp; Liskov Substitution Principle (LSP) xuyên biên giới TV1 và TV2.
/// </summary>
public abstract class CmmsDocumentBase
{
    [NotMapped]
    public virtual string DocumentCode { get; protected set; } = string.Empty;

    [NotMapped]
    public virtual string Status { get; protected set; } = string.Empty;

    [NotMapped]
    public virtual DateTime CreatedAt { get; protected set; } = DateTime.Now;

    /// <summary>
    /// Kiểm tra toàn vẹn nghiệp vụ trước khi lưu/phê duyệt hoặc gửi đi.
    /// Các lớp con phải tự ghi đè quy tắc bất biến riêng nhưng không được làm suy yếu hợp đồng lớp cha.
    /// </summary>
    public abstract void ValidateBeforeSubmit();

    /// <summary>
    /// Sinh nhãn mô tả chuẩn phục vụ ghi nhật ký kiểm toán hệ thống (NHAT_KY_HE_THONG).
    /// </summary>
    public virtual string GetAuditLabel() => $"{GetType().Name}:{DocumentCode} [{Status}]";
}

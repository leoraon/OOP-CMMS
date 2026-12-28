using CMMS.Shared.Domain.Exceptions;

namespace CMMS.Shared.Domain.Abstractions;

/// <summary>
/// Bộ kiểm định đa hình cho mọi chứng từ kế thừa <see cref="CmmsDocumentBase"/>.
/// Minh họa Cross-Module Liskov Substitution Principle (LSP):
/// xử lý thống nhất chứng từ của cả TV1 và TV2 mà không dùng ép kiểu hay kiểm tra kiểu cụ thể.
/// </summary>
public sealed class DocumentSubmissionValidator
{
    public string ValidateAndBuildAuditLabel(CmmsDocumentBase document)
    {
        if (document is null)
            throw new ValidationException("Chứng từ kiểm định không được null.");

        document.ValidateBeforeSubmit();
        return document.GetAuditLabel();
    }

    public IReadOnlyList<string> ValidateBatch(IEnumerable<CmmsDocumentBase> documents)
    {
        if (documents is null)
            throw new ValidationException("Danh sách chứng từ kiểm định không được null.");

        var labels = new List<string>();
        foreach (var doc in documents)
        {
            labels.Add(ValidateAndBuildAuditLabel(doc));
        }
        return labels;
    }
}

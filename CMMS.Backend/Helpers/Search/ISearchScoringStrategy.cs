namespace CMMS.Backend.Helpers.Search;

/// <summary>
/// Kết quả chấm điểm tìm kiếm: chứa tổng điểm liên quan và danh sách từ khóa khớp.
/// </summary>
public sealed record SearchMatchResult(int Score, IReadOnlyList<string> MatchedTerms)
{
    public bool IsMatch => Score > 0;
}

/// <summary>
/// GoF Behavioral Pattern — Strategy:
/// chuẩn hóa giao diện thuật toán chấm điểm và tìm kiếm trên nhiều trường văn bản.
/// Có thể hoán đổi nóng hoặc mở rộng thuật toán mới tuân thủ OCP mà không sửa Service/Helper.
/// </summary>
public interface ISearchScoringStrategy
{
    string StrategyName { get; }
    IReadOnlyList<string> ExtractTokens(string? rawQuery);
    SearchMatchResult Evaluate(string? rawQuery, params string?[] weightedFields);
}

namespace CMMS.Backend.Helpers.Search;

/// <summary>
/// Chiến lược tìm kiếm khớp chặt toàn bộ từ khóa (Strict AND) theo chuẩn tra cứu mã chính xác.
/// </summary>
public sealed class ExactPrefixSearchStrategy : ISearchScoringStrategy
{
    public string StrategyName => "ExactAndMatch";

    public IReadOnlyList<string> ExtractTokens(string? rawQuery)
    {
        var norm = TextSearchHelper.Normalize(rawQuery);
        if (string.IsNullOrWhiteSpace(norm))
            return [];

        return norm.Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Distinct(StringComparer.Ordinal)
            .ToList();
    }

    public SearchMatchResult Evaluate(string? rawQuery, params string?[] weightedFields)
    {
        if (string.IsNullOrWhiteSpace(rawQuery))
            return new SearchMatchResult(1, []);

        var tokens = ExtractTokens(rawQuery);
        if (tokens.Count == 0)
            return new SearchMatchResult(1, []);

        var normFields = weightedFields
            .Where(f => !string.IsNullOrWhiteSpace(f))
            .Select(TextSearchHelper.Normalize)
            .ToArray();

        if (normFields.Length == 0)
            return new SearchMatchResult(0, []);

        int score = 0;
        var matched = new List<string>();
        foreach (var token in tokens)
        {
            bool found = false;
            for (int i = 0; i < weightedFields.Length; i++)
            {
                var nf = TextSearchHelper.Normalize(weightedFields[i]);
                if (nf.Contains(token, StringComparison.Ordinal))
                {
                    score += 25 * (weightedFields.Length - i);
                    found = true;
                    break;
                }
            }
            if (!found)
                return new SearchMatchResult(0, []);

            matched.Add(token);
        }

        return new SearchMatchResult(score, matched);
    }
}

using System.Text.RegularExpressions;

namespace CMMS.Backend.Helpers.Search;

/// <summary>
/// Chiến lược tìm kiếm ngôn ngữ tự nhiên tiếng Việt (Weighted OR + Stop-word removal + Relevance ranking).
/// Cho phép kỹ thuật viên/người vận hành nhập câu mô tả tự nhiên như "máy phay bị nóng trục chính kêu rít".
/// </summary>
public sealed class WeightedNaturalSearchStrategy : ISearchScoringStrategy
{
    private static readonly Regex SeparatorRegex = new(@"[\s,.;:!?/\\()\[\]{}\-_+=""']+", RegexOptions.Compiled);

    private static readonly HashSet<string> StopWords = new(StringComparer.Ordinal)
    {
        "bi", "may", "khi", "dang", "loi", "su", "co", "thi", "la", "ca", "cua", "voi",
        "va", "hay", "hoac", "o", "tai", "cho", "nen", "do", "vao", "ra", "len", "xuong",
        "qua", "nhung", "khong", "thay", "phat", "hien", "duoc", "bi", "rat", "nhieu",
        "luc", "tu", "bi", "bi", "bi", "bi", "mot", "cac", "nay", "kia", "do", "bi"
    };

    public string StrategyName => "WeightedNaturalVietnamese";

    public IReadOnlyList<string> ExtractTokens(string? rawQuery)
    {
        var normalized = TextSearchHelper.Normalize(rawQuery);
        if (string.IsNullOrWhiteSpace(normalized))
            return [];

        var allTokens = SeparatorRegex.Split(normalized)
            .Where(t => t.Length >= 2 || (t.Length == 1 && char.IsDigit(t[0])))
            .Distinct(StringComparer.Ordinal)
            .ToList();

        if (allTokens.Count == 0)
            return [];

        var meaningful = allTokens.Where(t => !StopWords.Contains(t)).ToList();
        return meaningful.Count > 0 ? meaningful : allTokens;
    }

    public SearchMatchResult Evaluate(string? rawQuery, params string?[] weightedFields)
    {
        if (string.IsNullOrWhiteSpace(rawQuery))
            return new SearchMatchResult(1, []);

        var normQuery = SeparatorRegex.Replace(TextSearchHelper.Normalize(rawQuery), " ").Trim();
        var tokens = ExtractTokens(rawQuery);
        if (tokens.Count == 0)
            return new SearchMatchResult(1, []);

        var fieldCount = weightedFields.Length;
        var normalizedFields = new string[fieldCount];
        for (int i = 0; i < fieldCount; i++)
        {
            normalizedFields[i] = SeparatorRegex.Replace(TextSearchHelper.Normalize(weightedFields[i]), " ").Trim();
        }

        if (normalizedFields.All(string.IsNullOrEmpty))
            return new SearchMatchResult(0, []);

        int score = 0;
        var matched = new List<string>();

        // Thưởng cao khi khớp nguyên cụm từ truy vấn
        for (int i = 0; i < fieldCount; i++)
        {
            if (string.IsNullOrEmpty(normalizedFields[i])) continue;
            int weight = fieldCount - i;
            if (!string.IsNullOrEmpty(normQuery) && normalizedFields[i].Contains(normQuery, StringComparison.Ordinal))
            {
                score += 60 * weight;
            }
        }

        // Chấm điểm từng từ khóa có nghĩa theo cơ chế OR nới lỏng + trọng số trường ưu tiên
        foreach (var token in tokens)
        {
            int bestTokenWeight = 0;
            for (int i = 0; i < fieldCount; i++)
            {
                var fieldVal = normalizedFields[i];
                if (string.IsNullOrEmpty(fieldVal)) continue;

                int weight = fieldCount - i;
                if (fieldVal.Contains(token, StringComparison.Ordinal))
                {
                    bestTokenWeight = Math.Max(bestTokenWeight, 20 * weight);
                }
            }

            if (bestTokenWeight > 0)
            {
                score += bestTokenWeight;
                matched.Add(token);
            }
        }

        // Thưởng độ phủ token khi câu mô tả dài khớp nhiều từ khóa cùng lúc
        if (matched.Count > 1 && tokens.Count > 1)
        {
            double coverageRatio = (double)matched.Count / tokens.Count;
            score += (int)Math.Round(coverageRatio * 50);
        }

        return new SearchMatchResult(score, matched);
    }
}

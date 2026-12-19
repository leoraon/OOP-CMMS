using System.Globalization;
using System.Text;
using CMMS.Backend.Helpers.Search;

namespace CMMS.Backend.Helpers;

public static class TextSearchHelper
{
    public static ISearchScoringStrategy DefaultNaturalStrategy { get; } = new WeightedNaturalSearchStrategy();

    public static string Normalize(string? input)
    {
        if (string.IsNullOrWhiteSpace(input))
            return string.Empty;

        var decomposed = input.Trim().Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(decomposed.Length);

        foreach (var ch in decomposed)
        {
            var category = CharUnicodeInfo.GetUnicodeCategory(ch);
            if (category == UnicodeCategory.NonSpacingMark)
                continue;

            var lower = char.ToLowerInvariant(ch) switch
            {
                'đ' => 'd',
                'Đ' => 'd',
                var c => c
            };
            sb.Append(lower);
        }

        return sb.ToString().Normalize(NormalizationForm.FormC);
    }

    public static bool MatchesKeyword(string? keyword, params string?[] fields)
    {
        if (string.IsNullOrWhiteSpace(keyword))
            return true;

        var normKeyword = Normalize(keyword);
        if (string.IsNullOrEmpty(normKeyword))
            return true;

        var tokens = normKeyword.Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (tokens.Length == 0)
            return true;

        var normFields = fields
            .Where(f => !string.IsNullOrWhiteSpace(f))
            .Select(Normalize)
            .ToArray();

        if (normFields.Length == 0)
            return false;

        foreach (var token in tokens)
        {
            bool tokenMatched = false;
            foreach (var nf in normFields)
            {
                if (nf.Contains(token, StringComparison.Ordinal))
                {
                    tokenMatched = true;
                    break;
                }
            }
            if (!tokenMatched)
                return false;
        }

        return true;
    }

    public static IReadOnlyList<string> TokenizeNatural(string? query, ISearchScoringStrategy? strategy = null)
        => (strategy ?? DefaultNaturalStrategy).ExtractTokens(query);

    public static SearchMatchResult ScoreNatural(
        string? query,
        ISearchScoringStrategy? strategy = null,
        params string?[] weightedFields)
        => (strategy ?? DefaultNaturalStrategy).Evaluate(query, weightedFields);

    public static bool MatchesNatural(string? query, params string?[] weightedFields)
        => ScoreNatural(query, null, weightedFields).IsMatch;
}

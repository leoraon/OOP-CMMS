using System.Globalization;
using System.Text.RegularExpressions;

namespace CMMS.Backend.Helpers.Exporters;

/// <summary>
/// Chuẩn hóa định dạng hiển thị số (#,##0), thập phân (#,##0.00), chênh lệch và nhận diện ô số khi xuất Excel/PDF.
/// </summary>
public static partial class ReportFormatHelper
{
    public static string FormatInt(int value)
        => value.ToString("#,##0", CultureInfo.InvariantCulture);

    public static string FormatDecimal(decimal value)
        => value.ToString("#,##0.00", CultureInfo.InvariantCulture);

    public static string FormatDouble(double value)
        => value.ToString("#,##0.00", CultureInfo.InvariantCulture);

    public static string FormatSignedDelta(decimal value)
        => value.ToString("+#,##0.##;-#,##0.##;0", CultureInfo.InvariantCulture);

    /// <summary>
    /// Nhận diện chuỗi số thuần (kể cả có dấu phẩy ngăn cách hàng nghìn hoặc dấu +/-) để căn phải và gán NumberFormat.
    /// Không khớp với mã định danh, số điện thoại bắt đầu bằng 0 hoặc ngày dd/MM/yyyy.
    /// </summary>
    public static bool TryParseFormattedNumericCell(string? raw, out double number, out bool hasDecimals)
    {
        number = 0;
        hasDecimals = false;
        if (string.IsNullOrWhiteSpace(raw))
            return false;

        var trimmed = raw.Trim();
        if (!NumericCellRegex().IsMatch(trimmed))
            return false;

        var digitsOnly = trimmed.TrimStart('+', '-');
        if (digitsOnly.Length > 1 && digitsOnly.StartsWith('0') && digitsOnly[1] != '.')
            return false;

        hasDecimals = digitsOnly.Contains('.');
        return double.TryParse(
            trimmed,
            NumberStyles.AllowLeadingSign | NumberStyles.AllowThousands | NumberStyles.AllowDecimalPoint,
            CultureInfo.InvariantCulture,
            out number);
    }

    [GeneratedRegex(@"^[+-]?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$")]
    private static partial Regex NumericCellRegex();
}

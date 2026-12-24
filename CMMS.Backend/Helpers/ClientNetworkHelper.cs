using System.Net;
using System.Net.Sockets;
using CMMS.Shared.Enums;

namespace CMMS.Backend.Helpers;

/// <summary>
/// Xác định địa chỉ IP thực của client (hỗ trợ Cloudflare Tunnel / Reverse Proxy)
/// và phân loại nguồn truy cập là mạng LAN nội bộ hay Internet từ xa.
/// </summary>
public static class ClientNetworkHelper
{
    public static (string? DiaChiIP, string NguonTruyCap) Resolve(HttpContext? ctx)
    {
        if (ctx == null)
            return ("127.0.0.1", CmmsConstants.NguonTruyCap.Lan);

        var remoteIp = ctx.Connection.RemoteIpAddress;
        if (remoteIp != null && remoteIp.IsIPv4MappedToIPv6)
            remoteIp = remoteIp.MapToIPv4();

        // Chỉ tin cậy các header Reverse Proxy / Cloudflare Tunnel khi kết nối trực tiếp đến từ loopback
        // (cloudflared / Nginx cục bộ) hoặc trong môi trường kiểm thử nội bộ (RemoteIpAddress == null).
        bool trustForwardedHeaders = remoteIp == null || IPAddress.IsLoopback(remoteIp);

        IPAddress? resolvedIp = trustForwardedHeaders
            ? TryParseHeaderIp(ctx.Request.Headers["CF-Connecting-IP"].FirstOrDefault())
                ?? TryParseForwardedFor(ctx.Request.Headers["X-Forwarded-For"].FirstOrDefault())
                ?? remoteIp
            : remoteIp;

        if (resolvedIp == null)
            return ("127.0.0.1", CmmsConstants.NguonTruyCap.Lan);

        if (resolvedIp.IsIPv4MappedToIPv6)
            resolvedIp = resolvedIp.MapToIPv4();

        var ipStr = resolvedIp.ToString();
        if (ipStr.Length > 45)
            ipStr = ipStr[..45];

        var nguon = IsPrivateOrLoopback(resolvedIp)
            ? CmmsConstants.NguonTruyCap.Lan
            : CmmsConstants.NguonTruyCap.Internet;

        return (ipStr, nguon);
    }

    private static IPAddress? TryParseForwardedFor(string? rawHeader)
    {
        if (string.IsNullOrWhiteSpace(rawHeader)) return null;
        foreach (var part in rawHeader.Split(',', StringSplitOptions.RemoveEmptyEntries))
        {
            var parsed = TryParseHeaderIp(part);
            if (parsed != null) return parsed;
        }
        return null;
    }

    private static IPAddress? TryParseHeaderIp(string? candidate)
    {
        if (string.IsNullOrWhiteSpace(candidate)) return null;
        var clean = candidate.Trim();
        if (clean.StartsWith('[') && clean.Contains(']'))
        {
            var closeIdx = clean.IndexOf(']');
            clean = clean[1..closeIdx];
        }
        else if (clean.Count(c => c == ':') == 1)
        {
            var colonIdx = clean.IndexOf(':');
            clean = clean[..colonIdx];
        }

        return IPAddress.TryParse(clean, out var ip) ? ip : null;
    }

    public static bool IsPrivateOrLoopback(IPAddress ip)
    {
        if (ip.IsIPv4MappedToIPv6)
            ip = ip.MapToIPv4();

        if (IPAddress.IsLoopback(ip))
            return true;

        if (ip.AddressFamily == AddressFamily.InterNetwork)
        {
            var b = ip.GetAddressBytes();
            if (b[0] == 10) return true; // 10.0.0.0/8
            if (b[0] == 172 && b[1] >= 16 && b[1] <= 31) return true; // 172.16.0.0/12
            if (b[0] == 192 && b[1] == 168) return true; // 192.168.0.0/16
            if (b[0] == 169 && b[1] == 254) return true; // 169.254.0.0/16 link-local
            if (b[0] == 127) return true;
            return false;
        }

        if (ip.AddressFamily == AddressFamily.InterNetworkV6)
        {
            if (ip.IsIPv6LinkLocal || ip.IsIPv6SiteLocal) return true;
            var b = ip.GetAddressBytes();
            if ((b[0] & 0xFE) == 0xFC) return true; // fc00::/7 ULA
        }

        return false;
    }
}

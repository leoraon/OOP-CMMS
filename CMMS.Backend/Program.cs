using System.Security.Claims;
using System.Text;
using System.Text.Json;
using CMMS.Backend.Entities;
using CMMS.Backend.Helpers;
using CMMS.Backend.Helpers.Exporters;
using CMMS.Backend.Helpers.Search;
using CMMS.Backend.Repositories.Adapters;
using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Security;
using CMMS.Backend.Services;
using CMMS.Backend.Services.Background;
using CMMS.Backend.Services.Contracts;
using CMMS.Backend.Services.Events;
using CMMS.Backend.Services.Implementations;
using CMMS.Backend.Services.Interfaces;
using CMMS.Shared.Domain.Abstractions;
using CMMS.Shared.DTOs.Common;
using CMMS.Shared.Enums;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using QuestPDF.Infrastructure;
using Scalar.AspNetCore;

QuestPDF.Settings.License = LicenseType.Community;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddOpenApi();
builder.Services.AddHttpContextAccessor();
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll", policy =>
    {
        policy.SetIsOriginAllowed(_ => true)
              .AllowAnyMethod()
              .AllowAnyHeader()
              .AllowCredentials()
              .WithExposedHeaders("Content-Disposition", "X-CMMS-Network-Source");
    });
});
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    // Mặc định chỉ tin cậy Reverse Proxy / Cloudflare Tunnel chạy tại loopback (127.0.0.1 / ::1);
    // có thể bổ sung proxy tin cậy qua NetworkSettings:TrustedProxies trong appsettings.json.
    var trustedProxies = builder.Configuration.GetSection("NetworkSettings:TrustedProxies").Get<string[]>();
    if (trustedProxies is { Length: > 0 })
    {
        foreach (var proxy in trustedProxies)
        {
            if (System.Net.IPAddress.TryParse(proxy?.Trim(), out var ip))
                options.KnownProxies.Add(ip);
        }
    }
});

// 1. Cấu hình MySQL 8.0 qua MySql.EntityFrameworkCore (.NET 10)
var connStr = builder.Configuration.GetConnectionString("DefaultConnection");
if (string.IsNullOrWhiteSpace(connStr))
{
    if (builder.Environment.IsDevelopment())
    {
        connStr = "Server=localhost;Port=3306;Database=cmms_db;User=root;Password=;";
    }
    else
    {
        throw new InvalidOperationException(
            "Thiếu cấu hình ConnectionStrings:DefaultConnection trong môi trường không phải Development.");
    }
}
builder.Services.AddDbContext<CmmsDbContext>(options => options.UseMySQL(connStr));

// 2. Cấu hình JWT Authentication, Cấu hình Kho & Bộ lập lịch PM tự động
builder.Services.Configure<JwtSettings>(builder.Configuration.GetSection("JwtSettings"));
builder.Services.Configure<InventorySettings>(builder.Configuration.GetSection("InventorySettings"));
builder.Services.Configure<PmSchedulerSettings>(builder.Configuration.GetSection("PmSchedulerSettings"));
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<PmSyncLock>();
var jwtSettings = builder.Configuration.GetSection("JwtSettings").Get<JwtSettings>();
if (jwtSettings is null || string.IsNullOrWhiteSpace(jwtSettings.SecretKey))
{
    if (builder.Environment.IsDevelopment())
    {
        jwtSettings ??= new JwtSettings();
        jwtSettings.SecretKey = "CMMS_Default_Dev_Secret_Key_Change_In_Prod_2026!";
    }
    else
    {
        throw new InvalidOperationException(
            "Thiếu cấu hình JwtSettings:SecretKey trong môi trường không phải Development.");
    }
}

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtSettings.Issuer,
            ValidAudience = jwtSettings.Audience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSettings.SecretKey))
        };
        options.Events = new JwtBearerEvents
        {
            OnTokenValidated = async ctx =>
            {
                var idVal = ctx.Principal?.FindFirst("taiKhoanId")?.Value;
                if (!int.TryParse(idVal, out int tkId))
                {
                    ctx.Fail("Token thiếu thông tin tài khoản.");
                    return;
                }

                var db = ctx.HttpContext.RequestServices.GetRequiredService<CmmsDbContext>();
                var timeProvider = ctx.HttpContext.RequestServices.GetRequiredService<TimeProvider>();
                var now = timeProvider.GetLocalNow().DateTime;

                TAI_KHOAN? tk;
                try
                {
                    tk = await db.TAI_KHOAN.AsNoTracking()
                        .Include(t => t.NhanVien)
                        .Include(t => t.VaiTro).ThenInclude(v => v.VAI_TRO_QUYEN)
                        .FirstOrDefaultAsync(t => t.TaiKhoanId == tkId, ctx.HttpContext.RequestAborted);
                }
                catch (OperationCanceledException) when (ctx.HttpContext.RequestAborted.IsCancellationRequested)
                {
                    ctx.Fail("Yêu cầu đã bị hủy từ phía máy khách.");
                    return;
                }

                if (tk == null
                    || tk.TrangThaiTaiKhoan != CmmsConstants.TrangThaiTaiKhoan.DangHoatDong
                    || tk.NhanVien.TrangThai != CmmsConstants.TrangThaiNhanVien.DangLamViec
                    || (tk.ThoiDiemMoKhoaTam.HasValue && tk.ThoiDiemMoKhoaTam.Value > now))
                {
                    ctx.Fail("Phiên đăng nhập không còn hiệu lực.");
                    return;
                }

                if (ctx.Principal?.Identity is ClaimsIdentity identity)
                {
                    var oldClaims = identity.Claims
                        .Where(c => c.Type is "perm" or "vaiTroId" or ClaimTypes.Role)
                        .ToList();
                    foreach (var c in oldClaims)
                        identity.RemoveClaim(c);

                    identity.AddClaim(new Claim("vaiTroId", tk.VaiTroId.ToString()));
                    identity.AddClaim(new Claim(ClaimTypes.Role, tk.VaiTro.TenVaiTro));
                    foreach (var perm in tk.VaiTro.VAI_TRO_QUYEN.Select(q => q.MaQuyen).Distinct())
                        identity.AddClaim(new Claim("perm", perm));
                }
            },
            OnChallenge = async ctx =>
            {
                ctx.HandleResponse();
                ctx.Response.StatusCode = StatusCodes.Status401Unauthorized;
                ctx.Response.ContentType = "application/json";
                await ctx.Response.WriteAsync(JsonSerializer.Serialize(
                    ApiResponse<object>.Fail("Phiên đăng nhập không hợp lệ hoặc đã hết hạn."),
                    JsonSerializerOptions.Web));
            }
        };
    });

builder.Services.AddAuthorization();

// 3. Đăng ký Helpers, Exporters (Strategy + Decorator Pattern OOP), Background Service và 17 Services
builder.Services.AddScoped<JwtTokenHelper>();
builder.Services.AddScoped<AuditLogHelper>();
builder.Services.AddScoped<FileStorageHelper>();
builder.Services.AddHostedService<PmAutoSyncBackgroundService>();

builder.Services.AddSingleton<ExcelReportExporter>();
builder.Services.AddSingleton<PdfReportExporter>();
builder.Services.AddSingleton<IReportExporter>(sp =>
    new AuditLoggingExporterDecorator(
        sp.GetRequiredService<ExcelReportExporter>(),
        sp.GetRequiredService<ILogger<AuditLoggingExporterDecorator>>()));
builder.Services.AddSingleton<IReportExporter>(sp =>
    new AuditLoggingExporterDecorator(
        sp.GetRequiredService<PdfReportExporter>(),
        sp.GetRequiredService<ILogger<AuditLoggingExporterDecorator>>()));

// 4. Đăng ký OOP Shared Foundation: Strategy tìm kiếm, LSP Validator, UnitOfWork, Domain Event Bus & Ports
builder.Services.AddSingleton<ISearchScoringStrategy, WeightedNaturalSearchStrategy>();
builder.Services.AddSingleton<DocumentSubmissionValidator>();
builder.Services.AddScoped<IUnitOfWork, EfUnitOfWork>();
builder.Services.AddScoped<IDomainEventBus, InProcessDomainEventBus>();
builder.Services.AddScoped<IKhoInventoryPort, EfKhoInventoryPort>();
builder.Services.AddScoped<IEquipmentPort, EfEquipmentPort>();
builder.Services.AddScoped<IDomainEventHandler<WorkOrderStartedEvent>, WorkOrderLifecycleCrossModuleHandler>();
builder.Services.AddScoped<IDomainEventHandler<WorkOrderClosedEvent>, WorkOrderLifecycleCrossModuleHandler>();
builder.Services.AddScoped<IDomainEventHandler<WorkOrderCancelledEvent>, WorkOrderLifecycleCrossModuleHandler>();
builder.Services.AddScoped<IDomainEventHandler<EquipmentDecommissionedEvent>, WorkOrderLifecycleCrossModuleHandler>();
builder.Services.AddTv2Architecture();
builder.Services.AddScoped<IThietBiRepository, EfThietBiRepository>();
builder.Services.AddScoped<IYeuCauRepository, EfYeuCauRepository>();
builder.Services.AddScoped<IKhoRepository, EfKhoRepository>();
builder.Services.AddScoped<IDanhMucRepository, EfDanhMucRepository>();
builder.Services.AddScoped<ITv1ReportQueryRepository, EfTv1ReportQueryRepository>();
builder.Services.AddScoped<IPublicQueryRepository, EfPublicQueryRepository>();
builder.Services.AddScoped<IBackupRepository, EfBackupRepository>();

// --- SERVICES TV1 (Tài sản thiết bị, Báo hỏng/SLA, Kho phụ tùng) ---
builder.Services.AddSingleton<CMMS.Shared.Policies.IIncidentSlaPolicy, CMMS.Shared.Policies.CriticalMachineStopSlaPolicy>();
builder.Services.AddSingleton<CMMS.Shared.Policies.IIncidentSlaPolicy, CMMS.Shared.Policies.StandardSlaPolicy>();
builder.Services.AddScoped<IThietBiService, ThietBiService>();
builder.Services.AddScoped<IYeuCauService, YeuCauService>();
builder.Services.AddScoped<IKhoService, KhoService>();

// --- SERVICES TV2 (Hệ thống, Bảo mật, PM, Lệnh bảo trì, Tri thức & Dashboard) ---
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<INhanSuService, NhanSuService>();
builder.Services.AddScoped<IPhanQuyenService, PhanQuyenService>();
builder.Services.AddScoped<INhatKyService, NhatKyService>();
builder.Services.AddScoped<IBieuMauService, BieuMauService>();
builder.Services.AddScoped<IChecklistService, ChecklistService>();
builder.Services.AddScoped<IKeHoachService, KeHoachService>();
builder.Services.AddScoped<ILenhBaoTriService, LenhBaoTriService>();
builder.Services.AddScoped<IDashboardService, DashboardService>();

// --- SERVICES TÍCH HỢP CHUNG TV1 & TV2 (Danh mục, Báo cáo BC1-BC7, Cổng công khai, Sao lưu) ---
builder.Services.AddScoped<IDanhMucService, DanhMucService>();
builder.Services.AddScoped<IBaoCaoService, BaoCaoService>();
builder.Services.AddScoped<IPublicQueryService, PublicQueryService>();
builder.Services.AddScoped<IBackupService, BackupService>();

var app = builder.Build();

// Giải mã IP thật từ Reverse Proxy / Cloudflare Tunnel trước khi kiểm toán LAN/Internet
app.UseForwardedHeaders();

// Middleware xử lý ngoại lệ thống nhất (CmmsDomainException -> HTTP 400/403/404/409/422)
app.UseMiddleware<ExceptionHandlingMiddleware>();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference(options =>
    {
        options.WithTitle("CMMS Web API Reference (.NET 10)");
    });
}

if (builder.Configuration.GetValue<bool>("NetworkSettings:EnforceHttpsRedirection"))
{
    app.UseHttpsRedirection();
}

// Chặn truy cập tĩnh trực tiếp vào biểu mẫu nội bộ & ảnh sự cố (chỉ cho phép tải qua API có JWT)
app.Use(async (context, next) =>
{
    var rawPath = context.Request.Path.Value ?? string.Empty;
    var p = "/" + rawPath.TrimStart('/');
    if (p.StartsWith("/bieu-mau", StringComparison.OrdinalIgnoreCase)
        || p.StartsWith("/anh-su-co", StringComparison.OrdinalIgnoreCase)
        || p.StartsWith("/uploads/suco_anh", StringComparison.OrdinalIgnoreCase)
        || p.StartsWith("/uploads/bieu_mau", StringComparison.OrdinalIgnoreCase))
    {
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        context.Response.ContentType = "application/json";
        await context.Response.WriteAsync(JsonSerializer.Serialize(
            ApiResponse<object>.Fail("Tài nguyên nội bộ yêu cầu đăng nhập và truy cập qua API xác thực."),
            JsonSerializerOptions.Web));
        return;
    }

    await next();
});

app.UseCors("AllowAll");

app.UseDefaultFiles();
app.UseStaticFiles();
app.UseAuthentication();
app.UseAuthorization();
app.UseMiddleware<AutoAuditMiddleware>();
app.MapGet("/health", () => Results.Ok(ApiResponse<object>.Ok(
    new { status = "Healthy", service = "CMMS.Backend", utcNow = DateTime.UtcNow },
    "Hệ thống CMMS đang hoạt động bình thường.")))
    .AllowAnonymous();
app.MapControllers();
app.Map("/api/{**slug}", () => Results.NotFound(ApiResponse<object>.Fail("Không tìm thấy API endpoint.")));
app.MapFallbackToFile("index.html");

app.Run();

public partial class Program { }

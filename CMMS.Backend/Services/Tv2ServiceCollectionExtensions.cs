using CMMS.Backend.Domain.States.LenhBaoTri;
using CMMS.Backend.Repositories.Adapters;
using CMMS.Backend.Repositories.Implementations;
using CMMS.Backend.Repositories.Interfaces;
using CMMS.Backend.Services.Contracts;
using CMMS.Backend.Services.Implementations;
using CMMS.Backend.Services.Interfaces;

namespace CMMS.Backend.Services;

public static class Tv2ServiceCollectionExtensions
{
    public static IServiceCollection AddTv2Architecture(this IServiceCollection services)
    {
        services.AddScoped<IAuditWriter, AuditHelperAdapter>();

        // TV2 Repositories (DAL)
        services.AddScoped<IAuthRepository, EfAuthRepository>();
        services.AddScoped<INhanSuRepository, EfNhanSuRepository>();
        services.AddScoped<IPhanQuyenRepository, EfPhanQuyenRepository>();
        services.AddScoped<INhatKyRepository, EfNhatKyRepository>();
        services.AddScoped<IBieuMauRepository, EfBieuMauRepository>();
        services.AddScoped<IChecklistRepository, EfChecklistRepository>();
        services.AddScoped<IKeHoachRepository, EfKeHoachRepository>();
        services.AddScoped<ILenhBaoTriRepository, EfLenhBaoTriRepository>();
        services.AddScoped<IKnowledgeBaseRepository, EfKnowledgeBaseRepository>();
        services.AddScoped<IDashboardQueryRepository, EfDashboardQueryRepository>();

        // GoF State Registry + Cross-Module Ports từ phía TV2
        services.AddSingleton<IWorkOrderStateRegistry, WorkOrderStateRegistry>();
        services.AddScoped<IKnowledgeBaseService, KnowledgeBaseService>();
        services.AddScoped<IKnowledgeBaseQueryPort>(sp => sp.GetRequiredService<IKnowledgeBaseService>());
        services.AddScoped<IWorkOrderPort>(sp => (IWorkOrderPort)sp.GetRequiredService<ILenhBaoTriService>());

        return services;
    }
}

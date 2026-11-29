using Common;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using ProjectKidsnote.Configuration;

namespace ProjectKidsnote.Services;

public static class KidsnoteServiceCollectionExtensions
{
    public static IServiceCollection AddKidsnoteService(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var options = configuration.GetSection(KidsnoteOptions.SectionName).Get<KidsnoteOptions>();

        services.AddSingleton(options!);
        services.AddSingleton<KidsnoteFamilies>();
        services.AddScoped<KidsnoteMenuState>();
        services.AddScoped<KidsnoteSessions>();
        services.AddSingleton<KidsnoteEncryption>();
        services.AddSingleton<KidsnoteCredentials>();
        services.AddKeyedSingleton<IFileSystem>(
            nameof(KidsnoteService),
            (provider, _) =>
            {
                var kidsnoteOptions = provider.GetRequiredService<KidsnoteOptions>();
                var fileSystemService = provider.GetRequiredService<IFileSystemService>();
                var files = fileSystemService.GetFileSystem(kidsnoteOptions.FileSystemSelect, kidsnoteOptions.Path);
                return new KidsnoteJsonFileSystem(files, provider.GetRequiredService<ISerializer>(),
                    provider.GetRequiredService<KidsnoteEncryption>());
            });

        return services;
    }
}

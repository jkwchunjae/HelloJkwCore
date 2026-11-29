using System.Security.Cryptography;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using ProjectKidsnote.Models.Reports;
using ProjectKidsnote.Services;

namespace Tests.Kidsnote;

public sealed class KidsnoteJsonFileSystemTest
{
    [Fact]
    public async Task RegisteredStorageWritesIdenticalCiphertextToMainAndBackup()
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string> { ["Kidsnote:AuthEncrypt:Secret"] = "test-only" })
            .Build();
        var serializer = new Json([]);
        var paths = new Paths(new PathMap { InMemory = new() }, FileSystemType.InMemory);
        var main = new InMemoryFileSystem(paths, serializer);
        var backup = new InMemoryFileSystem(paths, serializer);
        var queue = new BackgroundTaskQueue();
        var fileSystemService = new Mock<IFileSystemService>();
        fileSystemService.Setup(service => service.GetFileSystem(It.IsAny<FileSystemSelectOption>(), It.IsAny<PathMap>()))
            .Returns(new BackupFileSystem(main, backup, queue));
        using var services = new ServiceCollection()
            .AddSingleton<IConfiguration>(configuration)
            .AddSingleton<ISerializer>(serializer)
            .AddSingleton(fileSystemService.Object)
            .AddKidsnoteService(configuration)
            .BuildServiceProvider();

        var files = services.GetRequiredKeyedService<IFileSystem>(nameof(KidsnoteService));
        static string IndexPath(Paths _) => "/reports/_index.json";
        var index = new KidsnoteReportIndex
        {
            Reports = [new KidsnoteReportIndexItem { ReportId = 1, DateWritten = "2026-08-02" }],
        };
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
        (await files.WriteJsonAsync(IndexPath, index, timeout.Token)).Should().BeTrue();
        var copy = await queue.DequeueAsync(timeout.Token);
        await copy(timeout.Token);

        var stored = await main.ReadTextAsync(IndexPath);
        stored.Should().StartWith("\"kidsnote-encrypted:v1:");
        (await backup.ReadTextAsync(IndexPath)).Should().Be(stored);
        (await files.ReadJsonAsync<KidsnoteReportIndex>(IndexPath)).Should().BeEquivalentTo(index);

        var payload = serializer.Deserialize<string>(stored);
        var firstByte = "kidsnote-encrypted:v1:".Length;
        var tampered = payload[..firstByte] + (payload[firstByte] == 'A' ? 'B' : 'A') + payload[(firstByte + 1)..];
        await main.WriteTextAsync(IndexPath, serializer.SerializeNoIndent(tampered));
        await Assert.ThrowsAnyAsync<CryptographicException>(() => files.ReadJsonAsync<KidsnoteReportIndex>(IndexPath));
    }
}

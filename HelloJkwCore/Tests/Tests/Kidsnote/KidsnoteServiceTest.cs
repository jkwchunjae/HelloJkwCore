using System.Text.Json;
using Microsoft.Extensions.Configuration;
using ProjectKidsnote;
using ProjectKidsnote.Client;
using ProjectKidsnote.Models.Parents;
using ProjectKidsnote.Models.Reports;
using ProjectKidsnote.Services;

namespace Tests.Kidsnote;

public sealed class KidsnoteServiceTest
{
    private const long ReportId = 1234;
    private const long ClassId = 20;
    private const long ChildId = 30;
    private const long CenterId = 40;

    private readonly InMemoryFileSystem _fileSystem;
    private readonly KidsnoteJsonFileSystem _encryptedFiles;
    private readonly Mock<IKidsnoteClient> _kidsnoteClient = new();
    private readonly KidsnoteService _service;

    public KidsnoteServiceTest()
    {
        var paths = new PathMap
        {
            InMemory = new Dictionary<string, string>
            {
                [KidsnotePathType.ReportPath] = "/kidsnote/reports",
            },
        };
        var serializer = new Json([]);
        _fileSystem = new InMemoryFileSystem(new Paths(paths, FileSystemType.InMemory), serializer);
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string> { ["Kidsnote:AuthEncrypt:Secret"] = "test-only" })
            .Build();
        _encryptedFiles = new KidsnoteJsonFileSystem(_fileSystem, serializer, new KidsnoteEncryption(configuration));
        _service = new KidsnoteService(_kidsnoteClient.Object, _encryptedFiles);
    }

    [Fact]
    public async Task GetSingleReportAsync_SavesApiResultAndIndex_WhenFileIsMissing()
    {
        var report = CreateReport();
        _kidsnoteClient
            .Setup(client => client.GetSingleReportAsync(
                ReportId,
                It.IsAny<CancellationToken>()))
            .ReturnsAsync(report);

        var result = await _service.GetSingleReportAsync(
            ReportId,
            ChildId);

        result.Should().BeSameAs(report);
        var reportFile = await _fileSystem.ReadTextAsync(paths => paths.KidsReportFile(ChildId, ReportId));
        reportFile.Should().StartWith("\"kidsnote-encrypted:v1:").And.NotContain("Content");
        var indexFile = await _fileSystem.ReadTextAsync(paths => paths.KidsReportRootFile(ChildId));
        indexFile.Should().StartWith("\"kidsnote-encrypted:v1:").And.NotContain(report.DateWritten);
        var savedReport = await _encryptedFiles.ReadJsonAsync<SingleReport>(
            paths => paths.KidsReportFile(ChildId, ReportId));
        savedReport.Id.Should().Be(ReportId);
        savedReport.Content.Should().Be(report.Content);
        savedReport.AttachedImages.Should().ContainSingle();

        var index = await _service.GetReportIndexAsync(ChildId);
        index.Reports.Should().ContainSingle().Which.Should().BeEquivalentTo(
            new KidsnoteReportIndexItem
            {
                ReportId = ReportId,
                DateWritten = report.DateWritten,
            });

        var files = await _fileSystem.GetFilesAsync(
            paths => paths.KidsReportFolder(ChildId));
        files.Should().BeEquivalentTo($"{ReportId}.json", "_index.json");
    }

    [Fact]
    public async Task GetReportIndexAsync_ReturnsEmptyIndex_WhenFileIsMissing()
    {
        var index = await _service.GetReportIndexAsync(ChildId);

        index.Reports.Should().BeEmpty();
    }

    [Fact]
    public async Task GetSingleReportAsync_ReadsFileBeforeCallingApi()
    {
        var savedReport = CreateReport();
        await _fileSystem.WriteJsonAsync(
            paths => paths.KidsReportFile(ChildId, ReportId),
            savedReport);
        await _fileSystem.WriteJsonAsync(paths => paths.KidsReportRootFile(ChildId), new KidsnoteReportIndex
        {
            Reports = [new KidsnoteReportIndexItem { ReportId = ReportId, DateWritten = savedReport.DateWritten }],
        });
        var reportFile = await _fileSystem.ReadTextAsync(paths => paths.KidsReportFile(ChildId, ReportId));
        var indexFile = await _fileSystem.ReadTextAsync(paths => paths.KidsReportRootFile(ChildId));

        var result = await _service.GetSingleReportAsync(
            ReportId,
            ChildId);

        result.Id.Should().Be(savedReport.Id);
        result.Content.Should().Be(savedReport.Content);
        _kidsnoteClient.Verify(
            client => client.GetSingleReportAsync(
                It.IsAny<long>(),
                It.IsAny<CancellationToken>()),
            Times.Never);

        var index = await _service.GetReportIndexAsync(ChildId);
        index.Reports.Should().ContainSingle(item =>
            item.ReportId == ReportId &&
            item.DateWritten == savedReport.DateWritten);
        (await _fileSystem.ReadTextAsync(paths => paths.KidsReportFile(ChildId, ReportId))).Should().Be(reportFile);
        (await _fileSystem.ReadTextAsync(paths => paths.KidsReportRootFile(ChildId))).Should().Be(indexFile);
    }

    [Fact]
    public async Task ConcurrentSessionsShareTheSavedReport()
    {
        var response = new TaskCompletionSource<SingleReport>(TaskCreationOptions.RunContinuationsAsynchronously);
        _kidsnoteClient.Setup(c => c.GetSingleReportAsync(ReportId, It.IsAny<CancellationToken>()))
            .Returns(response.Task);
        var otherSession = new KidsnoteService(_kidsnoteClient.Object, _encryptedFiles);
        var first = _service.GetSingleReportAsync(ReportId, ChildId);
        var second = otherSession.GetSingleReportAsync(ReportId, ChildId);
        response.SetResult(CreateReport());
        await Task.WhenAll(first, second);

        _kidsnoteClient.Verify(c => c.GetSingleReportAsync(ReportId, It.IsAny<CancellationToken>()), Times.Once);
        (await _service.GetReportIndexAsync(ChildId)).Reports.Should().ContainSingle();
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task RejectsReportOfAnotherChildBeforeIndexing(bool cached)
    {
        var otherChild = ChildId + 1;
        var report = CreateReport();
        if (cached)
            await _fileSystem.WriteJsonAsync(p => p.KidsReportFile(otherChild, ReportId), report);
        else
            _kidsnoteClient.Setup(c => c.GetSingleReportAsync(ReportId, It.IsAny<CancellationToken>()))
                .ReturnsAsync(report);

        await Assert.ThrowsAsync<InvalidDataException>(() => _service.GetSingleReportAsync(ReportId, otherChild));
        (await _service.GetReportIndexAsync(otherChild)).Reports.Should().BeEmpty();
    }

    [Fact]
    public void PhotoViewProjectsImagesWithoutNoteContentOrAuthor()
    {
        var report = CreateReport();
        var photos = KidsnoteReportDisplay.ForAccess(report, KidsnoteReadAccess.PhotosOnly);
        var full = KidsnoteReportDisplay.ForAccess(report, KidsnoteReadAccess.ReportsAndPhotos);

        photos.AttachedImages.Should().Equal(report.AttachedImages);
        photos.ReportNote.Should().BeNull();
        full.ReportNote.Should().Be(new KidsnoteReportDisplay.Note(report.AuthorName, report.Content));
        Assert.Throws<UnauthorizedAccessException>(() => KidsnoteReportDisplay.ForAccess(report, KidsnoteReadAccess.None));
    }

    private static SingleReport CreateReport()
    {
        return new SingleReport
        {
            Id = ReportId,
            DateWritten = "2026-08-02",
            Author = new Author
            {
                Id = 1,
                Type = "teacher",
                Name = "선생님",
                Username = "teacher",
            },
            AuthorName = "선생님",
            Center = CenterId,
            Cls = ClassId,
            ClassName = "햇님반",
            Child = ChildId,
            ChildName = "어린이",
            Content = "오늘의 알림장",
            AttachedImages =
            [
                new AttachedImage
                {
                    Id = JsonSerializer.SerializeToElement(1),
                    AccessKey = "key",
                    OriginalFileName = "photo.jpg",
                    Original = "https://example.com/original.jpg",
                    Large = "https://example.com/large.jpg",
                    Small = "https://example.com/small.jpg",
                    SmallResize = "https://example.com/small-resize.jpg",
                    LargeResize = "https://example.com/large-resize.jpg",
                },
            ],
        };
    }
}

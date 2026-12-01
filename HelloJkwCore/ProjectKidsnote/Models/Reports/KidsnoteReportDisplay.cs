using ProjectKidsnote.Models.Parents;

namespace ProjectKidsnote.Models.Reports;

public sealed record KidsnoteReportDisplay(
    long Id, string DateWritten, string ChildName, IReadOnlyList<AttachedImage> AttachedImages,
    KidsnoteReportDisplay.Note? ReportNote)
{
    public sealed record Note(string AuthorName, string Content);

    internal static KidsnoteReportDisplay ForAccess(SingleReport report, KidsnoteReadAccess access) => access switch
    {
        KidsnoteReadAccess.ReportsAndPhotos => new(report.Id, report.DateWritten, report.ChildName,
            report.AttachedImages, new Note(report.AuthorName, report.Content)),
        KidsnoteReadAccess.PhotosOnly => new(report.Id, report.DateWritten, report.ChildName,
            report.AttachedImages, null),
        _ => throw new UnauthorizedAccessException()
    };
}

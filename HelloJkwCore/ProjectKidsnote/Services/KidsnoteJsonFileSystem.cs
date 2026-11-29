using System.Text;
using Common;

namespace ProjectKidsnote.Services;

internal sealed class KidsnoteJsonFileSystem(IFileSystem files, ISerializer serializer, KidsnoteEncryption encryption)
    : IFileSystem
{
    private const string FormatPrefix = "kidsnote-encrypted:v1:";
    private static readonly byte[] FileContext = Encoding.UTF8.GetBytes(FormatPrefix);

    public async Task<T> ReadJsonAsync<T>(Func<Paths, string> path, CancellationToken ct = default)
    {
        var text = await files.ReadTextAsync(path, ct);
        // Legacy files are JSON objects. Encrypted files hold a versioned JSON string.
        if (text.AsSpan().TrimStart().StartsWith("\"", StringComparison.Ordinal))
        {
            var payload = serializer.Deserialize<string>(text);
            if (!payload.StartsWith(FormatPrefix, StringComparison.Ordinal))
                throw new InvalidDataException("지원하지 않는 키즈노트 파일 형식입니다.");

            text = Encoding.UTF8.GetString(encryption.Decrypt(payload[FormatPrefix.Length..], FileContext));
        }

        return serializer.Deserialize<T>(text);
    }

    public Task<bool> WriteJsonAsync<T>(Func<Paths, string> path, T value, CancellationToken ct = default)
    {
        var json = serializer.SerializeNoIndent(value);
        var payload = encryption.Encrypt(Encoding.UTF8.GetBytes(json), FileContext);
        return files.WriteTextAsync(path, serializer.SerializeNoIndent(FormatPrefix + payload), ct);
    }

    public FileSystemType FileSystemType => files.FileSystemType;
    public Task<string> ReadTextAsync(Func<Paths, string> path, CancellationToken ct = default) => files.ReadTextAsync(path, ct);
    public Task<bool> WriteTextAsync(Func<Paths, string> path, string text, CancellationToken ct = default) => files.WriteTextAsync(path, text, ct);
    public Task<bool> FileExistsAsync(Func<Paths, string> path, CancellationToken ct = default) => files.FileExistsAsync(path, ct);
    public Task<bool> DeleteFileAsync(Func<Paths, string> path, CancellationToken ct = default) => files.DeleteFileAsync(path, ct);
    public Task<List<string>> GetFilesAsync(Func<Paths, string> path, string? extension = null, CancellationToken ct = default) =>
        files.GetFilesAsync(path, extension, ct);
    public Task<bool> WriteBlobAsync(Func<Paths, string> path, Stream stream, CancellationToken ct = default) => files.WriteBlobAsync(path, stream, ct);
    public Task<byte[]> ReadBlobAsync(Func<Paths, string> path, CancellationToken ct = default) => files.ReadBlobAsync(path, ct);
    public Task<bool> CreateDirectoryAsync(Func<Paths, string> path, CancellationToken ct = default) => files.CreateDirectoryAsync(path, ct);
    public Task<bool> DirExistsAsync(Func<Paths, string> path, CancellationToken ct = default) => files.DirExistsAsync(path, ct);
}

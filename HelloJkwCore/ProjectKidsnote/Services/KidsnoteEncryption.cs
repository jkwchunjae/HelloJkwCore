using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Configuration;

namespace ProjectKidsnote.Services;

internal sealed class KidsnoteEncryption(IConfiguration configuration)
{
    private const int NonceSize = 12;
    private const int TagSize = 16;
    private const int HeaderSize = NonceSize + TagSize;

    public string Encrypt(ReadOnlySpan<byte> plaintext, ReadOnlySpan<byte> context)
    {
        using var cipher = CreateCipher();
        var data = new byte[HeaderSize + plaintext.Length];
        var nonce = data.AsSpan(0, NonceSize);
        RandomNumberGenerator.Fill(nonce);
        cipher.Encrypt(nonce, plaintext, data.AsSpan(HeaderSize), data.AsSpan(NonceSize, TagSize), context);
        return Convert.ToBase64String(data);
    }

    public byte[] Decrypt(string encrypted, ReadOnlySpan<byte> context)
    {
        using var cipher = CreateCipher();
        var data = Convert.FromBase64String(encrypted);
        if (data.Length < HeaderSize)
            throw new CryptographicException("키즈노트 암호화 데이터가 손상되었습니다.");

        var plaintext = new byte[data.Length - HeaderSize];
        cipher.Decrypt(data.AsSpan(0, NonceSize), data.AsSpan(HeaderSize), data.AsSpan(NonceSize, TagSize),
            plaintext, context);
        return plaintext;
    }

    private AesGcm CreateCipher()
    {
        var secret = configuration["Kidsnote:AuthEncrypt:Secret"];
        if (string.IsNullOrWhiteSpace(secret))
            throw new InvalidOperationException("서버에 키즈노트 암호화 키가 설정되어 있지 않습니다.");
        return new AesGcm(SHA256.HashData(Encoding.UTF8.GetBytes(secret)), TagSize);
    }
}

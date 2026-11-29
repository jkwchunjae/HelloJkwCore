using System.Text;
using System.Text.Json;
using Common;
using ProjectKidsnote.Models.Authentication;

namespace ProjectKidsnote.Services;

internal sealed class KidsnoteCredentials(KidsnoteEncryption encryption)
{
    public string Protect(UserId owner, KidsnoteLoginRequest login) =>
        encryption.Encrypt(JsonSerializer.SerializeToUtf8Bytes(login), Encoding.UTF8.GetBytes(owner.Id));

    public KidsnoteLoginRequest Open(UserId owner, string encrypted) =>
        JsonSerializer.Deserialize<KidsnoteLoginRequest>(encryption.Decrypt(encrypted, Encoding.UTF8.GetBytes(owner.Id)))!;
}

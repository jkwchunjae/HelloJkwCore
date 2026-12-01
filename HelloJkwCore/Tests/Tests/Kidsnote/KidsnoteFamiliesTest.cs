using Microsoft.Extensions.Configuration;
using ProjectKidsnote.Models.Authentication;
using ProjectKidsnote.Models.Parents;
using ProjectKidsnote.Services;

namespace Tests.Kidsnote;

public sealed class KidsnoteFamiliesTest
{
    private readonly AppUser owner = new() { Id = new UserId("parent"), Roles = [UserRole.Kidsnote] };
    private readonly AppUser partner = new() { Id = new UserId("partner") };
    private readonly UserId viewer = new("viewer");
    private readonly InMemoryFileSystem files;
    private readonly KidsnoteFamilies families;

    public KidsnoteFamiliesTest()
    {
        var paths = new Paths(new PathMap { InMemory = new() { ["ParentPath"] = "/parents" } }, FileSystemType.InMemory);
        var serializer = new Json([new StringIdTextJsonConverter<UserId>(id => new UserId(id))]);
        files = new(paths, serializer);
        families = new(new KidsnoteJsonFileSystem(files, serializer, CreateEncryption()));
    }

    private static KidsnoteEncryption CreateEncryption() => new(new ConfigurationBuilder()
        .AddInMemoryCollection(new Dictionary<string, string> { ["Kidsnote:AuthEncrypt:Secret"] = "test-only" })
        .Build());

    private KidsParent Family(AppUser user, string name) => new()
    {
        User = user.Id, Auth = new KidsnoteAuth { EncryptedAuthInfo = "encrypted" },
        Partners = [partner.Id], Kids = [new Kid { ChildId = 1, NicknameForUrl = name, AllowedList = [viewer] }]
    };

    [Fact]
    public async Task SavesByOwnerAndRechecksPartnerAndReaderRights()
    {
        var draft = Family(owner, "hong");
        draft.Kids.Add(new Kid { ChildId = 2, NicknameForUrl = "soo" });
        await families.SaveAsync(owner, draft);
        (await files.GetFilesAsync(p => p["ParentPath"])).Should().Equal("kidsnote.parent.json");

        var loaded = (await families.ReadAsync()).Single();
        loaded.CanRead(owner.Id, loaded.Kids[1]).Should().BeTrue();
        loaded.CanRead(partner.Id, loaded.Kids[1]).Should().BeTrue();
        loaded.CanRead(viewer, loaded.Kids[0]).Should().BeTrue();
        loaded.CanRead(viewer, loaded.Kids[1]).Should().BeFalse();
        loaded.AllowedList.Add(viewer);
        loaded.CanRead(viewer, loaded.Kids[1]).Should().BeTrue();
        loaded.CanManage(viewer).Should().BeFalse();

        loaded.Partners.Clear();
        loaded.Kids.RemoveAt(1);
        await families.SaveAsync(partner, loaded);
        var updated = (await families.ReadAsync()).Single();
        updated.Kids.Should().ContainSingle();
        updated.CanRead(partner.Id, updated.Kids[0]).Should().BeFalse();
        await Assert.ThrowsAsync<InvalidOperationException>(() => families.SaveAsync(partner, loaded));
    }

    [Fact]
    public async Task PreservesLegacyReadersAndPersistsPhotoAccessAtBothScopes()
    {
        var childViewer = new UserId("child-photos");
        var familyViewer = new UserId("family-photos");
        await files.WriteTextAsync(p => $"{p["ParentPath"]}/kidsnote.parent.json", """
            {
              "User": "parent", "Partners": ["partner"], "AllowedList": ["viewer"],
              "Auth": { "EncryptedAuthInfo": "encrypted" },
              "Kids": [
                { "ChildId": 1, "NicknameForUrl": "hong", "AllowedList": ["child-photos"] },
                { "ChildId": 2, "NicknameForUrl": "soo" }
              ]
            }
            """);

        var legacy = (await families.ReadAsync()).Single();
        legacy.GetReadAccess(viewer, legacy.Kids[1]).Should().Be(KidsnoteReadAccess.ReportsAndPhotos);
        legacy.GetReadAccess(childViewer, legacy.Kids[0]).Should().Be(KidsnoteReadAccess.ReportsAndPhotos);
        legacy.CanRead(familyViewer, legacy.Kids[0]).Should().BeFalse();

        await families.UpdateAsync(owner, legacy, family =>
        {
            family.Kids[0].AllowedList.Remove(childViewer);
            family.Kids[0].PhotoOnlyList.Add(childViewer);
            family.PhotoOnlyList.AddRange([familyViewer, viewer]);
        });

        var saved = (await families.ReadAsync()).Single();
        var first = saved.Kids[0];
        var second = saved.Kids[1];
        saved.CanRead(childViewer, first).Should().BeTrue();
        saved.CanManage(childViewer).Should().BeFalse();
        saved.GetReadAccess(childViewer, first).Should().Be(KidsnoteReadAccess.PhotosOnly);
        saved.GetReadAccess(childViewer, second).Should().Be(KidsnoteReadAccess.None);
        saved.GetReadAccess(familyViewer, second).Should().Be(KidsnoteReadAccess.PhotosOnly);
        saved.GetReadAccess(viewer, first).Should().Be(KidsnoteReadAccess.ReportsAndPhotos);
        saved.GetReadAccess(partner.Id, first).Should().Be(KidsnoteReadAccess.ReportsAndPhotos);
    }

    [Fact]
    public async Task StoredConnectionUsesCurrentCredentialsAndRejectsRevokedManager()
    {
        var family = Family(owner, "hong");
        await families.SaveAsync(owner, family);
        (await families.GetManagedCredentialsAsync(partner.Id, owner.Id)).Should().Be("encrypted");

        family.Auth.EncryptedAuthInfo = "replacement";
        await families.SaveAsync(owner, family);
        (await families.GetManagedCredentialsAsync(partner.Id, owner.Id)).Should().Be("replacement");

        family.Partners.Clear();
        family.AllowedList.Add(partner.Id);
        await families.SaveAsync(owner, family);
        await Assert.ThrowsAsync<InvalidOperationException>(() => families.GetManagedCredentialsAsync(partner.Id, owner.Id));
        (await families.GetManagedCredentialsAsync(owner.Id, owner.Id)).Should().Be("replacement");
    }

    [Fact]
    public async Task RejectsConflictingNicknamesAndStaleEdits()
    {
        var first = Family(owner, "hong");
        await families.SaveAsync(owner, first);
        var other = new AppUser { Id = new UserId("other"), Roles = [UserRole.Kidsnote] };
        await Assert.ThrowsAsync<InvalidOperationException>(() => families.SaveAsync(other, Family(other, "hong")));
        var stale = (await families.ReadAsync()).Single();
        first.Kids.Add(new Kid { ChildId = 2, NicknameForUrl = "hong" });
        await Assert.ThrowsAsync<InvalidOperationException>(() => families.SaveAsync(owner, first));
        first.Kids[1].NicknameForUrl = "soo";
        await families.SaveAsync(owner, first);
        await Assert.ThrowsAsync<InvalidOperationException>(() => families.SaveAsync(partner, stale));
        (await families.ReadAsync()).Single().Kids.Should().HaveCount(2);
    }

    [Fact]
    public async Task SavesConnectionBeforeChildrenAndKeepsPreviousStateOnInvalidEdit()
    {
        var connection = await families.UpdateAsync(owner, new KidsParent { User = owner.Id },
            p => p.Auth = new KidsnoteAuth { EncryptedAuthInfo = "encrypted" });
        var saved = (await families.ReadAsync()).Single();
        saved.Kids.Should().BeEmpty();
        saved.Auth.EncryptedAuthInfo.Should().Be("encrypted");

        var registered = await families.UpdateAsync(owner, connection,
            p => p.Kids.Add(new Kid { ChildId = 1, NicknameForUrl = "hong" }));
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            families.UpdateAsync(owner, registered, p => p.Kids[0].NicknameForUrl = "invalid-name"));
        registered.Kids.Single().NicknameForUrl.Should().Be("hong");
        (await families.ReadAsync()).Single().Kids.Single().NicknameForUrl.Should().Be("hong");
    }

    [Fact]
    public async Task ReadsMixedFamilyFilesAndEncryptsOnlyOnWrite()
    {
        static string ParentPath(Paths paths) => $"{paths["ParentPath"]}/kidsnote.parent.json";
        await files.WriteJsonAsync(ParentPath, Family(owner, "hong"));
        var plaintext = await files.ReadTextAsync(ParentPath);

        var other = new AppUser { Id = new UserId("other"), Roles = [UserRole.Kidsnote] };
        await families.SaveAsync(other, Family(other, "soo"));
        var loaded = await families.ReadAsync();
        loaded.Select(family => family.Kids.Single().NicknameForUrl).Should().BeEquivalentTo("hong", "soo");
        (await files.ReadTextAsync(ParentPath)).Should().Be(plaintext);

        var current = loaded.Single(family => family.User == owner.Id);
        await families.UpdateAsync(owner, current, family => family.Kids[0].NicknameForUrl = "kim");
        var encrypted = await files.ReadTextAsync(ParentPath);
        encrypted.Should().StartWith("\"kidsnote-encrypted:v1:");
        (await families.ReadAsync()).Single(family => family.User == owner.Id).Kids[0].NicknameForUrl.Should().Be("kim");
    }

    [Fact]
    public void CredentialsRoundTripOnlyForTheirOwner()
    {
        var credentials = new KidsnoteCredentials(CreateEncryption());
        var login = new KidsnoteLoginRequest("kidsnote-id", "test-password");
        var encrypted = credentials.Protect(owner.Id, login);
        encrypted.Should().NotContain(login.Password);
        credentials.Open(owner.Id, encrypted).Should().Be(login);
        Assert.ThrowsAny<System.Security.Cryptography.CryptographicException>(() => credentials.Open(partner.Id, encrypted));
    }

    [Fact]
    public void OpensCredentialsSavedBeforeFileEncryption()
    {
        const string encrypted = "AAECAwQFBgcICQoL+rD7pkkj49Ks1q0kUsj1kFak1Dt2IsDaiIjHvBXYHDDhSUT2dSAjUNIpgSCQKd0+8cNwCmHtLjMehS4lk60HDE/EmQ==";
        var credentials = new KidsnoteCredentials(CreateEncryption());
        credentials.Open(owner.Id, encrypted).Should().Be(new KidsnoteLoginRequest("kidsnote-id", "test-password"));
    }
}

using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Configuration;

namespace SecurePay.Infrastructure.Services;

public class EncryptionService
{
    private const int NonceSize = 12;
    private const int TagSize = 16;
    private readonly byte[] _key;

    public EncryptionService(IConfiguration config)
    {
        try
        {
            _key = Convert.FromBase64String(config["Cnic:Key"] ?? string.Empty);
        }
        catch (FormatException ex)
        {
            throw new InvalidOperationException("Configure Cnic:Key as a Base64-encoded 32-byte key.", ex);
        }

        if (_key.Length != 32)
            throw new InvalidOperationException("Configure Cnic:Key as a Base64-encoded 32-byte key.");
    }

    public string Encrypt(string plainText)
    {
        var nonce = RandomNumberGenerator.GetBytes(NonceSize);
        var plainBytes = Encoding.UTF8.GetBytes(plainText);
        var cipherBytes = new byte[plainBytes.Length];
        var tag = new byte[TagSize];
        using var aes = new AesGcm(_key, TagSize);
        aes.Encrypt(nonce, plainBytes, cipherBytes, tag);

        var payload = new byte[NonceSize + TagSize + cipherBytes.Length];
        Buffer.BlockCopy(nonce, 0, payload, 0, NonceSize);
        Buffer.BlockCopy(tag, 0, payload, NonceSize, TagSize);
        Buffer.BlockCopy(cipherBytes, 0, payload, NonceSize + TagSize, cipherBytes.Length);
        return $"v1:{Convert.ToBase64String(payload)}";
    }

    public string Decrypt(string cipherText)
    {
        if (!cipherText.StartsWith("v1:", StringComparison.Ordinal))
            throw new CryptographicException("Unsupported CNIC ciphertext version.");

        var payload = Convert.FromBase64String(cipherText[3..]);
        if (payload.Length < NonceSize + TagSize)
            throw new CryptographicException("Invalid CNIC ciphertext.");

        var nonce = payload.AsSpan(0, NonceSize);
        var tag = payload.AsSpan(NonceSize, TagSize);
        var cipherBytes = payload.AsSpan(NonceSize + TagSize);
        var plainBytes = new byte[cipherBytes.Length];
        using var aes = new AesGcm(_key, TagSize);
        aes.Decrypt(nonce, cipherBytes, tag, plainBytes);
        return Encoding.UTF8.GetString(plainBytes);
    }
}

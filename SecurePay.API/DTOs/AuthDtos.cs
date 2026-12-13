namespace SecurePay.API.DTOs;

public record RegisterDto(string FullName, string Email, string Password, string Cnic);
public record LoginDto(string Email, string Password);
public record AuthResponse(string Token, string Email, string FullName, string Role);
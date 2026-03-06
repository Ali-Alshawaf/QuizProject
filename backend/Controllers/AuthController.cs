using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using QuizPlatform.API.Data;
using QuizPlatform.API.DTOs;
using QuizPlatform.API.Models;
using QuizPlatform.API.Services;

namespace QuizPlatform.API.Controllers;

[ApiController]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly IJwtService  _jwt;
    private readonly ILogger<AuthController> _logger;

    public AuthController(AppDbContext db, IJwtService jwt, ILogger<AuthController> logger)
        => (_db, _jwt, _logger) = (db, jwt, logger);

    [HttpPost("register")]
    public async Task<IActionResult> Register([FromBody] RegisterRequest req)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(req.Email)       ||
                string.IsNullOrWhiteSpace(req.Password)    ||
                string.IsNullOrWhiteSpace(req.DisplayName))
                return BadRequest(new { message = "All fields are required." });

            if (req.Password.Length < 6)
                return BadRequest(new { message = "Password must be at least 6 characters." });

            var email = req.Email.ToLower().Trim();
            if (await _db.Users.AnyAsync(u => u.Email == email))
                return Conflict(new { message = "Email already in use." });

            var user = new User
            {
                Email        = email,
                DisplayName  = req.DisplayName.Trim(),
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(req.Password)
            };
            _db.Users.Add(user);
            await _db.SaveChangesAsync();

            _logger.LogInformation("Registered: {E}", email);
            return Ok(new AuthResponse(user.Id, _jwt.GenerateToken(user), user.Email, user.DisplayName, user.Role));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Register failed");
            return StatusCode(500, new { message = "Registration failed.", detail = ex.Message });
        }
    }

    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest req)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(req.Email) || string.IsNullOrWhiteSpace(req.Password))
                return BadRequest(new { message = "Email and password are required." });

            var user = await _db.Users.FirstOrDefaultAsync(
                u => u.Email == req.Email.ToLower().Trim());

            if (user is null || !BCrypt.Net.BCrypt.Verify(req.Password, user.PasswordHash))
                return Unauthorized(new { message = "Invalid email or password." });

            if (!user.IsActive)
                return StatusCode(403, new { message = "Account is disabled." });

            user.LastLoginAt = DateTime.UtcNow;
            await _db.SaveChangesAsync();

            return Ok(new AuthResponse(user.Id, _jwt.GenerateToken(user), user.Email, user.DisplayName, user.Role));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Login failed");
            return StatusCode(500, new { message = "Login failed.", detail = ex.Message });
        }
    }
}

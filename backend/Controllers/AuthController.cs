using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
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

    [Authorize]
    [HttpPut("profile")]
    public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileRequest req)
    {
        try
        {
            var userId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
            var user   = await _db.Users.FindAsync(userId);
            if (user is null) return NotFound(new { message = "User not found." });

            if (!string.IsNullOrWhiteSpace(req.DisplayName))
                user.DisplayName = req.DisplayName.Trim();

            if (!string.IsNullOrWhiteSpace(req.Email))
            {
                var email = req.Email.ToLower().Trim();
                if (email != user.Email && await _db.Users.AnyAsync(u => u.Email == email))
                    return Conflict(new { message = "Email already in use." });
                user.Email = email;
            }

            await _db.SaveChangesAsync();
            return Ok(new AuthResponse(user.Id, _jwt.GenerateToken(user), user.Email, user.DisplayName, user.Role));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "UpdateProfile failed");
            return StatusCode(500, new { message = "Failed to update profile.", detail = ex.Message });
        }
    }

    [Authorize]
    [HttpPut("change-password")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequest req)
    {
        try
        {
            // ── Field-level validation ──────────────────────────
            var errors = new Dictionary<string, string[]>();

            if (string.IsNullOrWhiteSpace(req.CurrentPassword))
                errors["currentPassword"] = ["Current password is required."];

            if (string.IsNullOrWhiteSpace(req.NewPassword))
                errors["newPassword"] = ["New password is required."];
            else if (req.NewPassword.Length < 8)
                errors["newPassword"] = ["New password must be at least 8 characters."];
            else if (!System.Text.RegularExpressions.Regex.IsMatch(
                         req.NewPassword,
                         @"[0-9!@#$%^&*()\-_=+\[\]{};:'"",.<>/?\\|`~]"))
                errors["newPassword"] = ["New password must include a number or special character."];

            if (errors.Count > 0)
                return UnprocessableEntity(new { message = "Validation failed.", errors });

            // ── Password verification ───────────────────────────
            var userId = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
            var user   = await _db.Users.FindAsync(userId);
            if (user is null) return NotFound(new { message = "User not found." });

            if (!BCrypt.Net.BCrypt.Verify(req.CurrentPassword, user.PasswordHash))
                return UnprocessableEntity(new {
                    message = "Validation failed.",
                    errors  = new Dictionary<string, string[]> {
                        { "currentPassword", ["Current password is incorrect."] }
                    }
                });

            user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(req.NewPassword);
            await _db.SaveChangesAsync();
            return Ok(new { message = "Password changed successfully." });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "ChangePassword failed");
            return StatusCode(500, new { message = "Failed to change password.", detail = ex.Message });
        }
    }
}

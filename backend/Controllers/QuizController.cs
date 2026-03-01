using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using QuizPlatform.API.Data;
using QuizPlatform.API.DTOs;
using QuizPlatform.API.Models;
using QuizPlatform.API.Services;

namespace QuizPlatform.API.Controllers;

[ApiController]
[Route("api/quizzes")]
[Authorize]
public class QuizController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly IQuizGenerationService _gen;
    private readonly ILogger<QuizController> _logger;

    public QuizController(AppDbContext db, IQuizGenerationService gen, ILogger<QuizController> logger)
        => (_db, _gen, _logger) = (db, gen, logger);

    private int UserId => int.Parse(
        User.FindFirst(ClaimTypes.NameIdentifier)?.Value
        ?? User.FindFirst("sub")?.Value
        ?? throw new UnauthorizedAccessException("User ID not found in token."));

    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var list = await _db.Quizzes
            .Where(q => q.OwnerId == UserId || q.IsPublic)
            .Select(q => new QuizSummaryDto(
                q.Id, q.Title, q.Description,
                q.Questions.Count, q.TimeLimitSeconds, q.IsPublic, q.CreatedAt))
            .ToListAsync();
        return Ok(list);
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetById(int id)
    {
        var quiz = await _db.Quizzes
            .Include(q => q.Questions.OrderBy(q => q.OrderIndex))
            .FirstOrDefaultAsync(q => q.Id == id && (q.OwnerId == UserId || q.IsPublic));

        if (quiz is null) return NotFound(new { message = "Quiz not found." });

        return Ok(new QuizDetailDto(
            quiz.Id, quiz.Title, quiz.Description, quiz.TimeLimitSeconds, quiz.IsPublic,
            quiz.Questions.Select(q => new QuestionDto(
                q.Id, q.QuestionText,
                JsonSerializer.Deserialize<List<string>>(q.OptionsJson) ?? [],
                q.CorrectAnswer, q.Explanation, q.OrderIndex)).ToList()));
    }

    // ── POST /api/quizzes/generate  (file upload) ─────────────────────────────
    [HttpPost("generate")]
    [RequestSizeLimit(20_000_000)]
    public async Task<IActionResult> GenerateFromFile([FromForm] GenerateQuizRequest req)
    {
        if (req.File is null || req.File.Length == 0)
            return BadRequest(new { message = "No file uploaded." });

        var quiz = new Quiz
        {
            OwnerId = UserId, Title = req.Title.Trim(),
            Description = req.Description?.Trim(),
            TimeLimitSeconds = req.TimeLimitSeconds,
            IsPublic = req.IsPublic, SourceFileName = req.File.FileName
        };
        _db.Quizzes.Add(quiz);
        await _db.SaveChangesAsync();

        try
        {
            var questions = await _gen.GenerateFromFileAsync(req.File, quiz.Id);
            return Ok(new { id = quiz.Id, questionCount = questions.Count });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "File generation failed");
            _db.Quizzes.Remove(quiz); await _db.SaveChangesAsync();
            return StatusCode(500, new { message = ex.Message });
        }
    }

    // ── POST /api/quizzes/generate-text  (subject input) ─────────────────────
    [HttpPost("generate-text")]
    public async Task<IActionResult> GenerateFromText([FromBody] GenerateFromTextRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Subject))
            return BadRequest(new { message = "Subject is required." });

        var title = string.IsNullOrWhiteSpace(req.Title)
            ? $"Quiz: {req.Subject}" : req.Title.Trim();

        var quiz = new Quiz
        {
            OwnerId = UserId, Title = title,
            Description = req.Description?.Trim(),
            TimeLimitSeconds = req.TimeLimitSeconds,
            IsPublic = req.IsPublic
        };
        _db.Quizzes.Add(quiz);
        await _db.SaveChangesAsync();

        try
        {
            var questions = await _gen.GenerateFromTextAsync(
                req.Subject, req.QuestionCount, req.Difficulty, quiz.Id);
            return Ok(new { id = quiz.Id, questionCount = questions.Count });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Text generation failed");
            _db.Quizzes.Remove(quiz); await _db.SaveChangesAsync();
            return StatusCode(500, new { message = ex.Message });
        }
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var quiz = await _db.Quizzes.FirstOrDefaultAsync(q => q.Id == id && q.OwnerId == UserId);
        if (quiz is null) return NotFound();
        _db.Quizzes.Remove(quiz);
        await _db.SaveChangesAsync();
        return NoContent();
    }
}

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
    private readonly IWebHostEnvironment _env;

    public QuizController(AppDbContext db, IQuizGenerationService gen, ILogger<QuizController> logger, IWebHostEnvironment env)
        => (_db, _gen, _logger, _env) = (db, gen, logger, env);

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
            quiz.Id, quiz.Title, quiz.Description, quiz.TimeLimitSeconds, quiz.IsPublic, quiz.AllowPrevious,
            quiz.Questions.Select(q => new QuestionDto(
                q.Id, q.QuestionText,
                JsonSerializer.Deserialize<List<string>>(q.OptionsJson) ?? [],
                q.CorrectAnswer, q.Explanation, q.OrderIndex, q.ImageUrl)).ToList()));
    }

    [HttpPut("{id:int}/edit")]
    public async Task<IActionResult> Edit(int id, [FromBody] EditQuizRequest req)
    {
        try
        {
            var quiz = await _db.Quizzes.Include(q => q.Questions).FirstOrDefaultAsync(q => q.Id == id && q.OwnerId == UserId);
            if (quiz is null) return NotFound(new { message = "Quiz not found." });

            // Prevent changing questions for quizzes that already have attempts to avoid FK conflicts
            var hasAttempts = await _db.QuizAttempts.AnyAsync(a => a.QuizId == quiz.Id);
            if (hasAttempts)
            {
                return BadRequest(new { message = "Cannot edit questions for a quiz that already has attempts. Create a new quiz instead." });
            }

            quiz.Title = req.Title?.Trim() ?? quiz.Title;
            quiz.Description = string.IsNullOrWhiteSpace(req.Description) ? null : req.Description?.Trim();
            quiz.TimeLimitSeconds = req.TimeLimitSeconds;
            if (req.AllowPrevious.HasValue) quiz.AllowPrevious = req.AllowPrevious.Value;

            // Replace questions: delete existing and add new ones (safe here because no attempts exist)
            _db.Questions.RemoveRange(quiz.Questions);

            var questionsToAdd = req.Questions ?? new List<DTOs.EditQuestionDto>();
            var newQuestions = questionsToAdd.Select(q => new Question {
                QuizId = quiz.Id,
                QuestionText = q.QuestionText ?? "",
                OptionsJson = JsonSerializer.Serialize(q.Options ?? new List<string>()),
                CorrectAnswer = q.CorrectAnswer ?? "",
                Explanation = q.Explanation ?? "",
                OrderIndex = q.OrderIndex,
                ImageUrl = string.IsNullOrWhiteSpace(q.ImageUrl) ? null : q.ImageUrl
            }).ToList();

            await _db.Questions.AddRangeAsync(newQuestions);
            await _db.SaveChangesAsync();

            return NoContent();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Edit quiz failed for id {QuizId}", id);
            return StatusCode(500, new { message = ex.Message });
        }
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

    // ── POST /api/quizzes/extract-question  (extract single question from content) ─────────────────────
    [HttpPost("extract-question")]
    public async Task<IActionResult> ExtractQuestion([FromBody] ExtractQuestionRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Content))
            return BadRequest(new { message = "Content is required." });

        try
        {
            var question = await _gen.ExtractQuestionAsync(req.Content);
            return Ok(question);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Question extraction failed");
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


    // ── POST /api/quizzes/extract-questions ─────────────────────
    [HttpPost("extract-questions")]
    public async Task<IActionResult> ExtractQuestions([FromBody] ExtractQuestionRequest req)
    {
        try
        {
            var parsed = await _gen.ExtractMultipleQuestionsAsync(req.Content);
            return Ok(parsed);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Extract questions failed");
            return StatusCode(500, new { message = ex.Message });
        }
    }

    // ── POST /api/quizzes/extract-file ───────────────────────────
    [HttpPost("extract-file")]
    [RequestSizeLimit(20_000_000)]
    public async Task<IActionResult> ExtractFile([FromForm] ExtractFromFileRequest req)
    {
        if (req.File is null || req.File.Length == 0)
            return BadRequest(new { message = "No file uploaded." });

        try
        {
            var result = await _gen.ExtractFromFileAsync(req.File);
            return Ok(result);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "File extract failed");
            return StatusCode(500, new { message = ex.Message });
        }
    }

    // ── POST /api/quizzes/upload-image ───────────────────────────
    [HttpPost("upload-image")]
    [RequestSizeLimit(10_000_000)]
    public async Task<IActionResult> UploadImage(IFormFile file)
    {
        if (file is null || file.Length == 0)
            return BadRequest(new { message = "No file uploaded." });

        var allowed = new[] { ".png", ".jpg", ".jpeg", ".webp", ".gif" };
        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!allowed.Contains(ext))
            return BadRequest(new { message = "Unsupported image type." });

        var uploadsRoot = Path.Combine(_env.ContentRootPath, "uploads");
        if (!Directory.Exists(uploadsRoot))
            Directory.CreateDirectory(uploadsRoot);

        var fileName = $"{Guid.NewGuid():N}{ext}";
        var filePath = Path.Combine(uploadsRoot, fileName);

        await using (var stream = System.IO.File.Create(filePath))
        {
            await file.CopyToAsync(stream);
        }

        var baseUrl = $"{Request.Scheme}://{Request.Host}";
        var url = $"{baseUrl}/uploads/{fileName}";
        return Ok(new { url });
    }
}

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
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<QuizController> _logger;
    private readonly IWebHostEnvironment _env;

    public QuizController(
        AppDbContext db,
        IQuizGenerationService gen,
        IServiceScopeFactory scopeFactory,
        ILogger<QuizController> logger,
        IWebHostEnvironment env)
        => (_db, _gen, _scopeFactory, _logger, _env) = (db, gen, scopeFactory, logger, env);

    private int UserId => int.Parse(
        User.FindFirst(ClaimTypes.NameIdentifier)?.Value
        ?? User.FindFirst("sub")?.Value
        ?? throw new UnauthorizedAccessException("User ID not found in token."));

    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var list = await _db.Quizzes
            .Where(q => (q.OwnerId == UserId || q.IsPublic) && !q.IsDeleted)
            .Select(q => new QuizSummaryDto(
                q.Id, q.Title, q.Description,
                q.Questions.Count, q.TimeLimitSeconds, q.IsPublic, q.CreatedAt, q.OwnerId,
                q.ExamMode, q.Tags ?? "", q.Difficulty, q.Domain,
                q.AttemptCount, q.AverageRating, q.RatingCount))
            .ToListAsync();
        return Ok(list);
    }

    [HttpGet("{id:int}")]
    [AllowAnonymous]
    public async Task<IActionResult> GetById(int id, [FromQuery] bool taking = false)
    {
        int? userId = null;
        try { userId = UserId; } catch { } // anonymous if no auth

        var quiz = await _db.Quizzes
            .Include(q => q.Questions.OrderBy(q => q.OrderIndex))
            .FirstOrDefaultAsync(q => q.Id == id && !q.IsDeleted);

        if (quiz is null) return NotFound(new { message = "Quiz not found." });

        bool isOwner = userId.HasValue && quiz.OwnerId == userId.Value;
        if (!quiz.IsPublic && !isOwner)
            return StatusCode(403, new { message = "This quiz is private." });

        // If ShowPreview is off, hide question content on the details page.
        // When the user actively starts the quiz (taking=true, must be authenticated),
        // always return full questions so the runner works correctly.
        bool revealQuestions = isOwner || quiz.ShowPreview || (taking && userId.HasValue);

        List<QuestionDto> questions;
        if (!revealQuestions)
        {
            // Return question stubs — count preserved, content stripped to prevent cheating
            questions = quiz.Questions.Select(q => new QuestionDto(
                q.Id, "", [], "", "", q.OrderIndex, null)).ToList();
        }
        else
        {
            questions = quiz.Questions.Select(q => new QuestionDto(
                q.Id, q.QuestionText,
                JsonSerializer.Deserialize<List<string>>(q.OptionsJson) ?? [],
                q.CorrectAnswer, q.Explanation, q.OrderIndex, q.ImageUrl,
                q.Topic, q.SectionReference, q.CertificationName,
                q.SourceName, q.Difficulty, q.StepCategory,
                q.PassageText, q.PassageGroupId, q.TopicDomain)).ToList();
        }

        return Ok(new QuizDetailDto(
            quiz.Id, quiz.Title, quiz.Description, quiz.TimeLimitSeconds, quiz.IsPublic,
            quiz.AllowPrevious, quiz.MaxAttempts, quiz.OwnerId,
            quiz.ShowAnswers, quiz.AllowDownload, quiz.ShowPreview, questions, quiz.ExamMode,
            quiz.Tags ?? "", quiz.Difficulty, quiz.Domain));
    }

    [HttpPut("{id:int}/edit")]
    public async Task<IActionResult> Edit(int id, [FromBody] EditQuizRequest req)
    {
        try
        {
            var quiz = await _db.Quizzes.Include(q => q.Questions).FirstOrDefaultAsync(q => q.Id == id && !q.IsDeleted);
            if (quiz is null) return NotFound(new { message = "Quiz not found." });
            if (quiz.OwnerId != UserId) return StatusCode(403, new { message = "You do not have permission to edit this quiz." });

            // Always allow editing metadata (title, description, duration, allowPrevious)
            quiz.Title = req.Title?.Trim() ?? quiz.Title;
            quiz.Description = string.IsNullOrWhiteSpace(req.Description) ? null : req.Description?.Trim();
            quiz.TimeLimitSeconds = req.TimeLimitSeconds;
            if (req.AllowPrevious.HasValue) quiz.AllowPrevious = req.AllowPrevious.Value;
            quiz.MaxAttempts = req.MaxAttempts;
            if (req.IsPublic.HasValue)       quiz.IsPublic = req.IsPublic.Value;
            if (req.ShowAnswers.HasValue)    quiz.ShowAnswers = req.ShowAnswers.Value;
            if (req.AllowDownload.HasValue)  quiz.AllowDownload = req.AllowDownload.Value;
            if (req.ShowPreview.HasValue)    quiz.ShowPreview = req.ShowPreview.Value;
            // Community metadata
            if (req.Tags is not null)        quiz.Tags = req.Tags.Trim();
            if (req.Difficulty is not null)  quiz.Difficulty = string.IsNullOrWhiteSpace(req.Difficulty) ? null : req.Difficulty.Trim().ToLower();
            if (req.Domain is not null)      quiz.Domain = string.IsNullOrWhiteSpace(req.Domain) ? null : req.Domain.Trim();

            var hasAttempts = await _db.QuizAttempts.AnyAsync(a => a.QuizId == quiz.Id);

            // Handle questions — only when the caller explicitly sends the list
            if (req.Questions != null)
            {
                var questionsToProcess = req.Questions;
                var addedQuestions = new HashSet<Question>();

                foreach (var q in questionsToProcess)
                {
                    if (q.Id.HasValue && q.Id.Value > 0)
                    {
                        // Existing question - only update if no attempts
                        if (hasAttempts) continue;

                        var existing = quiz.Questions.FirstOrDefault(x => x.Id == q.Id.Value);
                        if (existing != null)
                        {
                            existing.QuestionText = q.QuestionText ?? "";
                            existing.OptionsJson = JsonSerializer.Serialize(q.Options ?? new List<string>());
                            existing.CorrectAnswer = q.CorrectAnswer ?? "";
                            existing.Explanation = q.Explanation ?? "";
                            existing.OrderIndex = q.OrderIndex;
                            existing.ImageUrl = string.IsNullOrWhiteSpace(q.ImageUrl) ? null : q.ImageUrl;
                        }
                    }
                    else
                    {
                        // New question - always allow adding
                        var newQ = new Question
                        {
                            QuizId = quiz.Id,
                            QuestionText = q.QuestionText ?? "",
                            OptionsJson = JsonSerializer.Serialize(q.Options ?? new List<string>()),
                            CorrectAnswer = q.CorrectAnswer ?? "",
                            Explanation = q.Explanation ?? "",
                            OrderIndex = q.OrderIndex,
                            ImageUrl = string.IsNullOrWhiteSpace(q.ImageUrl) ? null : q.ImageUrl
                        };
                        quiz.Questions.Add(newQ);
                        addedQuestions.Add(newQ);
                    }
                }

                // Remove questions that are no longer in the request (only if no attempts)
                if (!hasAttempts)
                {
                    var requestIds = questionsToProcess.Where(q => q.Id.HasValue && q.Id.Value > 0).Select(q => q.Id.Value).ToHashSet();
                    var toRemove = quiz.Questions.Where(q => !addedQuestions.Contains(q) && !requestIds.Contains(q.Id)).ToList();
                    _db.Questions.RemoveRange(toRemove);
                }
            }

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

        // Buffer the file bytes once — AI pipeline reads via IFormFile stream,
        // image extraction layer uses these bytes independently afterwards.
        byte[] fileBytes;
        await using (var ms = new MemoryStream())
        {
            await req.File.CopyToAsync(ms);
            fileBytes = ms.ToArray();
        }

        var quiz = new Quiz
        {
            OwnerId = UserId, Title = req.Title.Trim(),
            Description = req.Description?.Trim(),
            TimeLimitSeconds = req.TimeLimitSeconds,
            MaxAttempts = req.MaxAttempts,
            IsPublic = req.IsPublic, SourceFileName = req.File.FileName
        };
        _db.Quizzes.Add(quiz);
        await _db.SaveChangesAsync();

        try
        {
            // ── Step 1: AI pipeline (untouched) ──────────────────────────────
            var questions = await _gen.GenerateFromFileAsync(req.File, quiz.Id);

            // ── Step 2: Image extraction layer (separate, optional) ───────────
            // Runs in a background thread with its own DI scope so the HTTP
            // request scope (and its DbContext) can be safely disposed first.
            // Any failure is swallowed — it never affects the AI result.
            var baseUrl   = $"{Request.Scheme}://{Request.Host}";
            var captured  = questions;          // capture list before response
            var factory   = _scopeFactory;
            _ = Task.Run(async () =>
            {
                await using var scope = factory.CreateAsyncScope();
                var svc = scope.ServiceProvider
                              .GetRequiredService<PdfImageExtractionService>();
                await svc.ExtractAndAttachAsync(fileBytes, captured, baseUrl);
            });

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
            MaxAttempts = req.MaxAttempts,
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

    // ── POST /api/quizzes/create-empty  (manual quiz creation) ─────────────────────
    [HttpPost("create-empty")]
    public async Task<IActionResult> CreateEmpty([FromBody] CreateEmptyQuizRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Title))
            return BadRequest(new { message = "Title is required." });

        var quiz = new Quiz
        {
            OwnerId = UserId,
            Title = req.Title.Trim(),
            Description = string.IsNullOrWhiteSpace(req.Description) ? null : req.Description.Trim(),
            TimeLimitSeconds = null,
            MaxAttempts = req.MaxAttempts,
            IsPublic = false
        };

        _db.Quizzes.Add(quiz);
        await _db.SaveChangesAsync();

        return Ok(new { id = quiz.Id });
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

    // ── PATCH /api/quizzes/{id}/publish  (toggle visibility only) ─────────────
    [HttpPatch("{id:int}/publish")]
    public async Task<IActionResult> Publish(int id, [FromBody] PublishQuizRequest req)
    {
        var quiz = await _db.Quizzes
            .Include(q => q.Questions)
            .FirstOrDefaultAsync(q => q.Id == id && !q.IsDeleted);
        if (quiz is null) return NotFound(new { message = "Quiz not found." });
        if (quiz.OwnerId != UserId) return StatusCode(403, new { message = "You do not have permission to publish this quiz." });

        // Validate before publishing
        if (req.IsPublic)
        {
            if (string.IsNullOrWhiteSpace(quiz.Title))
                return BadRequest(new { message = "Please add a title before publishing this quiz." });
            if (!quiz.Questions.Any())
                return BadRequest(new { message = "Please add at least one question before publishing this quiz." });
            if (string.IsNullOrWhiteSpace(quiz.Tags))
                return BadRequest(new { message = "Please add at least one tag before publishing this quiz. Tags help others discover your quiz." });
        }

        quiz.IsPublic = req.IsPublic;
        await _db.SaveChangesAsync();

        return Ok(new { id = quiz.Id, isPublic = quiz.IsPublic });
    }

    // ── GET /api/quizzes/public  (community feed — no auth needed) ─────────────
    [HttpGet("public")]
    [AllowAnonymous]
    public async Task<IActionResult> GetPublic()
    {
        var list = await _db.Quizzes
            .Where(q => q.IsPublic && !q.IsDeleted)
            .OrderByDescending(q => q.CreatedAt)
            .Select(q => new QuizSummaryDto(
                q.Id, q.Title, q.Description,
                q.Questions.Count, q.TimeLimitSeconds, q.IsPublic, q.CreatedAt, q.OwnerId,
                q.ExamMode, q.Tags ?? "", q.Difficulty, q.Domain,
                q.AttemptCount, q.AverageRating, q.RatingCount))
            .ToListAsync();
        return Ok(list);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var quiz = await _db.Quizzes.FirstOrDefaultAsync(q => q.Id == id && !q.IsDeleted);
        if (quiz is null) return NotFound(new { message = "Quiz not found." });
        if (quiz.OwnerId != UserId) return StatusCode(403, new { message = "You do not have permission to delete this quiz." });
        quiz.IsDeleted = true;
        quiz.DeletedAt = DateTime.UtcNow;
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

        if (file.Length > 10_000_000)
            return BadRequest(new { message = "File too large. Maximum size is 10 MB." });

        var allowedExtensions = new[] { ".png", ".jpg", ".jpeg", ".webp", ".gif" };
        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!allowedExtensions.Contains(ext))
            return BadRequest(new { message = "Unsupported file type. Allowed: PNG, JPG, WEBP, GIF." });

        // ── Magic-bytes validation: verify actual content matches the declared image type ──
        byte[] header = new byte[12];
        int bytesRead;
        await using (var peekStream = file.OpenReadStream())
        {
            bytesRead = await peekStream.ReadAsync(header, 0, header.Length);
        }

        bool isValidImage = bytesRead >= 4 && (
            // JPEG: FF D8 FF
            (header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF) ||
            // PNG: 89 50 4E 47 0D 0A 1A 0A
            (header[0] == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47) ||
            // GIF: GIF8
            (header[0] == 0x47 && header[1] == 0x49 && header[2] == 0x46 && header[3] == 0x38) ||
            // WebP: RIFF....WEBP (bytes 0-3 = RIFF, bytes 8-11 = WEBP)
            (bytesRead >= 12 && header[0] == 0x52 && header[1] == 0x49 && header[2] == 0x46 && header[3] == 0x46
                             && header[8] == 0x57 && header[9] == 0x45 && header[10] == 0x42 && header[11] == 0x50)
        );

        if (!isValidImage)
            return BadRequest(new { message = "File does not appear to be a valid image." });

        var uploadsRoot = Path.Combine(_env.ContentRootPath, "uploads");
        if (!Directory.Exists(uploadsRoot))
            Directory.CreateDirectory(uploadsRoot);

        var fileName = $"{Guid.NewGuid():N}{ext}";
        var filePath = Path.Combine(uploadsRoot, fileName);

        await using (var stream = System.IO.File.Create(filePath))
        {
            await file.CopyToAsync(stream);
        }

        if (!System.IO.File.Exists(filePath))
            return StatusCode(500, new { message = "File was not saved correctly. Please try again." });

        // Return /api/uploads/... so the image request travels through the /api
        // Vite-proxy route in development (proven reliable through the Replit mTLS
        // proxy chain) and is served by the /api/uploads static-file middleware in
        // production.  The legacy /uploads path is still served for backward compat.
        var url = $"/api/uploads/{fileName}";
        return Ok(new { url, imageUrl = url });
    }
}

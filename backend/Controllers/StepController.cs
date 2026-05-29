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
[Route("api/step")]
[Authorize]
public class StepController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly IQuizGenerationService _gen;
    private readonly ILogger<StepController> _logger;

    private static readonly List<StepSectionConfigDto> SectionConfigs = new()
    {
        new("reading",    "Reading",    Enabled: true,  ComingSoon: false, DefaultCount: 10),
        new("grammar",    "Grammar",    Enabled: true,  ComingSoon: false, DefaultCount: 10),
        new("vocabulary", "Vocabulary", Enabled: true,  ComingSoon: false, DefaultCount: 10),
        new("listening",  "Listening",  Enabled: false, ComingSoon: true,  DefaultCount: 10),
    };

    public StepController(AppDbContext db, IQuizGenerationService gen, ILogger<StepController> logger)
        => (_db, _gen, _logger) = (db, gen, logger);

    private int UserId => int.Parse(
        User.FindFirst(ClaimTypes.NameIdentifier)?.Value
        ?? User.FindFirst("sub")?.Value
        ?? throw new UnauthorizedAccessException());

    // ── GET /api/step/config ──────────────────────────────────────────────────
    [HttpGet("config")]
    public IActionResult GetConfig()
    {
        return Ok(new
        {
            sections = SectionConfigs.Select(s => new
            {
                category    = s.Category,
                label       = s.Label,
                enabled     = s.Enabled,
                comingSoon  = s.ComingSoon,
                defaultCount = s.DefaultCount,
            }).ToList(),
            defaultQuestionCount    = 10,
            minQuestions            = 5,
            maxQuestions            = 30,
            defaultTimeLimitMinutes = 60,
        });
    }

    // ── POST /api/step/start ──────────────────────────────────────────────────
    [HttpPost("start")]
    public async Task<IActionResult> StartExam([FromBody] StartStepExamRequest req)
    {
        var userId = UserId;

        // ── Validate sections ──────────────────────────────────────────────
        var validCategories = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            { "reading", "grammar", "vocabulary" };

        if (req.Sections == null || req.Sections.Count == 0)
            return BadRequest(new { message = "Please select at least one STEP section." });

        var requestedSections = req.Sections
            .Where(s => validCategories.Contains(s.Category))
            .ToList();

        if (requestedSections.Count == 0)
            return BadRequest(new { message = "Please select at least one valid STEP section (Reading, Grammar, or Vocabulary)." });

        foreach (var sec in requestedSections)
        {
            sec.QuestionCount = Math.Clamp(sec.QuestionCount, 5, 30);
        }

        // ── Build quiz record ─────────────────────────────────────────────
        var sectionLabels = string.Join(", ", requestedSections
            .Select(s => char.ToUpper(s.Category[0]) + s.Category[1..]));

        var totalExpected = requestedSections.Sum(s => s.QuestionCount);
        var quiz = new Quiz
        {
            OwnerId       = userId,
            Title         = $"STEP Simulation — {sectionLabels}",
            Description   = $"STEP exam simulation covering: {sectionLabels}. Total questions: {totalExpected}.",
            IsPublic      = false,
            ShowAnswers   = true,
            AllowPrevious = true,
            TimeLimitSeconds = req.Timed ? (req.TimeLimitSeconds ?? 3600) : null,
            ExamMode      = "step",
        };
        _db.Quizzes.Add(quiz);
        await _db.SaveChangesAsync();

        // ── Generate questions per section ────────────────────────────────
        int orderOffset = 0;
        var generationErrors = new List<string>();

        foreach (var sec in requestedSections)
        {
            var category      = sec.Category.ToLower();
            var categoryLabel = char.ToUpper(category[0]) + category[1..];

            _logger.LogInformation("STEP: generating {N} {C} questions for quiz {Q}",
                sec.QuestionCount, category, quiz.Id);

            try
            {
                if (category == "reading")
                {
                    // Reading uses multi-domain passage generation (returns unsaved questions)
                    var readingQuestions = await _gen.GenerateStepReadingPassagesAsync(
                        sec.QuestionCount, req.Difficulty, quiz.Id);

                    foreach (var q in readingQuestions)
                    {
                        q.StepCategory = category;
                        q.OrderIndex   = orderOffset++;
                    }
                    await _db.Questions.AddRangeAsync(readingQuestions);
                    await _db.SaveChangesAsync();
                }
                else
                {
                    // Grammar / Vocabulary — generic text generation (saves internally)
                    var subject     = BuildSubjectPrompt(category);
                    var aiQuestions = await _gen.GenerateFromTextAsync(
                        subject, sec.QuestionCount, req.Difficulty, quiz.Id);

                    foreach (var q in aiQuestions)
                    {
                        q.StepCategory = category;
                        q.OrderIndex   = orderOffset++;
                        _db.Entry(q).Property(x => x.StepCategory).IsModified = true;
                        _db.Entry(q).Property(x => x.OrderIndex).IsModified   = true;
                    }
                    await _db.SaveChangesAsync();
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning("STEP: failed to generate {C} questions: {E}", category, ex.Message);
                generationErrors.Add($"{categoryLabel}: {ex.Message}");
            }
        }

        var finalCount = await _db.Questions.CountAsync(q => q.QuizId == quiz.Id);

        if (finalCount == 0)
        {
            _db.Quizzes.Remove(quiz);
            await _db.SaveChangesAsync();
            return StatusCode(500, new
            {
                message = "Unable to generate STEP quiz at the moment. Please try again.",
                errors  = generationErrors,
            });
        }

        return Ok(new
        {
            id            = quiz.Id,
            questionCount = finalCount,
            message       = "STEP quiz created successfully.",
        });
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private static string BuildSubjectPrompt(string category) => category.ToLower() switch
    {
        "reading" =>
            "STEP exam English reading comprehension — passages with multiple-choice questions testing " +
            "understanding of main idea, details, vocabulary in context, and author's purpose",

        "grammar" =>
            "STEP exam English grammar and sentence structure — multiple-choice questions testing " +
            "correct verb forms, tense usage, subject-verb agreement, articles, prepositions, and conjunctions",

        "vocabulary" =>
            "STEP exam English vocabulary — multiple-choice questions testing word meanings, synonyms, " +
            "antonyms, collocations, and appropriate word choice in academic and everyday contexts",

        _ => $"STEP exam English {category} section questions",
    };
}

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
[Route("api/attempts")]
[AllowAnonymous]
public class AttemptsController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly IQuizGenerationService _gen;

    public AttemptsController(AppDbContext db, IQuizGenerationService gen)
    {
        _db  = db;
        _gen = gen;
    }

    private int? GetUserId()
    {
        if (!User.Identity?.IsAuthenticated ?? true) return null;
        return int.Parse(
            User.FindFirst(ClaimTypes.NameIdentifier)?.Value
            ?? User.FindFirst("sub")?.Value
            ?? throw new UnauthorizedAccessException("User ID not found in token."));
    }

    [HttpPost]
    public async Task<IActionResult> Submit([FromBody] SubmitAttemptRequest req)
    {
        var userId = GetUserId();
        if (userId == null) return BadRequest(new { message = "Please login to submit quiz attempts." });

        var quiz = await _db.Quizzes
            .Include(q => q.Questions)
            .FirstOrDefaultAsync(q => q.Id == req.QuizId && (q.OwnerId == userId || q.IsPublic));

        if (quiz is null) return NotFound(new { message = "Quiz not found." });

        var answerMap = req.Answers.ToDictionary(a => a.QuestionId, a => a.SelectedAnswer);

        var attemptAnswers = quiz.Questions.Select(q => {
            var selected  = answerMap.GetValueOrDefault(q.Id);
            var isCorrect = selected != null && IsAnswerCorrect(selected, q.CorrectAnswer);
            return new AttemptAnswer { QuestionId = q.Id, SelectedAnswer = selected, IsCorrect = isCorrect };
        }).ToList();

        int correct = attemptAnswers.Count(a => a.IsCorrect == true);
        decimal score = quiz.Questions.Count > 0
            ? Math.Round((decimal)correct / quiz.Questions.Count * 100, 2) : 0;

        var attempt = new QuizAttempt
        {
            UserId           = userId.Value,
            QuizId           = req.QuizId,
            CompletedAt      = DateTime.UtcNow,
            Score            = score,
            TimeTakenSeconds = req.TimeTakenSeconds,
            Answers          = attemptAnswers
        };
        _db.QuizAttempts.Add(attempt);
        await _db.SaveChangesAsync();

        var review = quiz.Questions.Select(q => {
            var ans = attemptAnswers.First(a => a.QuestionId == q.Id);
            return new AnswerReviewDto(
                q.Id, q.QuestionText,
                JsonSerializer.Deserialize<List<string>>(q.OptionsJson) ?? [],
                ans.SelectedAnswer, q.CorrectAnswer, ans.IsCorrect ?? false,
                q.Explanation, q.ImageUrl,
                q.Topic, q.SectionReference, q.CertificationName, q.SourceName,
                q.StepCategory);
        }).ToList();

        return Ok(new AttemptResultDto(attempt.Id, score, correct, quiz.Questions.Count, review));
    }

    [HttpGet("my")]
    public async Task<IActionResult> GetMine()
    {
        var userId = GetUserId();
        if (userId == null) return BadRequest(new { message = "Please login." });

        var attempts = await _db.QuizAttempts
            .Include(a => a.Quiz)
            .Where(a => a.UserId == userId.Value)
            .OrderByDescending(a => a.CompletedAt)
            .Select(a => new {
                a.Id, a.QuizId, QuizTitle = a.Quiz.Title,
                a.Score, a.TimeTakenSeconds, a.CompletedAt
            }).ToListAsync();
        return Ok(attempts);
    }

    [HttpGet("can-start/{quizId:int}")]
    public async Task<IActionResult> CanStartQuiz(int quizId)
    {
        var userId = GetUserId();
        if (userId == null) return Ok(new { canStart = false, reason = "Not logged in" });

        var quiz = await _db.Quizzes.FirstOrDefaultAsync(q => q.Id == quizId && (q.OwnerId == userId || q.IsPublic));
        if (quiz == null) return NotFound(new { message = "Quiz not found." });

        if (quiz.MaxAttempts == null) return Ok(new { canStart = true }); // unlimited

        var attemptCount = await _db.QuizAttempts.CountAsync(a => a.QuizId == quizId && a.UserId == userId.Value);
        var canStart = attemptCount < quiz.MaxAttempts.Value;

        return Ok(new { canStart, currentAttempts = attemptCount, maxAttempts = quiz.MaxAttempts.Value });
    }

    [HttpGet("{id:int}/wrong-answers")]
    public async Task<IActionResult> GetWrongAnswers(int id)
    {
        var userId = GetUserId();
        if (userId == null) return BadRequest(new { message = "Please login." });

        var attempt = await _db.QuizAttempts
            .Include(a => a.Answers)
                .ThenInclude(aa => aa.Question)
            .Include(a => a.Quiz)
            .FirstOrDefaultAsync(a => a.Id == id && a.UserId == userId.Value);

        if (attempt == null) return NotFound(new { message = "Attempt not found." });

        var wrongAnswers = attempt.Answers
            .Where(aa => aa.IsCorrect != true)
            .Select(aa => new AnswerReviewDto(
                aa.QuestionId,
                aa.Question.QuestionText,
                JsonSerializer.Deserialize<List<string>>(aa.Question.OptionsJson) ?? [],
                aa.SelectedAnswer,
                aa.Question.CorrectAnswer,
                aa.IsCorrect ?? false,
                aa.Question.Explanation,
                aa.Question.ImageUrl,
                aa.Question.Topic,
                aa.Question.SectionReference,
                aa.Question.CertificationName,
                aa.Question.SourceName,
                aa.Question.StepCategory
            )).ToList();

        return Ok(new { attemptId = id, wrongAnswers });
    }

    // ── Performance Analysis ───────────────────────────────────────────────────

    [HttpGet("{id:int}/performance-analysis")]
    public async Task<IActionResult> GetPerformanceAnalysis(int id)
    {
        var userId = GetUserId();
        if (userId == null) return BadRequest(new { message = "Please login." });

        var attempt = await _db.QuizAttempts
            .Include(a => a.Answers)
                .ThenInclude(aa => aa.Question)
            .Include(a => a.Quiz)
            .FirstOrDefaultAsync(a => a.Id == id && a.UserId == userId.Value);

        if (attempt == null) return NotFound(new { message = "Attempt not found." });

        var allAnswers   = attempt.Answers.ToList();
        var wrongAnswers = allAnswers.Where(aa => aa.IsCorrect != true && aa.SelectedAnswer != null).ToList();
        var skipped      = allAnswers.Count(aa => aa.SelectedAnswer == null);
        var correct      = allAnswers.Count(aa => aa.IsCorrect == true);
        var wrong        = wrongAnswers.Count;
        var quizTitle    = attempt.Quiz?.Title ?? "";

        // ── Smart grouping key ────────────────────────────────────────────────
        // Priority: Topic → CertificationName → SourceName → Quiz title (general)
        // This ensures existing quizzes without AI metadata still get meaningful groups
        string GroupKey(AttemptAnswer aa)
        {
            var q = aa.Question;
            if (!string.IsNullOrWhiteSpace(q.Topic))            return q.Topic.Trim();
            if (!string.IsNullOrWhiteSpace(q.CertificationName)) return q.CertificationName.Trim();
            if (!string.IsNullOrWhiteSpace(q.SourceName))        return q.SourceName.Trim();
            return string.IsNullOrWhiteSpace(quizTitle) ? "General Practice" : quizTitle;
        }

        var weakTopics = wrongAnswers
            .GroupBy(aa => GroupKey(aa))
            .Select(g =>
            {
                var certName   = g.Select(x => x.Question.CertificationName).FirstOrDefault(s => !string.IsNullOrEmpty(s)) ?? "";
                var sourceName = g.Select(x => x.Question.SourceName).FirstOrDefault(s => !string.IsNullOrEmpty(s)) ?? "";
                var sectionRef = g.Select(x => x.Question.SectionReference).FirstOrDefault(s => !string.IsNullOrEmpty(s)) ?? "";

                // Build specific, useful references from available metadata.
                // Priority: most informative → least informative.
                // Never add vague placeholders when real data exists.
                var references = new List<string>();

                // 1. Certification + section → most specific
                if (!string.IsNullOrEmpty(certName) && !string.IsNullOrEmpty(sectionRef))
                    references.Add($"{certName} - Section {sectionRef}");
                else if (!string.IsNullOrEmpty(certName))
                    references.Add(certName);

                // 2. Source name if different from cert name and adds value
                if (!string.IsNullOrEmpty(sourceName) &&
                    !string.Equals(sourceName, certName, StringComparison.OrdinalIgnoreCase))
                {
                    references.Add(!string.IsNullOrEmpty(sectionRef)
                        ? $"{sourceName} - Section {sectionRef}"
                        : sourceName);
                }

                // 3. Section alone (when no cert/source text)
                if (references.Count == 0 && !string.IsNullOrEmpty(sectionRef))
                    references.Add($"Section {sectionRef}");

                // No generic "review material from..." fallback — empty is better than noise

                return new WeakTopicDto(
                    Topic:             g.Key,
                    SectionReference:  sectionRef,
                    CertificationName: certName,
                    SourceName:        sourceName,
                    MistakeCount:      g.Count(),
                    QuestionIds:       g.Select(aa => aa.QuestionId).ToList(),
                    References:        references);
            })
            .OrderByDescending(t => t.MistakeCount)
            .ToList();

        return Ok(new PerformanceAnalysisDto(
            AttemptId:  id,
            QuizTitle:  quizTitle,
            Score:      attempt.Score ?? 0,
            Correct:    correct,
            Wrong:      wrong,
            Skipped:    skipped,
            Total:      allAnswers.Count,
            WeakTopics: weakTopics));
    }

    // ── Generate Weak-Topics Quiz ──────────────────────────────────────────────

    [HttpPost("{id:int}/generate-weak-topics-quiz")]
    public async Task<IActionResult> GenerateWeakTopicsQuiz(
        int id, [FromBody] GenerateWeakTopicsQuizRequest req)
    {
        var userId = GetUserId();
        if (userId == null) return BadRequest(new { message = "Please login." });

        var attempt = await _db.QuizAttempts
            .Include(a => a.Answers)
                .ThenInclude(aa => aa.Question)
            .Include(a => a.Quiz)
            .FirstOrDefaultAsync(a => a.Id == id && a.UserId == userId.Value);

        if (attempt == null) return NotFound(new { message = "Attempt not found." });

        // Wrong = incorrect AND answered (not skipped)
        var wrongAnswers = attempt.Answers
            .Where(aa => aa.IsCorrect != true && aa.SelectedAnswer != null)
            .ToList();

        if (wrongAnswers.Count == 0)
            return BadRequest(new { message = "No incorrect answers to build a practice quiz from." });

        var maxQ      = Math.Clamp(req.MaxQuestions, 5, 50);
        var quizTitle = attempt.Quiz?.Title ?? "Quiz";

        // ── Collect metadata from wrong answers ───────────────────────────────
        var certName   = wrongAnswers.Select(aa => aa.Question.CertificationName)
                                     .FirstOrDefault(s => !string.IsNullOrEmpty(s)) ?? "";
        var sourceName = wrongAnswers.Select(aa => aa.Question.SourceName)
                                     .FirstOrDefault(s => !string.IsNullOrEmpty(s)) ?? "";

        // Topics from questions that have them
        var weakTopics = wrongAnswers
            .Select(aa => aa.Question.Topic.Trim())
            .Where(t => !string.IsNullOrEmpty(t))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();

        // Pre-compute IDs of wrong questions to exclude from DB bank search
        var wrongQuestionIds = wrongAnswers.Select(aa => aa.QuestionId).ToList();

        // ── Step 1: Find bank questions matching the same topics (if any) ──────
        var bankFromDb = new List<Question>();
        if (weakTopics.Count > 0)
        {
            bankFromDb = await _db.Questions
                .Include(q => q.Quiz)
                .Where(q =>
                    (q.Quiz.OwnerId == userId.Value || q.Quiz.IsPublic) &&
                    !q.Quiz.IsDeleted &&
                    weakTopics.Contains(q.Topic) &&
                    !wrongQuestionIds.Contains(q.Id))   // exclude already-seen questions
                .OrderBy(_ => Guid.NewGuid())           // randomize order
                .Take(maxQ)
                .ToListAsync();
        }

        // ── Step 2: Build quiz title and create the Quiz record ───────────────
        var topicLabel = weakTopics.Count > 0
            ? string.Join(", ", weakTopics.Take(3)) + (weakTopics.Count > 3 ? $" +{weakTopics.Count - 3} more" : "")
            : quizTitle;

        var newQuizTitle = $"Practice: {topicLabel}";
        if (newQuizTitle.Length > 120) newQuizTitle = newQuizTitle[..120];

        var description = $"Focused practice on weak questions from \"{quizTitle}\".";
        if (!string.IsNullOrEmpty(certName))   description += $" Certification: {certName}.";
        if (!string.IsNullOrEmpty(sourceName)) description += $" Source: {sourceName}.";

        var newQuiz = new Quiz
        {
            OwnerId       = userId.Value,
            Title         = newQuizTitle,
            Description   = description,
            IsPublic      = false,
            ShowAnswers   = true,
            AllowPrevious = true,
        };
        _db.Quizzes.Add(newQuiz);
        await _db.SaveChangesAsync(); // get newQuiz.Id

        // ── Step 3: Build question pool ───────────────────────────────────────
        var questionPool = new List<Question>();

        // 3a. Add bank questions (from DB)
        foreach (var q in bankFromDb)
        {
            questionPool.Add(new Question
            {
                QuizId            = newQuiz.Id,
                QuestionText      = q.QuestionText,
                OptionsJson       = q.OptionsJson,
                CorrectAnswer     = q.CorrectAnswer,
                Explanation       = q.Explanation,
                ImageUrl          = q.ImageUrl,
                Topic             = q.Topic,
                SectionReference  = q.SectionReference,
                CertificationName = q.CertificationName,
                SourceName        = q.SourceName,
                Difficulty        = q.Difficulty,
                OrderIndex        = questionPool.Count,
            });
        }

        // 3b. If still need more AND topics exist → AI fallback
        if (questionPool.Count < maxQ && weakTopics.Count > 0)
        {
            try
            {
                var needed  = maxQ - questionPool.Count;
                var subject = string.Join(", ", weakTopics);
                if (!string.IsNullOrEmpty(certName))   subject += $" ({certName})";
                if (!string.IsNullOrEmpty(sourceName)) subject += $" — {sourceName}";

                // GenerateFromTextAsync saves questions directly and returns them
                var aiQuestions = await _gen.GenerateFromTextAsync(
                    subject, needed, "medium", newQuiz.Id);

                // Adjust order indices so they follow the bank questions
                int offset = questionPool.Count;
                foreach (var q in aiQuestions)
                {
                    q.OrderIndex += offset;
                    _db.Entry(q).Property(x => x.OrderIndex).IsModified = true;
                }
                await _db.SaveChangesAsync();
                questionPool.AddRange(aiQuestions);
            }
            catch
            {
                // AI fallback failed — fall through to wrong-questions copy below
            }
        }

        // 3c. GUARANTEED FALLBACK: if pool is still empty, copy the wrong
        //     questions themselves to the new quiz so the user always gets a quiz.
        //     This handles quizzes without topic metadata (legacy questions).
        if (questionPool.Count == 0)
        {
            foreach (var aa in wrongAnswers.Take(maxQ))
            {
                var q = aa.Question;
                questionPool.Add(new Question
                {
                    QuizId            = newQuiz.Id,
                    QuestionText      = q.QuestionText,
                    OptionsJson       = q.OptionsJson,
                    CorrectAnswer     = q.CorrectAnswer,
                    Explanation       = q.Explanation,
                    ImageUrl          = q.ImageUrl,
                    Topic             = q.Topic,
                    SectionReference  = q.SectionReference,
                    CertificationName = q.CertificationName,
                    SourceName        = q.SourceName,
                    Difficulty        = q.Difficulty,
                    OrderIndex        = questionPool.Count,
                });
            }
        }

        // ── Step 4: Save the question pool (excluding AI-saved ones) ──────────
        // AI questions already have Id > 0 because GenerateFromTextAsync saved them.
        // Bank-copied questions have Id == 0 and need to be inserted.
        var unsaved = questionPool.Where(q => q.Id == 0).ToList();
        if (unsaved.Count > 0)
        {
            await _db.Questions.AddRangeAsync(unsaved);
            await _db.SaveChangesAsync();
        }

        var finalCount = await _db.Questions.CountAsync(q => q.QuizId == newQuiz.Id);

        if (finalCount == 0)
            return StatusCode(500, new { message = "Quiz generation failed: no questions could be added." });

        return Ok(new GenerateWeakTopicsQuizResponse(newQuiz.Id, newQuiz.Title, finalCount));
    }

    [HttpGet("quiz/{quizId:int}")]
    public async Task<IActionResult> GetForQuiz(int quizId)
    {
        var userId = GetUserId();
        if (userId == null) return BadRequest(new { message = "Please login." });

        var quiz = await _db.Quizzes.FirstOrDefaultAsync(q => q.Id == quizId);
        if (quiz == null) return NotFound(new { message = "Quiz not found." });

        var isOwner = quiz.OwnerId == userId;
        var hasAttempts = await _db.QuizAttempts.AnyAsync(a => a.QuizId == quizId && a.UserId == userId.Value);

        if (!isOwner && !hasAttempts) return Forbid();

        var attemptsQuery = _db.QuizAttempts
            .Where(a => a.QuizId == quizId);

        if (!isOwner)
        {
            attemptsQuery = attemptsQuery.Where(a => a.UserId == userId.Value);
        }

        var attempts = await attemptsQuery
            .Include(a => a.User)
            .OrderByDescending(a => a.CompletedAt)
            .Select(a => new {
                a.Id, a.Score, a.TimeTakenSeconds, a.CompletedAt,
                UserName = (a.UserId == userId) ? "You" : a.User.DisplayName
            }).ToListAsync();
        return Ok(attempts);
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /// <summary>
    /// Checks whether <paramref name="selected"/> matches the stored correct answer,
    /// which may be either a plain string ("True") or a JSON array ("[\"A\",\"B\"]")
    /// for multi-correct questions.
    /// </summary>
    private static bool IsAnswerCorrect(string selected, string storedCorrect)
    {
        if (string.IsNullOrEmpty(storedCorrect)) return false;

        // Try to parse as JSON array (multi-correct)
        if (storedCorrect.TrimStart().StartsWith('['))
        {
            try
            {
                var arr = System.Text.Json.JsonSerializer.Deserialize<List<string>>(storedCorrect);
                if (arr != null)
                    return arr.Any(a => string.Equals(a, selected, StringComparison.OrdinalIgnoreCase));
            }
            catch { /* fall through to plain comparison */ }
        }

        return string.Equals(selected, storedCorrect, StringComparison.OrdinalIgnoreCase);
    }
}

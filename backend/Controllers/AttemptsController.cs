using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using QuizPlatform.API.Data;
using QuizPlatform.API.DTOs;
using QuizPlatform.API.Models;

namespace QuizPlatform.API.Controllers;

[ApiController]
[Route("api/attempts")]
[Authorize]
public class AttemptsController : ControllerBase
{
    private readonly AppDbContext _db;
    public AttemptsController(AppDbContext db) => _db = db;

    private int UserId => int.Parse(
        User.FindFirst(ClaimTypes.NameIdentifier)?.Value
        ?? User.FindFirst("sub")?.Value
        ?? throw new UnauthorizedAccessException("User ID not found in token."));

    [HttpPost]
    public async Task<IActionResult> Submit([FromBody] SubmitAttemptRequest req)
    {
        var quiz = await _db.Quizzes
            .Include(q => q.Questions)
            .FirstOrDefaultAsync(q => q.Id == req.QuizId && (q.OwnerId == UserId || q.IsPublic));

        if (quiz is null) return NotFound(new { message = "Quiz not found." });

        var answerMap = req.Answers.ToDictionary(a => a.QuestionId, a => a.SelectedAnswer);

        var attemptAnswers = quiz.Questions.Select(q => {
            var selected  = answerMap.GetValueOrDefault(q.Id);
            var isCorrect = selected != null && selected == q.CorrectAnswer;
            return new AttemptAnswer { QuestionId = q.Id, SelectedAnswer = selected, IsCorrect = isCorrect };
        }).ToList();

        int correct = attemptAnswers.Count(a => a.IsCorrect == true);
        decimal score = quiz.Questions.Count > 0
            ? Math.Round((decimal)correct / quiz.Questions.Count * 100, 2) : 0;

        var attempt = new QuizAttempt
        {
            UserId           = UserId,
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
                ans.SelectedAnswer, q.CorrectAnswer, ans.IsCorrect ?? false, q.Explanation);
        }).ToList();

        return Ok(new AttemptResultDto(attempt.Id, score, correct, quiz.Questions.Count, review));
    }

    [HttpGet("my")]
    public async Task<IActionResult> GetMine()
    {
        var attempts = await _db.QuizAttempts
            .Include(a => a.Quiz)
            .Where(a => a.UserId == UserId)
            .OrderByDescending(a => a.CompletedAt)
            .Select(a => new {
                a.Id, a.QuizId, QuizTitle = a.Quiz.Title,
                a.Score, a.TimeTakenSeconds, a.CompletedAt
            }).ToListAsync();
        return Ok(attempts);
    }
}

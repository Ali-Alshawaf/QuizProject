using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using QuizPlatform.API.Data;
using QuizPlatform.API.DTOs;
using QuizPlatform.API.Models;

namespace QuizPlatform.API.Controllers;

[ApiController]
[Route("api/community")]
public class CommunityController : ControllerBase
{
    private readonly AppDbContext _db;

    public CommunityController(AppDbContext db) => _db = db;

    private int? TryGetUserId()
    {
        var v = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
             ?? User.FindFirst("sub")?.Value;
        return v != null && int.TryParse(v, out var id) ? id : null;
    }

    // ── GET /api/community ────────────────────────────────────────────────────
    // Returns paginated public quizzes with optional search, type, difficulty, domain, sort.
    [HttpGet]
    [AllowAnonymous]
    public async Task<IActionResult> GetFeed(
        [FromQuery] string? search = null,
        [FromQuery] string? type = null,       // "step" | "normal"
        [FromQuery] string? difficulty = null, // "easy" | "medium" | "hard"
        [FromQuery] string? domain = null,
        [FromQuery] string? tag = null,
        [FromQuery] string sort = "newest",    // "newest" | "popular" | "rated"
        [FromQuery] int page = 1,
        [FromQuery] int limit = 20)
    {
        int? userId = TryGetUserId();
        limit = Math.Clamp(limit, 1, 50);
        page  = Math.Max(1, page);

        var query = _db.Quizzes
            .Where(q => q.IsPublic && !q.IsDeleted)
            .Include(q => q.Owner)
            .Include(q => q.Questions)
            .AsQueryable();

        // Search
        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(q =>
                q.Title.ToLower().Contains(s) ||
                (q.Description != null && q.Description.ToLower().Contains(s)) ||
                q.Tags.ToLower().Contains(s) ||
                (q.Domain != null && q.Domain.ToLower().Contains(s)));
        }

        // Type filter
        if (!string.IsNullOrWhiteSpace(type))
        {
            if (type.ToLower() == "step")
                query = query.Where(q => q.ExamMode == "step");
            else if (type.ToLower() == "normal")
                query = query.Where(q => q.ExamMode != "step");
        }

        // Difficulty filter
        if (!string.IsNullOrWhiteSpace(difficulty))
        {
            var d = difficulty.Trim().ToLower();
            query = query.Where(q => q.Difficulty != null && q.Difficulty.ToLower() == d);
        }

        // Domain filter
        if (!string.IsNullOrWhiteSpace(domain))
        {
            var dm = domain.Trim().ToLower();
            query = query.Where(q => q.Domain != null && q.Domain.ToLower().Contains(dm));
        }

        // Tag filter
        if (!string.IsNullOrWhiteSpace(tag))
        {
            var t = tag.Trim().ToLower();
            query = query.Where(q => q.Tags.ToLower().Contains(t));
        }

        // Sort
        query = sort switch
        {
            "popular" => query.OrderByDescending(q => q.AttemptCount).ThenByDescending(q => q.CreatedAt),
            "rated"   => query.OrderByDescending(q => q.AverageRating).ThenByDescending(q => q.RatingCount),
            _         => query.OrderByDescending(q => q.CreatedAt)
        };

        var total = await query.CountAsync();
        var quizzes = await query
            .Skip((page - 1) * limit)
            .Take(limit)
            .ToListAsync();

        // Fetch like/rating status for current user in a single query per batch
        var quizIds = quizzes.Select(q => q.Id).ToList();
        Dictionary<int, bool> likedMap = new();
        Dictionary<int, int> ratedMap = new();

        if (userId.HasValue)
        {
            likedMap = await _db.QuizLikes
                .Where(l => quizIds.Contains(l.QuizId) && l.UserId == userId.Value)
                .ToDictionaryAsync(l => l.QuizId, _ => true);

            ratedMap = await _db.QuizRatings
                .Where(r => quizIds.Contains(r.QuizId) && r.UserId == userId.Value)
                .ToDictionaryAsync(r => r.QuizId, r => r.Rating);
        }

        var likeCounts = await _db.QuizLikes
            .Where(l => quizIds.Contains(l.QuizId))
            .GroupBy(l => l.QuizId)
            .Select(g => new { QuizId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.QuizId, x => x.Count);

        var items = quizzes.Select(q => new CommunityQuizDto(
            q.Id,
            q.Title,
            q.Description,
            q.Questions.Count,
            q.TimeLimitSeconds,
            q.CreatedAt,
            q.OwnerId,
            q.Owner.DisplayName,
            q.ExamMode,
            q.Tags,
            q.Difficulty,
            q.Domain,
            q.AttemptCount,
            q.AverageRating,
            q.RatingCount,
            likeCounts.GetValueOrDefault(q.Id, 0),
            likedMap.ContainsKey(q.Id),
            ratedMap.TryGetValue(q.Id, out var ur) ? ur : null
        )).ToList();

        return Ok(new { total, page, limit, items });
    }

    // ── GET /api/community/{id} ───────────────────────────────────────────────
    [HttpGet("{id:int}")]
    [AllowAnonymous]
    public async Task<IActionResult> GetOne(int id)
    {
        int? userId = TryGetUserId();

        var q = await _db.Quizzes
            .Include(q => q.Owner)
            .Include(q => q.Questions)
            .FirstOrDefaultAsync(q => q.Id == id && q.IsPublic && !q.IsDeleted);

        if (q is null) return NotFound(new { message = "Quiz not found or not public." });

        bool liked = false;
        int? userRating = null;
        if (userId.HasValue)
        {
            liked = await _db.QuizLikes.AnyAsync(l => l.QuizId == id && l.UserId == userId.Value);
            var rating = await _db.QuizRatings.FirstOrDefaultAsync(r => r.QuizId == id && r.UserId == userId.Value);
            userRating = rating?.Rating;
        }
        int likeCount = await _db.QuizLikes.CountAsync(l => l.QuizId == id);

        return Ok(new CommunityQuizDto(
            q.Id, q.Title, q.Description, q.Questions.Count,
            q.TimeLimitSeconds, q.CreatedAt, q.OwnerId, q.Owner.DisplayName,
            q.ExamMode, q.Tags, q.Difficulty, q.Domain,
            q.AttemptCount, q.AverageRating, q.RatingCount,
            likeCount, liked, userRating));
    }

    // ── POST /api/community/{id}/attempt ──────────────────────────────────────
    // Call when a user starts taking a public quiz to increment the counter.
    [HttpPost("{id:int}/attempt")]
    [AllowAnonymous]
    public async Task<IActionResult> IncrementAttempt(int id)
    {
        var quiz = await _db.Quizzes.FirstOrDefaultAsync(q => q.Id == id && q.IsPublic && !q.IsDeleted);
        if (quiz is null) return NotFound(new { message = "Quiz not found or not public." });
        quiz.AttemptCount++;
        await _db.SaveChangesAsync();
        return Ok(new { attemptCount = quiz.AttemptCount });
    }

    // ── POST /api/community/{id}/like ─────────────────────────────────────────
    [HttpPost("{id:int}/like")]
    [Authorize]
    public async Task<IActionResult> ToggleLike(int id)
    {
        var userId = int.Parse(
            User.FindFirst(ClaimTypes.NameIdentifier)?.Value
            ?? User.FindFirst("sub")?.Value
            ?? throw new UnauthorizedAccessException());

        var quiz = await _db.Quizzes.FirstOrDefaultAsync(q => q.Id == id && q.IsPublic && !q.IsDeleted);
        if (quiz is null) return NotFound(new { message = "Quiz not found or not public." });

        var existing = await _db.QuizLikes.FirstOrDefaultAsync(l => l.QuizId == id && l.UserId == userId);
        bool liked;
        if (existing is not null)
        {
            _db.QuizLikes.Remove(existing);
            liked = false;
        }
        else
        {
            _db.QuizLikes.Add(new QuizLike { QuizId = id, UserId = userId });
            liked = true;
        }
        await _db.SaveChangesAsync();
        int likeCount = await _db.QuizLikes.CountAsync(l => l.QuizId == id);
        return Ok(new { liked, likeCount });
    }

    // ── POST /api/community/{id}/rate ─────────────────────────────────────────
    [HttpPost("{id:int}/rate")]
    [Authorize]
    public async Task<IActionResult> Rate(int id, [FromBody] RateQuizRequest req)
    {
        if (req.Rating < 1 || req.Rating > 5)
            return BadRequest(new { message = "Rating must be between 1 and 5." });

        var userId = int.Parse(
            User.FindFirst(ClaimTypes.NameIdentifier)?.Value
            ?? User.FindFirst("sub")?.Value
            ?? throw new UnauthorizedAccessException());

        var quiz = await _db.Quizzes.FirstOrDefaultAsync(q => q.Id == id && q.IsPublic && !q.IsDeleted);
        if (quiz is null) return NotFound(new { message = "Quiz not found or not public." });

        var existing = await _db.QuizRatings.FirstOrDefaultAsync(r => r.QuizId == id && r.UserId == userId);
        if (existing is not null)
            existing.Rating = req.Rating;
        else
            _db.QuizRatings.Add(new QuizRating { QuizId = id, UserId = userId, Rating = req.Rating });

        await _db.SaveChangesAsync();

        // Recompute average
        var ratings = await _db.QuizRatings.Where(r => r.QuizId == id).ToListAsync();
        quiz.RatingCount   = ratings.Count;
        quiz.AverageRating = ratings.Count > 0 ? ratings.Average(r => r.Rating) : 0;
        await _db.SaveChangesAsync();

        return Ok(new { averageRating = quiz.AverageRating, ratingCount = quiz.RatingCount, userRating = req.Rating });
    }
}

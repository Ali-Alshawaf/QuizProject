using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using QuizPlatform.API.Data;
using QuizPlatform.API.DTOs;
using QuizPlatform.API.Models;

namespace QuizPlatform.API.Controllers;

[ApiController]
[Route("api/quiz-groups")]
[Authorize]
public class QuizGroupsController : ControllerBase
{
    private readonly AppDbContext _db;
    private int UserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    public QuizGroupsController(AppDbContext db) => _db = db;

    // GET /api/quiz-groups  — list all groups owned by the current user
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var groups = await _db.QuizGroups
            .Where(g => g.OwnerId == UserId)
            .OrderBy(g => g.CreatedAt)
            .Select(g => new QuizGroupDto(
                g.Id,
                g.Name,
                g.CreatedAt,
                g.Items.Select(i => i.QuizId).ToList()
            ))
            .ToListAsync();
        return Ok(groups);
    }

    // POST /api/quiz-groups  — create a new group
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateGroupRequest req)
    {
        if (string.IsNullOrWhiteSpace(req.Name))
            return BadRequest(new { message = "Name is required." });

        var group = new QuizGroup { OwnerId = UserId, Name = req.Name.Trim() };
        _db.QuizGroups.Add(group);
        await _db.SaveChangesAsync();
        return Ok(new QuizGroupDto(group.Id, group.Name, group.CreatedAt, new List<int>()));
    }

    // PUT /api/quiz-groups/{id}  — rename a group
    [HttpPut("{id:int}")]
    public async Task<IActionResult> Rename(int id, [FromBody] RenameGroupRequest req)
    {
        var group = await _db.QuizGroups.FirstOrDefaultAsync(g => g.Id == id && g.OwnerId == UserId);
        if (group == null) return NotFound();
        if (string.IsNullOrWhiteSpace(req.Name))
            return BadRequest(new { message = "Name is required." });

        group.Name = req.Name.Trim();
        await _db.SaveChangesAsync();

        var quizIds = await _db.QuizGroupItems
            .Where(i => i.GroupId == id)
            .Select(i => i.QuizId)
            .ToListAsync();

        return Ok(new QuizGroupDto(group.Id, group.Name, group.CreatedAt, quizIds));
    }

    // DELETE /api/quiz-groups/{id}  — delete a group (items cascade)
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var group = await _db.QuizGroups.FirstOrDefaultAsync(g => g.Id == id && g.OwnerId == UserId);
        if (group == null) return NotFound();
        _db.QuizGroups.Remove(group);
        await _db.SaveChangesAsync();
        return Ok();
    }

    // POST /api/quiz-groups/{id}/quizzes/{quizId}  — add a quiz to a group
    [HttpPost("{id:int}/quizzes/{quizId:int}")]
    public async Task<IActionResult> AddQuiz(int id, int quizId)
    {
        var group = await _db.QuizGroups.FirstOrDefaultAsync(g => g.Id == id && g.OwnerId == UserId);
        if (group == null) return NotFound();

        var exists = await _db.QuizGroupItems.AnyAsync(i => i.GroupId == id && i.QuizId == quizId);
        if (!exists)
        {
            _db.QuizGroupItems.Add(new QuizGroupItem { GroupId = id, QuizId = quizId });
            await _db.SaveChangesAsync();
        }
        return Ok();
    }

    // DELETE /api/quiz-groups/{id}/quizzes/{quizId}  — remove a quiz from a group
    [HttpDelete("{id:int}/quizzes/{quizId:int}")]
    public async Task<IActionResult> RemoveQuiz(int id, int quizId)
    {
        var item = await _db.QuizGroupItems
            .FirstOrDefaultAsync(i => i.GroupId == id && i.QuizId == quizId);
        if (item != null)
        {
            _db.QuizGroupItems.Remove(item);
            await _db.SaveChangesAsync();
        }
        return Ok();
    }
}

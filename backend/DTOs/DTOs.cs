namespace QuizPlatform.API.DTOs;

// ── Auth ──────────────────────────────────────────────────────────────────────
public record RegisterRequest(string Email, string Password, string DisplayName);
public record LoginRequest(string Email, string Password);
public record AuthResponse(int UserId, string Token, string Email, string DisplayName, string Role);

// ── Quiz ──────────────────────────────────────────────────────────────────────

// File upload generation
public class GenerateQuizRequest
{
    public IFormFile File { get; set; } = null!;
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public int? TimeLimitSeconds { get; set; }
    public int? MaxAttempts { get; set; }
    public bool IsPublic { get; set; } = false;
}

// Text / subject generation (new)
public class GenerateFromTextRequest
{
    public string Subject { get; set; } = "";
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public int QuestionCount { get; set; } = 10;
    public string Difficulty { get; set; } = "medium"; // easy | medium | hard
    public int? TimeLimitSeconds { get; set; }
    public int? MaxAttempts { get; set; }
    public bool IsPublic { get; set; } = false;
}

// Manual quiz creation
public class CreateEmptyQuizRequest
{
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public int? MaxAttempts { get; set; }
}

// Extract single question from content
public class ExtractQuestionRequest
{
    public string Content { get; set; } = "";
}

public record ExtractQuestionResponse(
    string Question,
    List<string> Options,
    string CorrectAnswer,
    string Explanation);

// Extract multiple questions from content
public record ExtractQuestionsResponse(
    List<ExtractedQuestion> Questions);

// Request used when uploading a file for extraction (no quiz creation)
public class ExtractFromFileRequest
{
    public IFormFile File { get; set; } = null!;
}

// Response returned when a file is sent for extraction
public record ExtractFileResponse(
    string? ExtractedText,
    List<ExtractedQuestion> Questions);

public record ExtractedQuestion(
    string QuestionText,
    List<string> Options,
    string CorrectAnswer,
    string Explanation);

public record QuizSummaryDto(int Id, string Title, string? Description,
    int QuestionCount, int? TimeLimitSeconds, bool IsPublic, DateTime CreatedAt);

public record QuizDetailDto(int Id, string Title, string? Description,
    int? TimeLimitSeconds, bool IsPublic, bool AllowPrevious, int? MaxAttempts, int OwnerId, List<QuestionDto> Questions);

public record QuestionDto(int Id, string QuestionText, List<string> Options,
    string CorrectAnswer, string Explanation, int OrderIndex, string? ImageUrl);

// Raw LLM parse shape
public record QuestionParseDto(
    string? QuestionText,
    List<string>? Options,
    string? CorrectAnswer,
    string? Explanation)
{
    public QuestionParseDto() : this(null, null, null, null) { }
}

// ── Attempt ───────────────────────────────────────────────────────────────────
public class SubmitAttemptRequest
{
    public int QuizId { get; set; }
    public int TimeTakenSeconds { get; set; }
    public List<AnswerSubmission> Answers { get; set; } = new();
}

public record AnswerSubmission(int QuestionId, string? SelectedAnswer);

public record AttemptResultDto(int AttemptId, decimal Score, int Correct,
    int Total, List<AnswerReviewDto> Review);

public record AnswerReviewDto(int QuestionId, string QuestionText,
    List<string> Options, string? SelectedAnswer, string CorrectAnswer,
    bool IsCorrect, string Explanation);

// Ollama
public class OllamaGenerateResponse
{
    public string? Response { get; set; }
    public string? Error    { get; set; }
}

// Edit quiz request
public class EditQuizRequest
{
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public int? TimeLimitSeconds { get; set; }
    public bool? AllowPrevious { get; set; }
    public int? MaxAttempts { get; set; }
    public bool? IsPublic { get; set; }
    public List<EditQuestionDto> Questions { get; set; } = new();
}

public class EditQuestionDto
{
    public int? Id { get; set; }
    public string QuestionText { get; set; } = "";
    public List<string> Options { get; set; } = new();
    public string CorrectAnswer { get; set; } = "";
    public string Explanation { get; set; } = "";
    public int OrderIndex { get; set; }
    public string? ImageUrl { get; set; }
}

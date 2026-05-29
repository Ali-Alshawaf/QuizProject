namespace QuizPlatform.API.DTOs;

// ── Auth ──────────────────────────────────────────────────────────────────────
public record RegisterRequest(string Email, string Password, string DisplayName);
public record LoginRequest(string Email, string Password);
public record AuthResponse(int UserId, string Token, string Email, string DisplayName, string Role);

public class UpdateProfileRequest
{
    public string? DisplayName { get; set; }
    public string? Email { get; set; }
}

public class ChangePasswordRequest
{
    public string CurrentPassword { get; set; } = "";
    public string NewPassword     { get; set; } = "";
}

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

// Text / subject generation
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

public record QuizSummaryDto(
    int Id, string Title, string? Description,
    int QuestionCount, int? TimeLimitSeconds, bool IsPublic, DateTime CreatedAt, int OwnerId,
    string? ExamMode = null,
    string Tags = "",
    string? Difficulty = null,
    string? Domain = null,
    int AttemptCount = 0,
    double AverageRating = 0.0,
    int RatingCount = 0);

public record QuizDetailDto(int Id, string Title, string? Description,
    int? TimeLimitSeconds, bool IsPublic, bool AllowPrevious, int? MaxAttempts, int OwnerId,
    bool ShowAnswers, bool AllowDownload, bool ShowPreview, List<QuestionDto> Questions,
    string? ExamMode = null,
    string Tags = "",
    string? Difficulty = null,
    string? Domain = null);

public record QuestionDto(int Id, string QuestionText, List<string> Options,
    string CorrectAnswer, string Explanation, int OrderIndex, string? ImageUrl,
    string Topic = "", string SectionReference = "", string CertificationName = "",
    string SourceName = "", string Difficulty = "", string? StepCategory = null,
    string? PassageText = null, string? PassageGroupId = null, string? TopicDomain = null);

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
    bool IsCorrect, string Explanation, string? ImageUrl = null,
    string Topic = "", string SectionReference = "",
    string CertificationName = "", string SourceName = "",
    string? StepCategory = null);

// ── Performance Analysis ──────────────────────────────────────────────────────

public record WeakTopicDto(
    string Topic,
    string SectionReference,
    string CertificationName,
    string SourceName,
    int MistakeCount,
    List<int> QuestionIds,
    List<string> References);

public record PerformanceAnalysisDto(
    int AttemptId,
    string QuizTitle,
    decimal Score,
    int Correct,
    int Wrong,
    int Skipped,
    int Total,
    List<WeakTopicDto> WeakTopics);

public class GenerateWeakTopicsQuizRequest
{
    public int MaxQuestions { get; set; } = 10;
}

public record GenerateWeakTopicsQuizResponse(int QuizId, string Title, int QuestionCount);

// ── STEP Mode ─────────────────────────────────────────────────────────────────

public class StartStepExamRequest
{
    public List<StepSectionRequest> Sections { get; set; } = new();
    public bool Timed { get; set; } = false;
    public int? TimeLimitSeconds { get; set; }
    public string Difficulty { get; set; } = "medium";
}

public class StepSectionRequest
{
    public string Category { get; set; } = "";   // reading | grammar | vocabulary
    public int QuestionCount { get; set; } = 10;
}

public record StepExamConfigDto(
    List<StepSectionConfigDto> Sections,
    int DefaultQuestionCount,
    int MinQuestions,
    int MaxQuestions,
    int DefaultTimeLimitMinutes);

public record StepSectionConfigDto(
    string Category,
    string Label,
    bool Enabled,
    bool ComingSoon,
    int DefaultCount);

// ── Ollama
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
    public bool? ShowAnswers { get; set; }
    public bool? AllowDownload { get; set; }
    public bool? ShowPreview { get; set; }
    public List<EditQuestionDto>? Questions { get; set; }
    // Community metadata
    public string? Tags { get; set; }
    public string? Difficulty { get; set; }
    public string? Domain { get; set; }
}

// Publish / unpublish request
public class PublishQuizRequest
{
    public bool IsPublic { get; set; }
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

// ── Quiz Groups ────────────────────────────────────────────────────────────────
public record QuizGroupDto(int Id, string Name, DateTime CreatedAt, List<int> QuizIds);

public class CreateGroupRequest
{
    public string Name { get; set; } = "";
}

public class RenameGroupRequest
{
    public string Name { get; set; } = "";
}

// ── Community ─────────────────────────────────────────────────────────────────

public record CommunityQuizDto(
    int Id,
    string Title,
    string? Description,
    int QuestionCount,
    int? TimeLimitSeconds,
    DateTime CreatedAt,
    int OwnerId,
    string CreatorName,
    string? ExamMode,
    string Tags,
    string? Difficulty,
    string? Domain,
    int AttemptCount,
    double AverageRating,
    int RatingCount,
    int LikeCount,
    bool UserHasLiked,
    int? UserRating);

public class RateQuizRequest
{
    public int Rating { get; set; }  // 1–5
}

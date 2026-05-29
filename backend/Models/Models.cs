namespace QuizPlatform.API.Models;

public class User
{
    public int Id { get; set; }
    public string Email { get; set; } = "";
    public string PasswordHash { get; set; } = "";
    public string DisplayName { get; set; } = "";
    public string Role { get; set; } = "User";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? LastLoginAt { get; set; }
    public bool IsActive { get; set; } = true;
    public ICollection<Quiz> Quizzes { get; set; } = new List<Quiz>();
    public ICollection<QuizAttempt> Attempts { get; set; } = new List<QuizAttempt>();
}

public class Quiz
{
    public int Id { get; set; }
    public int OwnerId { get; set; }
    public string Title { get; set; } = "";
    public string? Description { get; set; }
    public string? SourceFileName { get; set; }
    public int? TimeLimitSeconds { get; set; }
    public bool AllowPrevious { get; set; } = true;
    public int? MaxAttempts { get; set; }
    public bool IsPublic { get; set; } = false;
    public bool ShowAnswers { get; set; } = true;
    public bool AllowDownload { get; set; } = true;
    public bool ShowPreview { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public bool IsDeleted { get; set; } = false;
    public DateTime? DeletedAt { get; set; }
    // STEP Mode metadata (additive — null for regular quizzes)
    public string? ExamMode { get; set; }       // "step" | null
    // Community metadata
    public string Tags { get; set; } = "";          // comma-separated tags
    public string? Difficulty { get; set; }          // "easy" | "medium" | "hard" | null
    public string? Domain { get; set; }              // e.g. "Grammar", "API Testing", etc.
    public int AttemptCount { get; set; } = 0;
    public double AverageRating { get; set; } = 0.0;
    public int RatingCount { get; set; } = 0;

    public User Owner { get; set; } = null!;
    public ICollection<Question> Questions { get; set; } = new List<Question>();
    public ICollection<QuizAttempt> Attempts { get; set; } = new List<QuizAttempt>();
    public ICollection<QuizLike> Likes { get; set; } = new List<QuizLike>();
    public ICollection<QuizRating> Ratings { get; set; } = new List<QuizRating>();
}

public class Question
{
    public int Id { get; set; }
    public int QuizId { get; set; }
    public string QuestionText { get; set; } = "";
    public string OptionsJson { get; set; } = "[]";
    public string CorrectAnswer { get; set; } = "";
    public string Explanation { get; set; } = "";
    public int OrderIndex { get; set; } = 0;
    public string? ImageUrl { get; set; }

    // Topic metadata — populated by AI extraction, optional for manually created questions
    public string Topic { get; set; } = "";
    public string SectionReference { get; set; } = "";
    public string CertificationName { get; set; } = "";
    public string SourceName { get; set; } = "";
    public string Difficulty { get; set; } = "";
    // STEP Mode metadata (additive — null for regular questions)
    public string? StepCategory { get; set; }   // "reading" | "grammar" | "vocabulary" | "listening" | null

    // STEP Reading Passage fields (additive — null for non-reading questions)
    public string? PassageText { get; set; }    // reading passage displayed above the question
    public string? PassageGroupId { get; set; } // groups questions that share the same passage
    public string? TopicDomain { get; set; }    // e.g. "Biology & Health", "Space & Astronomy"

    public Quiz Quiz { get; set; } = null!;
}

public class QuizAttempt
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public int QuizId { get; set; }
    public DateTime StartedAt { get; set; } = DateTime.UtcNow;
    public DateTime? CompletedAt { get; set; }
    public decimal? Score { get; set; }
    public int? TimeTakenSeconds { get; set; }
    public User User { get; set; } = null!;
    public Quiz Quiz { get; set; } = null!;
    public ICollection<AttemptAnswer> Answers { get; set; } = new List<AttemptAnswer>();
}

public class AttemptAnswer
{
    public int Id { get; set; }
    public int AttemptId { get; set; }
    public int QuestionId { get; set; }
    public string? SelectedAnswer { get; set; }
    public bool? IsCorrect { get; set; }
    public QuizAttempt Attempt { get; set; } = null!;
    public Question Question { get; set; } = null!;
}

public class QuizGroup
{
    public int Id { get; set; }
    public int OwnerId { get; set; }
    public string Name { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public User Owner { get; set; } = null!;
    public ICollection<QuizGroupItem> Items { get; set; } = new List<QuizGroupItem>();
}

public class QuizGroupItem
{
    public int Id { get; set; }
    public int GroupId { get; set; }
    public int QuizId { get; set; }
    public DateTime AddedAt { get; set; } = DateTime.UtcNow;
    public QuizGroup Group { get; set; } = null!;
    public Quiz Quiz { get; set; } = null!;
}

public class QuizLike
{
    public int Id { get; set; }
    public int QuizId { get; set; }
    public int UserId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public Quiz Quiz { get; set; } = null!;
    public User User { get; set; } = null!;
}

public class QuizRating
{
    public int Id { get; set; }
    public int QuizId { get; set; }
    public int UserId { get; set; }
    public int Rating { get; set; }   // 1–5
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public Quiz Quiz { get; set; } = null!;
    public User User { get; set; } = null!;
}

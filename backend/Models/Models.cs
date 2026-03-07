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
    public int? MaxAttempts { get; set; } // null = unlimited
    public bool IsPublic { get; set; } = false;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public bool IsDeleted { get; set; } = false;
    public DateTime? DeletedAt { get; set; }
    public User Owner { get; set; } = null!;
    public ICollection<Question> Questions { get; set; } = new List<Question>();
    public ICollection<QuizAttempt> Attempts { get; set; } = new List<QuizAttempt>();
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

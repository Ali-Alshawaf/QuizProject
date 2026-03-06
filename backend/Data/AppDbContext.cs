using Microsoft.EntityFrameworkCore;
using QuizPlatform.API.Models;

namespace QuizPlatform.API.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<User> Users => Set<User>();
    public DbSet<Quiz> Quizzes => Set<Quiz>();
    public DbSet<Question> Questions => Set<Question>();
    public DbSet<QuizAttempt> QuizAttempts => Set<QuizAttempt>();
    public DbSet<AttemptAnswer> AttemptAnswers => Set<AttemptAnswer>();

    protected override void OnModelCreating(ModelBuilder mb)
    {
        mb.Entity<User>(e => {
            e.HasIndex(u => u.Email).IsUnique();
            e.Property(u => u.Role).HasMaxLength(20).HasDefaultValue("User");
        });

        // Quiz → User (CASCADE: deleting a user deletes their quizzes)
        mb.Entity<Quiz>(e =>
            e.HasOne(q => q.Owner).WithMany(u => u.Quizzes)
             .HasForeignKey(q => q.OwnerId)
             .OnDelete(DeleteBehavior.Cascade));

        // Question → Quiz (CASCADE)
        mb.Entity<Question>(e => {
            e.HasOne(q => q.Quiz).WithMany(qz => qz.Questions)
             .HasForeignKey(q => q.QuizId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(q => new { q.QuizId, q.OrderIndex });
        });

        mb.Entity<QuizAttempt>(e => {
            // NoAction on User to avoid multiple cascade paths
            // (User→Quiz→CASCADE and User→QuizAttempt→CASCADE would form a cycle)
            e.HasOne(a => a.User).WithMany(u => u.Attempts)
             .HasForeignKey(a => a.UserId)
             .OnDelete(DeleteBehavior.NoAction);

            // CASCADE on Quiz: deleting a quiz deletes its attempts
            e.HasOne(a => a.Quiz).WithMany(q => q.Attempts)
             .HasForeignKey(a => a.QuizId)
             .OnDelete(DeleteBehavior.Cascade);

            e.HasIndex(a => a.UserId);
            e.Property(a => a.Score).HasColumnType("decimal(5,2)");
        });

        mb.Entity<AttemptAnswer>(e => {
            e.HasOne(a => a.Attempt).WithMany(at => at.Answers)
             .HasForeignKey(a => a.AttemptId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(a => a.Question).WithMany()
             .HasForeignKey(a => a.QuestionId)
             .OnDelete(DeleteBehavior.NoAction);
        });
    }
}

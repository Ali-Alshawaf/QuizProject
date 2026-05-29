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
    public DbSet<QuizGroup> QuizGroups => Set<QuizGroup>();
    public DbSet<QuizGroupItem> QuizGroupItems => Set<QuizGroupItem>();
    public DbSet<QuizLike> QuizLikes => Set<QuizLike>();
    public DbSet<QuizRating> QuizRatings => Set<QuizRating>();

    protected override void OnModelCreating(ModelBuilder mb)
    {
        mb.Entity<User>(e => {
            e.HasIndex(u => u.Email).IsUnique();
            e.Property(u => u.Role).HasMaxLength(20).HasDefaultValue("User");
        });

        // Quiz → User (CASCADE: deleting a user deletes their quizzes)
        mb.Entity<Quiz>(e => {
            e.HasOne(q => q.Owner).WithMany(u => u.Quizzes)
             .HasForeignKey(q => q.OwnerId)
             .OnDelete(DeleteBehavior.Cascade);
            e.Property(q => q.Tags).HasDefaultValue("");
        });

        // Question → Quiz (CASCADE)
        mb.Entity<Question>(e => {
            e.HasOne(q => q.Quiz).WithMany(qz => qz.Questions)
             .HasForeignKey(q => q.QuizId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(q => new { q.QuizId, q.OrderIndex });
        });

        mb.Entity<QuizAttempt>(e => {
            e.HasOne(a => a.User).WithMany(u => u.Attempts)
             .HasForeignKey(a => a.UserId)
             .OnDelete(DeleteBehavior.NoAction);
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

        // QuizGroup → User (CASCADE)
        mb.Entity<QuizGroup>(e => {
            e.HasOne(g => g.Owner).WithMany()
             .HasForeignKey(g => g.OwnerId)
             .OnDelete(DeleteBehavior.Cascade);
            e.Property(g => g.Name).HasMaxLength(100);
        });

        // QuizGroupItem → QuizGroup (CASCADE) + → Quiz (NO ACTION)
        mb.Entity<QuizGroupItem>(e => {
            e.HasOne(i => i.Group).WithMany(g => g.Items)
             .HasForeignKey(i => i.GroupId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(i => i.Quiz).WithMany()
             .HasForeignKey(i => i.QuizId)
             .OnDelete(DeleteBehavior.NoAction);
            e.HasIndex(i => new { i.GroupId, i.QuizId }).IsUnique();
        });

        // QuizLike → Quiz (CASCADE) + → User (NO ACTION)
        mb.Entity<QuizLike>(e => {
            e.HasOne(l => l.Quiz).WithMany(q => q.Likes)
             .HasForeignKey(l => l.QuizId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(l => l.User).WithMany()
             .HasForeignKey(l => l.UserId)
             .OnDelete(DeleteBehavior.NoAction);
            e.HasIndex(l => new { l.QuizId, l.UserId }).IsUnique();
        });

        // QuizRating → Quiz (CASCADE) + → User (NO ACTION)
        mb.Entity<QuizRating>(e => {
            e.HasOne(r => r.Quiz).WithMany(q => q.Ratings)
             .HasForeignKey(r => r.QuizId)
             .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(r => r.User).WithMany()
             .HasForeignKey(r => r.UserId)
             .OnDelete(DeleteBehavior.NoAction);
            e.HasIndex(r => new { r.QuizId, r.UserId }).IsUnique();
        });
    }
}

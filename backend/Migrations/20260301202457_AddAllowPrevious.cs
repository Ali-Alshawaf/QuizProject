using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace QuizPlatform.API.Migrations
{
    /// <inheritdoc />
    public partial class AddAllowPrevious : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "AllowPrevious",
                table: "Quizzes",
                type: "bit",
                nullable: false,
                defaultValue: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AllowPrevious",
                table: "Quizzes");
        }
    }
}

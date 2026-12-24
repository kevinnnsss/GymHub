using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GymHub.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class SessionCompletionAndBookingHistory : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_bookings_session_id_member_id",
                table: "bookings");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "completed_at",
                table: "class_sessions",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_bookings_session_id_member_id",
                table: "bookings",
                columns: new[] { "session_id", "member_id" },
                unique: true,
                filter: "status <> 'Cancelled'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_bookings_session_id_member_id",
                table: "bookings");

            migrationBuilder.DropColumn(
                name: "completed_at",
                table: "class_sessions");

            migrationBuilder.CreateIndex(
                name: "IX_bookings_session_id_member_id",
                table: "bookings",
                columns: new[] { "session_id", "member_id" },
                unique: true);
        }
    }
}

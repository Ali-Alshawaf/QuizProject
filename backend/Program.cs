using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Server.Kestrel.Core;
using Microsoft.Extensions.FileProviders;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using QuizPlatform.API.Data;
using QuizPlatform.API.Services;
using Microsoft.Extensions.Configuration;


var builder = WebApplication.CreateBuilder(args);

// ── Upload size limits (production-safe: 100 MB max) ──────────────────────────
// Prevents 413 / 500 / 502 on large file uploads.
builder.Services.Configure<KestrelServerOptions>(options =>
{
    options.Limits.MaxRequestBodySize = 100 * 1024 * 1024; // 100 MB
    options.Limits.KeepAliveTimeout   = TimeSpan.FromMinutes(12);
    options.Limits.RequestHeadersTimeout = TimeSpan.FromSeconds(30);
});
builder.Services.Configure<FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = 100 * 1024 * 1024; // 100 MB
    options.ValueLengthLimit         = int.MaxValue;
    options.MultipartHeadersLengthLimit = int.MaxValue;
});

// ── Database ──────────────────────────────────────────────────────────────────
// Use DATABASE_URL if available (works in both dev and production),
// otherwise fall back to individual PG* environment variables.
//string connectionString;
//var databaseUrl = Environment.GetEnvironmentVariable("DATABASE_URL");
//if (!string.IsNullOrWhiteSpace(databaseUrl))
//{
//    var uri      = new Uri(databaseUrl);
//    var userInfo = uri.UserInfo.Split(':', 2);
//    var host     = uri.Host;
//    var port     = uri.Port > 0 ? uri.Port : 5432;
//    var database = uri.AbsolutePath.TrimStart('/');
//    var username = Uri.UnescapeDataString(userInfo[0]);
//    var password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : "";
//    connectionString = $"Host={host};Port={port};Database={database};Username={username};Password={password};Trust Server Certificate=true;";
//}
//else
//{
//    var pgHost     = Environment.GetEnvironmentVariable("PGHOST")     ?? "helium";
//    var pgPort     = Environment.GetEnvironmentVariable("PGPORT")     ?? "5432";
//    var pgDb       = Environment.GetEnvironmentVariable("PGDATABASE") ?? "heliumdb";
//    var pgUser     = Environment.GetEnvironmentVariable("PGUSER")     ?? "postgres";
//    var pgPassword = Environment.GetEnvironmentVariable("PGPASSWORD") ?? "password";
//    connectionString = $"Host={pgHost};Port={pgPort};Database={pgDb};Username={pgUser};Password={pgPassword};Trust Server Certificate=true;";
//}

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(
        builder.Configuration.GetConnectionString("Default")
    )
);

// ── JWT Auth ──────────────────────────────────────────────────────────────────
builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(opt => opt.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer           = true,
        ValidateAudience         = true,
        ValidateLifetime         = true,
        ValidateIssuerSigningKey = true,
        ValidIssuer              = builder.Configuration["Jwt:Issuer"],
        ValidAudience            = builder.Configuration["Jwt:Audience"],
        IssuerSigningKey         = new SymmetricSecurityKey(
            Encoding.UTF8.GetBytes(builder.Configuration["Jwt:Key"]!))
    });
builder.Services.AddAuthorization();

// ── Services ──────────────────────────────────────────────────────────────────
builder.Services.AddScoped<IJwtService, JwtService>();
builder.Services.AddHttpClient<IQuizGenerationService, QuizGenerationService>(c =>
    c.Timeout = TimeSpan.FromMinutes(10)); // LLM can be slow
builder.Services.AddHttpClient(); // for DiagnosticsController

// ── CORS ──────────────────────────────────────────────────────────────────────
builder.Services.AddCors(opt =>
{
    opt.AddPolicy("Dev", p => p
        .AllowAnyOrigin()
        .AllowAnyHeader().AllowAnyMethod());
    opt.AddPolicy("Prod", p => p
        .AllowAnyOrigin()
        .AllowAnyHeader().AllowAnyMethod());
});

// ── Swagger ───────────────────────────────────────────────────────────────────
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo { Title = "Quiz Platform API", Version = "v1" });
    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization", Type = SecuritySchemeType.Http,
        Scheme = "bearer", BearerFormat = "JWT", In = ParameterLocation.Header
    });
    c.AddSecurityRequirement(new OpenApiSecurityRequirement {{
        new OpenApiSecurityScheme { Reference = new OpenApiReference
            { Type = ReferenceType.SecurityScheme, Id = "Bearer" }},
        Array.Empty<string>()
    }});
});

builder.Services.AddScoped<PdfImageExtractionService>();
builder.Services.AddControllers();

var app = builder.Build();

// ── Auto-migrate ──────────────────────────────────────────────────────────────
using (var scope = app.Services.CreateScope())
{
    var db  = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var log = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();
    try   { db.Database.Migrate(); log.LogInformation("DB ready."); }
    catch (Exception ex) { log.LogError(ex, "Migration failed: {M}", ex.Message); }
}

// ── Pipeline ──────────────────────────────────────────────────────────────────
if (app.Environment.IsDevelopment())
{
    app.UseDeveloperExceptionPage();
    app.UseSwagger();
    app.UseSwaggerUI();
}

// Serve React frontend static files from wwwroot (index.html, assets, etc.)
app.UseDefaultFiles();
app.UseStaticFiles();

// Serve uploaded files.
// Two paths are registered:
//   /uploads          → backward-compatible (existing images in DB)
//   /api/uploads      → new canonical path; the /api Vite-proxy rule in dev
//                        is proven reliable through the Replit mTLS proxy chain
var uploadsPath = Path.Combine(app.Environment.ContentRootPath, "uploads");
if (!Directory.Exists(uploadsPath))
{
    Directory.CreateDirectory(uploadsPath);
}
var uploadsProvider = new PhysicalFileProvider(uploadsPath);
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = uploadsProvider,
    RequestPath = "/uploads"
});
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = uploadsProvider,
    RequestPath = "/api/uploads"
});

app.UseCors(app.Environment.IsDevelopment() ? "Dev" : "Prod");
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

// SPA fallback: any non-API/non-static route returns index.html
app.MapFallbackToFile("index.html");

app.Run();

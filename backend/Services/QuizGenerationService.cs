using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Net.Http.Headers;
using DocumentFormat.OpenXml.Packaging;
using UglyToad.PdfPig;
using QuizPlatform.API.Data;
using QuizPlatform.API.DTOs;
using QuizPlatform.API.Models;

namespace QuizPlatform.API.Services;

public interface IQuizGenerationService
{
    Task<List<Question>> GenerateFromFileAsync(IFormFile file, int quizId, CancellationToken ct = default);
    Task<List<Question>> GenerateFromTextAsync(string subject, int questionCount, string difficulty, int quizId, CancellationToken ct = default);
    Task<ExtractQuestionResponse> ExtractQuestionAsync(string content, CancellationToken ct = default);
    Task<ExtractQuestionsResponse> ExtractMultipleQuestionsAsync(string content, CancellationToken ct = default);

    // Extract questions and raw text from an uploaded file without saving to the database
    Task<ExtractFileResponse> ExtractFromFileAsync(IFormFile file, CancellationToken ct = default);
}

public class QuizGenerationService : IQuizGenerationService
{
    private readonly HttpClient _http;
    private readonly AppDbContext _db;
    private readonly IConfiguration _config;
    private readonly ILogger<QuizGenerationService> _logger;

    // configuration for Google AI Studio (Generative Language API)
    // BaseUrl: "https://generativelanguage.googleapis.com/v1beta"
    // ApiKey: your Google AI Studio API key
    // Model: e.g. "gemini-2.5-flash-lite"
    private string AiBase => (_config["GoogleAi:BaseUrl"] ?? "https://generativelanguage.googleapis.com/v1beta").TrimEnd('/');
    private string AiApiKey => _config["GoogleAi:ApiKey"] ?? "";
    private string AiModel => _config["GoogleAi:Model"] ?? "gemini-2.5-flash";

    public QuizGenerationService(HttpClient http, AppDbContext db,
        IConfiguration config, ILogger<QuizGenerationService> logger)
    { _http = http; _db = db; _config = config; _logger = logger; }

    // ═══════════════════════════════════════════════════════════
    // Generate from subject text
    // ═══════════════════════════════════════════════════════════
    public async Task<List<Question>> GenerateFromTextAsync(
        string subject, int questionCount, string difficulty, int quizId, CancellationToken ct)
    {
        _logger.LogInformation("=== TEXT GENERATE: subject='{S}' count={C} diff={D} ===",
            subject, questionCount, difficulty);

        await PingAiProviderAsync(ct);

        var prompt = SubjectPrompt(subject, questionCount, difficulty);
        var debugPath = Path.Combine(Path.GetTempPath(), "quiz_debug.txt");

        var questions = new List<Question>();
        for (int attempt = 0; attempt < 3 && questions.Count == 0; attempt++)
        {
            _logger.LogInformation("Text attempt {A}...", attempt + 1);
            var raw = await CallAiAsync(AiModel, prompt, null, false, ct);
            await File.AppendAllTextAsync(debugPath, $"\n=== TEXT ATTEMPT {attempt+1} ===\n{raw}\n", ct);
            _logger.LogInformation("Response preview: {R}", raw[..Math.Min(800, raw.Length)]);
            questions = ParseAndValidate(raw, quizId);
            _logger.LogInformation("Attempt {A}: {N} valid questions", attempt + 1, questions.Count);
        }

        if (questions.Count == 0)
            throw new InvalidOperationException(
                $"Could not generate questions for subject '{subject}'. Debug: {debugPath}");

        await _db.Questions.AddRangeAsync(questions, ct);
        await _db.SaveChangesAsync(ct);
        _logger.LogInformation("Saved {N} questions", questions.Count);
        return questions;
    }

    // ═══════════════════════════════════════════════════════════
    // Generate from file
    // ═══════════════════════════════════════════════════════════
    public async Task<List<Question>> GenerateFromFileAsync(
        IFormFile file, int quizId, CancellationToken ct)
    {
        _logger.LogInformation("=== FILE GENERATE: {F} ({S} bytes) ===", file.FileName, file.Length);

        await PingAiProviderAsync(ct);

        var (rawText, isImage) = await ExtractAsync(file, ct);
        _logger.LogInformation("Extracted {C} chars  isImage={I}", rawText.Length, isImage);
        _logger.LogInformation("Preview: {P}", rawText[..Math.Min(400, rawText.Length)]);

        var textForModel = isImage
            ? await CallAiAsync(AiModel,
                "Extract ALL text from this image exactly as written. Include every question, option, and answer.",
                rawText, true, ct)
            : rawText;

        var debugPath = Path.Combine(Path.GetTempPath(), "quiz_debug.txt");
        await File.WriteAllTextAsync(debugPath, $"=== FILE: {file.FileName} ===\n{textForModel}\n", ct);

        var questions = new List<Question>();
        var prompts = new[] { Prompt1(textForModel), Prompt2(textForModel), Prompt3(textForModel) };

        for (int attempt = 0; attempt < prompts.Length && questions.Count == 0; attempt++)
        {
            _logger.LogInformation("File attempt {A}...", attempt + 1);
            var raw = await CallAiAsync(AiModel, prompts[attempt], null, false, ct);
            await File.AppendAllTextAsync(debugPath, $"\n=== ATTEMPT {attempt+1} ===\n{raw}\n", ct);
            _logger.LogInformation("Response preview: {R}", raw[..Math.Min(800, raw.Length)]);
            questions = ParseAndValidate(raw, quizId);
            _logger.LogInformation("Attempt {A}: {N} valid questions", attempt + 1, questions.Count);
        }

        if (questions.Count == 0)
            throw new InvalidOperationException(
                $"No valid questions extracted. Debug file: {debugPath}");

        await _db.Questions.AddRangeAsync(questions, ct);
        await _db.SaveChangesAsync(ct);
        return questions;
    }

    // ═══════════════════════════════════════════════════════════
    // Extract single question from content
    // ═══════════════════════════════════════════════════════════
    public async Task<ExtractQuestionResponse> ExtractQuestionAsync(
        string content, CancellationToken ct)
    {
        _logger.LogInformation("=== EXTRACT QUESTION FROM CONTENT ===");

        if (string.IsNullOrWhiteSpace(content))
            throw new ArgumentException("Content cannot be empty.");

        await PingAiProviderAsync(ct);

        var prompt = $$"""
You are an expert quiz creator. Extract ONE single multiple-choice question from the provided content.

The question MUST be:
1. Clear and well-defined
2. Have exactly 4 options (A), (B), (C), (D)
3. Have a correct answer that matches one of the options exactly
4. Have a brief explanation

CONTENT:
{{content}}

Return ONLY valid JSON in this exact format (no markdown, no extra text):
{
  "QuestionText": "The question here?",
  "Options": ["A) Option one", "B) Option two", "C) Option three", "D) Option four"],
  "CorrectAnswer": "A) Option one",
  "Explanation": "Brief explanation of why this is correct."
}
""";

var raw = await CallAiAsync(AiModel, prompt, null, false, ct);
        _logger.LogInformation("Response: {R}", raw[..Math.Min(400, raw.Length)]);

        var question = ParseSingleQuestion(raw);
        if (question == null)
            throw new InvalidOperationException("Failed to extract a valid question from the content.");

        return new ExtractQuestionResponse(
            question.QuestionText!,
            question.Options!,
            question.CorrectAnswer!,
            question.Explanation!);
    }

    // ═══════════════════════════════════════════════════════════
    // Extract multiple questions from content
    // ═══════════════════════════════════════════════════════════
    public async Task<ExtractQuestionsResponse> ExtractMultipleQuestionsAsync(
        string content, CancellationToken ct)
    {
        _logger.LogInformation("=== EXTRACT MULTIPLE QUESTIONS FROM CONTENT ===");

        if (string.IsNullOrWhiteSpace(content))
            throw new ArgumentException("Content cannot be empty.");

        await PingAiProviderAsync(ct);

        var prompt = $$"""
You are an expert quiz creator. Extract ALL multiple-choice questions from the provided content.

For each question:
1. The question must be clear and well-defined
2. There must be exactly 4 options (A), (B), (C), (D)
3. The correct answer must match one of the options exactly
4. Include a brief explanation

CONTENT:
{{content}}

Return ONLY valid JSON in this exact format (no markdown, no extra text):
[
  {
    "QuestionText": "The first question?",
    "Options": ["A) Option one", "B) Option two", "C) Option three", "D) Option four"],
    "CorrectAnswer": "A) Option one",
    "Explanation": "Brief explanation."
  },
  {
    "QuestionText": "The second question?",
    "Options": ["A) Option one", "B) Option two", "C) Option three", "D) Option four"],
    "CorrectAnswer": "B) Option two",
    "Explanation": "Another brief explanation."
  }
]

If there is only ONE question, return an array with one object. If there are multiple, return them all.
""";

        var raw = await CallAiAsync(AiModel, prompt, null, false, ct);
        _logger.LogInformation("Response preview: {R}", raw[..Math.Min(400, raw.Length)]);

        var questions = ParseMultipleQuestions(raw);
        if (questions.Count == 0)
            throw new InvalidOperationException("Failed to extract any valid questions from the content.");

        return new ExtractQuestionsResponse(
            questions.Select(q => new ExtractedQuestion(
                q.QuestionText!,
                q.Options!,
                q.CorrectAnswer!,
                q.Explanation!)).ToList());
    }

    // ═══════════════════════════════════════════════════════════════════
    // Extract questions (and text) from an uploaded file/image without saving
    // ═══════════════════════════════════════════════════════════════════
    public async Task<ExtractFileResponse> ExtractFromFileAsync(
        IFormFile file, CancellationToken ct)
    {
        if (file is null || file.Length == 0)
            throw new ArgumentException("File must be provided.");

        _logger.LogInformation("=== FILE EXTRACT PREVIEW: {F} ({S} bytes) ===", file.FileName, file.Length);

        await PingAiProviderAsync(ct);

        var (rawText, isImage) = await ExtractAsync(file, ct);
        _logger.LogInformation("Extracted {C} chars  isImage={I}", rawText.Length, isImage);
        _logger.LogInformation("Preview: {P}", rawText[..Math.Min(400, rawText.Length)]);

        var userText = isImage ? null : rawText;

        var textForModel = isImage
            ? await CallAiAsync(AiModel,
                "Extract ALL text from this image exactly as written. Include every question, option, and answer.",
                rawText, true, ct)
            : rawText;

        var debugPath = Path.Combine(Path.GetTempPath(), "quiz_debug.txt");
        await File.WriteAllTextAsync(debugPath, $"=== PREVIEW FILE: {file.FileName} ===\n{textForModel}\n", ct);

        List<RawQuestion> questions = new();
        var prompts = new[] { Prompt1(textForModel), Prompt2(textForModel), Prompt3(textForModel) };

        for (int attempt = 0; attempt < prompts.Length && questions.Count == 0; attempt++)
        {
            _logger.LogInformation("Preview attempt {A}...", attempt + 1);
            var raw = await CallAiAsync(AiModel, prompts[attempt], null, false, ct);
            await File.AppendAllTextAsync(debugPath, $"\n=== ATTEMPT {attempt+1} ===\n{raw}\n", ct);
            _logger.LogInformation("Response preview: {R}", raw[..Math.Min(800, raw.Length)]);
            questions = ParseMultipleQuestions(raw);
            _logger.LogInformation("Attempt {A}: {N} valid questions", attempt + 1, questions.Count);
        }

        if (questions.Count == 0)
            throw new InvalidOperationException(
                $"No valid questions extracted from file. Debug file: {debugPath}");

        return new ExtractFileResponse(
            userText,
            questions.Select(q => new ExtractedQuestion(
                q.QuestionText!, q.Options!, q.CorrectAnswer!, q.Explanation!)).ToList());
    }

    // ═══════════════════════════════════════════════════════════
    // AI provider ping (Google AI Studio)
    // ═══════════════════════════════════════════════════════════
    private async Task PingAiProviderAsync(CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(AiApiKey))
            throw new InvalidOperationException("API key is missing in configuration.");

        // Correct URL: https://generativelanguage.googleapis.com/v1beta/models?key=...
        var url = $"{AiBase}/models?key={AiApiKey}";

        try
        {
            var resp = await _http.GetAsync(url, ct);
            if (!resp.IsSuccessStatusCode)
            {
                var errorBody = await resp.Content.ReadAsStringAsync(ct);
                _logger.LogError("AI Ping Failed. Status: {Status}, Body: {Body}", resp.StatusCode, errorBody);
                throw new InvalidOperationException($"AI provider connection failed (404/401). Check BaseUrl and ApiKey.");
            }
        }
        catch (HttpRequestException ex)
        {
            throw new InvalidOperationException($"Network error connecting to AI: {ex.Message}");
        }
    }

    // send prompt to AI provider (Google AI Studio - Generative Language API)
    private async Task<string> CallAiAsync(string model, string prompt, string? imageBase64, bool isImage, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(AiApiKey))
            throw new InvalidOperationException("API Key is missing. Check your appsettings.json.");

        // 1. 2026 Model Mapping: gemini-1.5-flash is often 404 on Free Tier now.
        // We map it to the stable 2026 workhorse: gemini-2.5-flash
        string targetModel = model;
        if (targetModel.Contains("1.5"))
        {
            targetModel = "gemini-2.5-flash";
            _logger.LogInformation("Redirecting legacy model {Old} to {New}", model, targetModel);
        }

        // 2. Build the URL (v1beta is still the most feature-rich for Free Tier)
        var baseUrl = AiBase.TrimEnd('/');
        var url = $"{baseUrl}/models/{targetModel}:generateContent?key={AiApiKey}";

        // 3. Construct the Multimodal Payload
        var parts = new List<object> { new { text = prompt } };

        if (isImage && !string.IsNullOrEmpty(imageBase64))
        {
            parts.Add(new
            {
                inline_data = new
                {
                    mime_type = "image/jpeg", // Standard for most extractions
                    data = imageBase64
                }
            });
        }

        var payload = new
        {
            contents = new[] {
            new {
                role = "user",
                parts = parts.ToArray()
            }
        },
            generationConfig = new
            {
                temperature = 0.1,   // Low temperature for accurate quiz data
                maxOutputTokens = 16384,
                topP = 0.95,
                responseMimeType = "application/json" // NEW: Forces the model to only output valid JSON
            }
        };

        // 4. Send the Request
        try
        {
            using var response = await _http.PostAsJsonAsync(url, payload, ct);
            var responseBody = await response.Content.ReadAsStringAsync(ct);

            if (!response.IsSuccessStatusCode)
            {
                _logger.LogError("Google AI Error ({Status}): {Body}", response.StatusCode, responseBody);

                if (response.StatusCode == System.Net.HttpStatusCode.NotFound)
                    throw new InvalidOperationException($"Model '{targetModel}' not found. Try 'gemini-3-flash-preview' in appsettings.");

                throw new InvalidOperationException($"AI Provider Error: {response.StatusCode}");
            }

            // 5. Parse the Response
            using var doc = JsonDocument.Parse(responseBody);
            var text = doc.RootElement
                .GetProperty("candidates")[0]
                .GetProperty("content")
                .GetProperty("parts")[0]
                .GetProperty("text")
                .GetString();

            return text ?? "";
        }
        catch (HttpRequestException ex)
        {
            _logger.LogError(ex, "Network error reaching Google AI from Saudi region.");
            throw new InvalidOperationException("Could not connect to AI service. Check internet or ISP restrictions.");
        }
    }

    // ═══════════════════════════════════════════════════════════
    // File extraction
    // ═══════════════════════════════════════════════════════════
    private static async Task<(string text, bool isImage)> ExtractAsync(IFormFile file, CancellationToken ct)
    {
        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        await using var s = file.OpenReadStream();
        return ext switch
        {
            ".txt"  => (await new StreamReader(s).ReadToEndAsync(ct), false),
            ".pdf"  => (ReadPdf(s), false),
            ".docx" => (ReadDocx(s), false),
            ".png" or ".jpg" or ".jpeg" or ".webp" => (await ToBase64(s, ct), true),
            _ => throw new NotSupportedException($"File type '{ext}' is not supported.")
        };
    }

    private static string ReadPdf(Stream s)
    {
        using var pdf = PdfDocument.Open(s);
        var sb = new StringBuilder();
        foreach (var p in pdf.GetPages()) sb.AppendLine(p.Text);
        return sb.ToString().Trim();
    }

    private static string ReadDocx(Stream s)
    {
        using var doc = WordprocessingDocument.Open(s, false);
        return doc.MainDocumentPart?.Document.Body?.InnerText?.Trim() ?? "";
    }

    private static async Task<string> ToBase64(Stream s, CancellationToken ct)
    {
        using var ms = new MemoryStream();
        await s.CopyToAsync(ms, ct);
        return Convert.ToBase64String(ms.ToArray());
    }

    // ═══════════════════════════════════════════════════════════
    // Prompts
    // ═══════════════════════════════════════════════════════════

    private static string SubjectPrompt(string subject, int count, string difficulty) => $$"""
You are a quiz generator. Generate exactly {{count}} multiple-choice quiz questions about: {{subject}}.

Difficulty level: {{difficulty}}
- easy: basic recall
- medium: understanding and application
- hard: analysis and tricky distinctions

Your output MUST be ONLY a valid JSON array. No markdown. No prose. No explanations outside JSON.

Each item in the array must follow this exact structure:
{
  "QuestionText": "A clear question?",
  "Options": [
    "A) option one",
    "B) option two",
    "C) option three",
    "D) option four"
  ],
  "CorrectAnswer": "A) option one",
  "Explanation": "One sentence explaining why the correct answer is correct."
}

Rules:
- Generate exactly {{count}} questions.
- Options must start with A) B) C) D).
- CorrectAnswer must match one of the Options exactly.
- Wrong answers must be plausible but incorrect.
- All questions must be relevant to: {{subject}}.

Output ONLY the JSON array. Begin with [ and end with ].
""";


    private static string Prompt1(string text) => $$"""
You are a JSON API. Output ONLY a JSON array. No prose. No markdown.

Extract ALL quiz questions from the provided text. For every quiz question found, output one JSON object:
{
  "QuestionText": "the full question?",
  "Options": ["A) option", "B) option", "C) option", "D) option"],
  "CorrectAnswer": "A) option",
  "Explanation": "Why this answer is correct."
}

Rules:
- Options: exactly 4 strings, each starting with A) B) C) D)
- CorrectAnswer: copied exactly from one of the Options
- Start response with [ and end with ]

TEXT:
{{text}}
""";


    private static string Prompt2(string text) => $$"""
Output only a JSON array. Example:
[{"QuestionText":"What is 2+2?","Options":["A) 3","B) 4","C) 5","D) 6"],"CorrectAnswer":"B) 4","Explanation":"2+2=4."}]

Extract ALL questions from the text and convert every one to this format.
If options are missing, invent 3 wrong answers.
CorrectAnswer must match an Options string exactly.
No text outside the array.

TEXT: {{text}}
""";


    private static string Prompt3(string text) => $$"""
Output valid JSON array only. Begin with [
Extract ALL questions from the text.
Each item: {"QuestionText":"...","Options":["A) ...","B) ...","C) ...","D) ..."],"CorrectAnswer":"A) ...","Explanation":"..."}

TEXT: {{text}}
""";


    // ═══════════════════════════════════════════════════════════
    // Parse & Validate
    // ═══════════════════════════════════════════════════════════
    private List<Question> ParseAndValidate(string raw, int quizId)
    {
        var json = StripToArray(raw);
        if (string.IsNullOrWhiteSpace(json)) { _logger.LogWarning("No JSON array found"); return new List<Question>(); }

        List<RawQuestion> items;
        try
        {
            items = JsonSerializer.Deserialize<List<RawQuestion>>(json,
                new JsonSerializerOptions { PropertyNameCaseInsensitive = true }) ?? [];
        }
        catch (JsonException ex)
        {
            _logger.LogError("JSON parse error: {E}", ex.Message);
            return new List<Question>();
        }

        var valid = new List<Question>();
        foreach (var (item, idx) in items.Select((x, i) => (x, i)))
        {
            var q      = AutoFix(item);
            var issues = GetIssues(q);

            if (issues.Count > 0)
            {
                _logger.LogWarning("Q{I} SKIP [{Issues}]", idx, string.Join("|", issues));
                continue;
            }

            valid.Add(new Question
            {
                QuizId        = quizId,
                QuestionText  = q.QuestionText!.Trim(),
                OptionsJson   = JsonSerializer.Serialize(q.Options),
                CorrectAnswer = q.CorrectAnswer!.Trim(),
                Explanation   = (q.Explanation ?? "See correct answer.").Trim(),
                OrderIndex    = valid.Count
            });
        }
        return valid;
    }

    private RawQuestion? ParseSingleQuestion(string raw)
    {
        var json = raw.Trim();
        if (json.StartsWith("```"))
        {
            var nl = json.IndexOf('\n');
            var end = json.LastIndexOf("```");
            if (nl >= 0 && end > nl) json = json[(nl + 1)..end].Trim();
        }

        try
        {
            var item = JsonSerializer.Deserialize<RawQuestion>(json,
                new JsonSerializerOptions { PropertyNameCaseInsensitive = true });

            if (item == null) return null;

            var q = AutoFix(item);
            var issues = GetIssues(q);
            if (issues.Count > 0)
            {
                _logger.LogWarning("Single question validation issues: {Issues}", string.Join("|", issues));
                return null;
            }

            return q;
        }
        catch (JsonException ex)
        {
            _logger.LogError("JSON parse error: {E}", ex.Message);
            return null;
        }
    }

    private List<RawQuestion> ParseMultipleQuestions(string raw)
    {
        var json = StripToArray(raw);
        if (string.IsNullOrWhiteSpace(json)) { _logger.LogWarning("No JSON array found for multiple questions"); return new List<RawQuestion>(); }

        List<RawQuestion> items;
        try
        {
            items = JsonSerializer.Deserialize<List<RawQuestion>>(json,
                new JsonSerializerOptions { PropertyNameCaseInsensitive = true }) ?? new();
        }
        catch (JsonException ex)
        {
            _logger.LogError("JSON parse error for multiple questions: {E}", ex.Message);
            return new();
        }

        var valid = new List<RawQuestion>();
        foreach (var (item, idx) in items.Select((x, i) => (x, i)))
        {
            var q = AutoFix(item);
            var issues = GetIssues(q);
            if (issues.Count > 0)
            {
                _logger.LogWarning("Q{I} SKIP [{Issues}]", idx, string.Join("|", issues));
                continue;
            }
            valid.Add(q);
        }
        return valid;
    }

    private static string StripToArray(string raw)
    {
        var s = raw.Trim();
        if (s.StartsWith("```"))
        {
            var nl  = s.IndexOf('\n');
            var end = s.LastIndexOf("```");
            if (nl >= 0 && end > nl) s = s[(nl + 1)..end].Trim();
        }
        var a = s.IndexOf('['); var b = s.LastIndexOf(']');
        return a >= 0 && b > a ? s[a..(b + 1)] : s;
    }

    private static RawQuestion AutoFix(RawQuestion q)
    {
        var opts = q.Options ?? [];

        // Add A) B) C) D) prefixes if missing
        if (opts.Count == 4 && opts.All(o => o.Length < 3 || o[1] != ')'))
        {
            string[] pfx = ["A) ", "B) ", "C) ", "D) "];
            opts = opts.Select((o, i) => pfx[i] + o.TrimStart()).ToList();
        }

        var ca = q.CorrectAnswer?.Trim();

        // Fix: "B" or "B)" → full option string
        if (ca != null && opts.Count == 4 && !opts.Contains(ca))
        {
            var letter = ca.TrimEnd(')').ToUpperInvariant();
            var match  = opts.FirstOrDefault(o => o.Length >= 2 &&
                o[0].ToString().ToUpperInvariant() == letter && o[1] == ')');
            if (match != null) ca = match;
        }

        // Fix: bare text "Paris" → "B) Paris"
        if (ca != null && opts.Count == 4 && !opts.Contains(ca))
        {
            var match = opts.FirstOrDefault(o => o.Length > 3 &&
                o[2..].Trim().Equals(ca, StringComparison.OrdinalIgnoreCase));
            if (match != null) ca = match;
        }

        return q with { Options = opts, CorrectAnswer = ca };
    }

    private static List<string> GetIssues(RawQuestion q)
    {
        var i = new List<string>();
        if (string.IsNullOrWhiteSpace(q.QuestionText))         i.Add("QuestionText empty");
        if (q.Options is not { Count: 4 })                     i.Add($"Options={q.Options?.Count ?? 0}");
        if (q.Options?.Any(string.IsNullOrWhiteSpace) == true) i.Add("empty option");
        if (string.IsNullOrWhiteSpace(q.CorrectAnswer))        i.Add("CorrectAnswer empty");
        else if (q.Options?.Contains(q.CorrectAnswer) == false) i.Add($"CorrectAnswer not in Options");
        return i;
    }

    private record RawQuestion(
        [property: JsonPropertyName("QuestionText")]  string? QuestionText,
        [property: JsonPropertyName("Options")]       List<string>? Options,
        [property: JsonPropertyName("CorrectAnswer")] string? CorrectAnswer,
        [property: JsonPropertyName("Explanation")]   string? Explanation);
}

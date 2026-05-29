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
    Task<List<Question>> GenerateStepReadingPassagesAsync(int questionCount, string difficulty, int quizId, CancellationToken ct = default);
    Task<ExtractQuestionResponse> ExtractQuestionAsync(string content, CancellationToken ct = default);
    Task<ExtractQuestionsResponse> ExtractMultipleQuestionsAsync(string content, CancellationToken ct = default);
    Task<ExtractFileResponse> ExtractFromFileAsync(IFormFile file, CancellationToken ct = default);
}

public class QuizGenerationService : IQuizGenerationService
{
    private readonly HttpClient _http;
    private readonly AppDbContext _db;
    private readonly IConfiguration _config;
    private readonly ILogger<QuizGenerationService> _logger;

    private string AiBase => (_config["GoogleAi:BaseUrl"] ?? "https://generativelanguage.googleapis.com/v1beta").TrimEnd('/');
    private string AiApiKey {
        get {
            var fromConfig = _config["GoogleAi:ApiKey"];
            if (!string.IsNullOrWhiteSpace(fromConfig)) return fromConfig;
            return Environment.GetEnvironmentVariable("GOOGLE_API_KEY") ?? "";
        }
    }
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

        EnsureApiKey();

        var prompt = SubjectPrompt(subject, questionCount, difficulty);
        var debugPath = Path.Combine(Path.GetTempPath(), "quiz_debug.txt");

        var questions = new List<Question>();
        Exception? lastAiError = null;
        for (int attempt = 0; attempt < 3 && questions.Count == 0; attempt++)
        {
            _logger.LogInformation("Text attempt {A}...", attempt + 1);
            try
            {
                var raw = await CallAiWithRetryAsync(AiModel, prompt, null, false, ct);
                await File.AppendAllTextAsync(debugPath, $"\n=== TEXT ATTEMPT {attempt+1} ===\n{raw}\n", ct);
                _logger.LogInformation("Response preview: {R}", raw[..Math.Min(800, raw.Length)]);
                questions = ParseAndValidate(raw, quizId);
                _logger.LogInformation("Attempt {A}: {N} valid questions", attempt + 1, questions.Count);
            }
            catch (Exception ex)
            {
                _logger.LogWarning("Text attempt {A} failed: {E}", attempt + 1, ex.Message);
                lastAiError = ex;
                if (IsRateLimitError(ex)) break;
            }
        }

        if (questions.Count == 0)
        {
            if (lastAiError != null && IsRateLimitError(lastAiError))
                throw new InvalidOperationException(
                    "The AI service has reached its request limit for today. " +
                    "Please wait a few hours and try again, or contact support to upgrade your AI quota.");

            throw new InvalidOperationException(
                $"Could not generate questions for the topic '{subject}'. Please try rephrasing the subject or choose a different topic.");
        }

        await _db.Questions.AddRangeAsync(questions, ct);
        await _db.SaveChangesAsync(ct);
        _logger.LogInformation("Saved {N} questions", questions.Count);
        return questions;
    }

    // ═══════════════════════════════════════════════════════════
    // STEP Reading — multi-domain passage generation
    //   Returns unsaved Question objects (caller adds to DB).
    //   Each question carries PassageText, PassageGroupId, TopicDomain.
    // ═══════════════════════════════════════════════════════════

    private static readonly string[] ReadingDomains =
    [
        "Space & Astronomy",
        "Biology & Health",
        "Education",
        "Technology & AI",
        "Environment & Nature",
        "Business & Economy",
        "Daily Life & Society",
        "Psychology",
        "History & Culture",
    ];

    public async Task<List<Question>> GenerateStepReadingPassagesAsync(
        int questionCount, string difficulty, int quizId, CancellationToken ct)
    {
        _logger.LogInformation("=== STEP READING: count={C} diff={D} quizId={Q} ===",
            questionCount, difficulty, quizId);

        EnsureApiKey();

        // Decide how many passages to create (1-5), targeting ~5 questions each
        int passageCount = Math.Max(1, Math.Min(5, (questionCount - 1) / 5 + 1));
        int baseQpp     = questionCount / passageCount;           // questions-per-passage (base)
        int remainder   = questionCount - baseQpp * passageCount; // extra for last passage

        // Pick distinct domains at random
        var shuffled = ReadingDomains.OrderBy(_ => Guid.NewGuid()).Take(passageCount).ToList();

        _logger.LogInformation("STEP READING: {P} passages, domains: {D}",
            passageCount, string.Join(", ", shuffled));

        var allQuestions = new List<Question>();
        bool rateLimited  = false;

        for (int i = 0; i < shuffled.Count && !rateLimited; i++)
        {
            var domain = shuffled[i];
            int qpp    = baseQpp + (i == passageCount - 1 ? remainder : 0);
            var pgId   = $"pg-{quizId}-{i}";

            _logger.LogInformation("STEP READING passage {I}: domain='{D}' questions={Q}", i, domain, qpp);

            List<Question> passageQuestions = [];
            Exception? lastErr = null;

            for (int attempt = 0; attempt < 3 && passageQuestions.Count == 0; attempt++)
            {
                try
                {
                    var prompt = BuildPassagePrompt(domain, qpp, difficulty);
                    var raw    = await CallAiWithRetryAsync(AiModel, prompt, null, false, ct);
                    _logger.LogInformation("Passage {I} attempt {A} raw preview: {R}",
                        i, attempt + 1, raw[..Math.Min(400, raw.Length)]);
                    passageQuestions = ParsePassageBlock(raw, quizId, domain, pgId, difficulty);
                    _logger.LogInformation("Passage {I} attempt {A}: {N} valid questions",
                        i, attempt + 1, passageQuestions.Count);
                }
                catch (Exception ex)
                {
                    _logger.LogWarning("Passage {I} attempt {A} failed: {E}", i, attempt + 1, ex.Message);
                    lastErr = ex;
                    if (IsRateLimitError(ex)) { rateLimited = true; break; }
                }
            }

            allQuestions.AddRange(passageQuestions);

            if (passageQuestions.Count == 0)
                _logger.LogWarning("STEP READING: passage {I} ({D}) produced 0 questions", i, domain);
        }

        if (allQuestions.Count == 0)
        {
            throw new InvalidOperationException(
                "Unable to generate STEP reading passages at the moment. Please try again.");
        }

        _logger.LogInformation("STEP READING: total {N} questions across {P} passage(s)",
            allQuestions.Count, passageCount);

        return allQuestions; // caller is responsible for AddRangeAsync + SaveChangesAsync
    }

    private static string BuildPassagePrompt(string domain, int questionCount, string difficulty) => $$"""
You are a STEP English exam generator. Your task is to generate one reading passage and {{questionCount}} comprehension questions.

Topic domain: {{domain}}

Passage requirements:
- 130–200 words, coherent, factually accurate, and engaging
- Clearly related to the domain "{{domain}}"
- {{difficulty}} difficulty level (word choice and sentence complexity)
- Written in formal academic English suitable for a standardized English exam
- Must be entirely self-contained (students can answer all questions from it alone)

Question requirements:
- All {{questionCount}} questions must be based ONLY on the passage content
- Cover different skills: main idea, detail retrieval, vocabulary in context, and inference
- Exactly 4 options each (A) B) C) D))
- CorrectAnswer must match one Option string exactly (e.g. "A) The brain")
- All options must be similar in length
- Include a brief explanation

Return ONLY valid JSON in exactly this format — no prose, no markdown:
{
  "topic_domain": "{{domain}}",
  "topic_subcategory": "a specific subtopic within {{domain}}",
  "passage": "The full passage text here...",
  "questions": [
    {
      "QuestionText": "According to the passage, what does...",
      "Options": ["A) option one", "B) option two", "C) option three", "D) option four"],
      "CorrectAnswer": "A) option one",
      "Explanation": "The passage states..."
    }
  ]
}
""";

    private List<Question> ParsePassageBlock(
        string raw, int quizId, string domain, string passageGroupId, string difficulty)
    {
        var json = raw.Trim();
        if (json.StartsWith("```"))
        {
            var nl  = json.IndexOf('\n');
            var end = json.LastIndexOf("```");
            if (nl >= 0 && end > nl) json = json[(nl + 1)..end].Trim();
        }

        RawPassageBlock? block = null;
        var opts = new JsonSerializerOptions { PropertyNameCaseInsensitive = true };

        // Try as plain JSON object first
        var objStart = json.IndexOf('{');
        if (objStart >= 0)
        {
            try { block = JsonSerializer.Deserialize<RawPassageBlock>(json[objStart..], opts); }
            catch { /* fall through to array parse */ }
        }

        // Some models wrap the object in an array
        if (block == null || string.IsNullOrWhiteSpace(block.Passage))
        {
            var arrStart = json.IndexOf('[');
            var arrEnd   = json.LastIndexOf(']');
            if (arrStart >= 0 && arrEnd > arrStart)
            {
                try
                {
                    var list = JsonSerializer.Deserialize<List<RawPassageBlock>>(
                        json[arrStart..(arrEnd + 1)], opts);
                    block = list?.FirstOrDefault(b => !string.IsNullOrWhiteSpace(b.Passage));
                }
                catch { /* ignore */ }
            }
        }

        if (block == null || string.IsNullOrWhiteSpace(block.Passage) ||
            block.Questions == null || block.Questions.Count == 0)
        {
            _logger.LogWarning("ParsePassageBlock: no valid block found for domain={D}", domain);
            return [];
        }

        var passageText   = block.Passage.Trim();
        var resolvedDomain = (!string.IsNullOrWhiteSpace(block.TopicDomain)
            ? block.TopicDomain : domain).Trim();
        var topicLabel    = !string.IsNullOrWhiteSpace(block.TopicSubcategory)
            ? $"{resolvedDomain} – {block.TopicSubcategory.Trim()}"
            : resolvedDomain;

        var valid = new List<Question>();
        foreach (var (item, idx) in block.Questions.Select((x, i) => (x, i)))
        {
            var q      = AutoFix(item);
            var issues = GetIssues(q);
            if (issues.Count > 0)
            {
                _logger.LogWarning("Passage Q{I} skip [{Issues}]", idx, string.Join("|", issues));
                continue;
            }

            // Shuffle options (same logic as ParseAndValidate)
            var shuffledOptions = q.Options!.OrderBy(_ => Guid.NewGuid()).ToList();
            var correctIndex    = shuffledOptions.IndexOf(q.CorrectAnswer!);
            var newCorrect      = shuffledOptions[correctIndex];
            string[] pfx        = ["A) ", "B) ", "C) ", "D) "];
            shuffledOptions     = shuffledOptions.Select((opt, i) => pfx[i] + opt[3..]).ToList();
            newCorrect          = pfx[correctIndex] + newCorrect[3..];

            valid.Add(new Question
            {
                QuizId          = quizId,
                QuestionText    = q.QuestionText!.Trim(),
                OptionsJson     = JsonSerializer.Serialize(shuffledOptions),
                CorrectAnswer   = newCorrect.Trim(),
                Explanation     = (q.Explanation ?? "See correct answer.").Trim(),
                OrderIndex      = valid.Count,
                Topic           = topicLabel,
                SectionReference  = "",
                CertificationName = "",
                SourceName        = "",
                Difficulty        = difficulty,
                PassageText       = passageText,
                PassageGroupId    = passageGroupId,
                TopicDomain       = resolvedDomain,
            });
        }

        return valid;
    }

    // ═══════════════════════════════════════════════════════════
    // Generate from file  (chunked — processes entire document)
    // ═══════════════════════════════════════════════════════════
    public async Task<List<Question>> GenerateFromFileAsync(
        IFormFile file, int quizId, CancellationToken ct)
    {
        _logger.LogInformation("=== FILE GENERATE: {F} ({S} bytes) ===", file.FileName, file.Length);

        EnsureApiKey();

        var (rawText, isImage) = await ExtractAsync(file, ct);
        _logger.LogInformation("Extracted {C} chars  isImage={I}", rawText.Length, isImage);

        // Images: run a single OCR pass first, then treat the result as text
        var fullText = isImage
            ? await CallAiWithRetryAsync(AiModel,
                "Extract ALL text from this image exactly as written. Include every question, option, and answer.",
                rawText, true, ct)
            : rawText;

        var debugPath = Path.Combine(Path.GetTempPath(), "quiz_debug.txt");
        await File.WriteAllTextAsync(debugPath, $"=== FILE: {file.FileName} ===\n{fullText[..Math.Min(2000, fullText.Length)]}\n…\n", ct);

        var chunks = SplitIntoChunks(fullText);
        _logger.LogInformation("Split into {N} chunk(s) (total {T} chars)", chunks.Count, fullText.Length);

        var allQuestions = new List<Question>();
        Exception? lastAiError = null;

        for (int ci = 0; ci < chunks.Count; ci++)
        {
            if (ct.IsCancellationRequested) break;

            var chunk = chunks[ci];
            _logger.LogInformation("Chunk {I}/{N}: {C} chars", ci + 1, chunks.Count, chunk.Length);

            var chunkQuestions = new List<Question>();
            var prompts = new[] { Prompt1(chunk), Prompt2(chunk), Prompt3(chunk) };

            for (int attempt = 0; attempt < prompts.Length && chunkQuestions.Count == 0; attempt++)
            {
                _logger.LogInformation("Chunk {I} attempt {A}...", ci + 1, attempt + 1);
                try
                {
                    var raw = await CallAiWithRetryAsync(AiModel, prompts[attempt], null, false, ct);
                    await File.AppendAllTextAsync(debugPath,
                        $"\n=== CHUNK {ci+1}/{chunks.Count} ATT {attempt+1} ===\n{raw}\n", ct);
                    chunkQuestions = ParseAndValidate(raw, quizId);
                    _logger.LogInformation("Chunk {I} attempt {A}: {Q} valid questions",
                        ci + 1, attempt + 1, chunkQuestions.Count);
                }
                catch (Exception ex)
                {
                    _logger.LogWarning("Chunk {I} attempt {A} failed: {E}", ci + 1, attempt + 1, ex.Message);
                    lastAiError = ex;
                    // Rate-limit is a hard stop — retrying other prompts won't help
                    if (IsRateLimitError(ex)) break;
                }
            }

            // Re-offset OrderIndex so it is sequential across all chunks
            var baseIdx = allQuestions.Count;
            foreach (var q in chunkQuestions) q.OrderIndex += baseIdx;
            allQuestions.AddRange(chunkQuestions);

            // If we're fully rate-limited, stop processing more chunks immediately
            if (allQuestions.Count == 0 && lastAiError != null && IsRateLimitError(lastAiError)) break;
        }

        allQuestions = DeduplicateQuestions(allQuestions);

        if (allQuestions.Count == 0)
        {
            if (lastAiError != null && IsRateLimitError(lastAiError))
                throw new InvalidOperationException(
                    "The AI service has reached its request limit for today. " +
                    "Please wait a few hours and try again, or contact support to upgrade your AI quota.");

            throw new InvalidOperationException(
                "We could not detect any valid questions in this file. " +
                "Please check that the file contains clearly formatted multiple-choice questions and try again.");
        }

        await _db.Questions.AddRangeAsync(allQuestions, ct);
        await _db.SaveChangesAsync(ct);
        _logger.LogInformation("Saved {N} total questions from {C} chunk(s)", allQuestions.Count, chunks.Count);
        return allQuestions;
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

        EnsureApiKey();

        var prompt = $$"""
You are an expert quiz creator. Extract ONE single multiple-choice question from the provided content.

The question MUST be:
1. Clear and well-defined
2. Have exactly 4 options (A), (B), (C), (D)
3. Have a correct answer that matches one of the options exactly
4. Have a brief explanation
5. IMPORTANT: Make all four options similar in length; do not make the correct answer significantly longer than the others.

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

        var raw = await CallAiWithRetryAsync(AiModel, prompt, null, false, ct);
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

        EnsureApiKey();

        var prompt = $$"""
You are an expert quiz creator. Extract ALL multiple-choice questions from the provided content.

For each question:
1. The question must be clear and well-defined
2. There must be exactly 4 options (A), (B), (C), (D)
3. The correct answer must match one of the options exactly
4. Include a brief explanation
5. IMPORTANT: Make all four options similar in length; avoid making the correct answer significantly longer than the incorrect ones.

CONTENT:
{{content}}

Return ONLY valid JSON in this exact format (no markdown, no extra text):
[
  {
    "QuestionText": "The first question?",
    "Options": ["A) Option one", "B) Option two", "C) Option three", "D) Option four"],
    "CorrectAnswer": "A) Option one",
    "Explanation": "Brief explanation."
  }
]

If there is only ONE question, return an array with one object. If there are multiple, return them all.
""";

        var raw = await CallAiWithRetryAsync(AiModel, prompt, null, false, ct);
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
    // Extract questions (and text) from an uploaded file without saving
    // (chunked — processes entire document)
    // ═══════════════════════════════════════════════════════════════════
    public async Task<ExtractFileResponse> ExtractFromFileAsync(
        IFormFile file, CancellationToken ct)
    {
        if (file is null || file.Length == 0)
            throw new ArgumentException("File must be provided.");

        _logger.LogInformation("=== FILE EXTRACT PREVIEW: {F} ({S} bytes) ===", file.FileName, file.Length);

        EnsureApiKey();

        var (rawText, isImage) = await ExtractAsync(file, ct);
        _logger.LogInformation("Extracted {C} chars  isImage={I}", rawText.Length, isImage);

        var userText = isImage ? null : rawText;

        var fullText = isImage
            ? await CallAiWithRetryAsync(AiModel,
                "Extract ALL text from this image exactly as written. Include every question, option, and answer.",
                rawText, true, ct)
            : rawText;

        var debugPath = Path.Combine(Path.GetTempPath(), "quiz_debug.txt");
        await File.WriteAllTextAsync(debugPath, $"=== PREVIEW FILE: {file.FileName} ===\n{fullText[..Math.Min(2000, fullText.Length)]}\n…\n", ct);

        var chunks = SplitIntoChunks(fullText);
        _logger.LogInformation("Split into {N} chunk(s) (total {T} chars)", chunks.Count, fullText.Length);

        var allRaw = new List<RawQuestion>();

        for (int ci = 0; ci < chunks.Count; ci++)
        {
            if (ct.IsCancellationRequested) break;

            var chunk = chunks[ci];
            _logger.LogInformation("Extract chunk {I}/{N}: {C} chars", ci + 1, chunks.Count, chunk.Length);

            var chunkRaw = new List<RawQuestion>();
            var prompts = new[] { Prompt1(chunk), Prompt2(chunk), Prompt3(chunk) };

            for (int attempt = 0; attempt < prompts.Length && chunkRaw.Count == 0; attempt++)
            {
                _logger.LogInformation("Extract chunk {I} attempt {A}...", ci + 1, attempt + 1);
                try
                {
                    var raw = await CallAiWithRetryAsync(AiModel, prompts[attempt], null, false, ct);
                    await File.AppendAllTextAsync(debugPath,
                        $"\n=== EXTRACT CHUNK {ci+1}/{chunks.Count} ATT {attempt+1} ===\n{raw}\n", ct);
                    chunkRaw = ParseMultipleQuestions(raw);
                    _logger.LogInformation("Extract chunk {I} attempt {A}: {Q} questions",
                        ci + 1, attempt + 1, chunkRaw.Count);
                }
                catch (Exception ex)
                {
                    _logger.LogWarning("Extract chunk {I} attempt {A} failed: {E}", ci + 1, attempt + 1, ex.Message);
                }
            }

            allRaw.AddRange(chunkRaw);
        }

        allRaw = DeduplicateRawQuestions(allRaw);

        if (allRaw.Count == 0)
            throw new InvalidOperationException(
                "We could not detect any valid questions in this file. " +
                "Please check that the file contains clearly formatted multiple-choice questions and try again.");

        _logger.LogInformation("Extracted {N} total questions from {C} chunk(s)", allRaw.Count, chunks.Count);

        return new ExtractFileResponse(
            userText,
            allRaw.Select(q => new ExtractedQuestion(
                q.QuestionText!, q.Options!, q.CorrectAnswer!, q.Explanation!)).ToList());
    }

    // ═══════════════════════════════════════════════════════════
    // API Key validation (fast — no network call)
    // ═══════════════════════════════════════════════════════════
    private void EnsureApiKey()
    {
        if (string.IsNullOrWhiteSpace(AiApiKey))
            throw new InvalidOperationException(
                "Google AI API key is missing. Set the GOOGLE_API_KEY environment variable or GoogleAi:ApiKey in appsettings.");
    }

    // ═══════════════════════════════════════════════════════════
    // AI call with exponential-backoff retry (handles transient 429/5xx)
    // ═══════════════════════════════════════════════════════════
    private static bool IsRateLimitError(Exception ex)
        => ex.Message.Contains("429") || ex.Message.Contains("rate limit", StringComparison.OrdinalIgnoreCase)
           || ex.Message.Contains("quota", StringComparison.OrdinalIgnoreCase)
           || ex.Message.Contains("RESOURCE_EXHAUSTED", StringComparison.OrdinalIgnoreCase);

    private async Task<string> CallAiWithRetryAsync(
        string model, string prompt, string? imageBase64, bool isImage,
        CancellationToken ct, int maxAttempts = 3)
    {
        int[] delaysMs = [0, 4000, 10000];
        Exception? last = null;

        for (int i = 0; i < maxAttempts; i++)
        {
            if (delaysMs[i] > 0)
            {
                _logger.LogWarning("AI call attempt {A} — waiting {D}ms before retry...", i + 1, delaysMs[i]);
                await Task.Delay(delaysMs[i], ct);
            }
            try
            {
                return await CallAiAsync(model, prompt, imageBase64, isImage, ct);
            }
            catch (InvalidOperationException ex) when (ex.Message.Contains("503") || ex.Message.Contains("500"))
            {
                // Transient server errors — worth retrying
                _logger.LogWarning("AI transient error on attempt {A}: {M}", i + 1, ex.Message);
                last = ex;
            }
            catch (InvalidOperationException ex) when (IsRateLimitError(ex))
            {
                // Rate limit — no point retrying; propagate immediately so callers can surface it
                _logger.LogWarning("AI rate limit on attempt {A}: {M}", i + 1, ex.Message);
                throw;
            }
        }

        throw last ?? new InvalidOperationException("AI call failed after all retries.");
    }

    // ═══════════════════════════════════════════════════════════
    // Core AI call (Google Generative Language API)
    // ═══════════════════════════════════════════════════════════
    private async Task<string> CallAiAsync(string model, string prompt, string? imageBase64, bool isImage, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(AiApiKey))
            throw new InvalidOperationException("API Key is missing. Check your appsettings.json.");

        string targetModel = model;
        if (targetModel.Contains("1.5"))
        {
            targetModel = "gemini-2.5-flash";
            _logger.LogInformation("Redirecting legacy model {Old} to {New}", model, targetModel);
        }

        var baseUrl = AiBase.TrimEnd('/');
        var url = $"{baseUrl}/models/{targetModel}:generateContent?key={AiApiKey}";

        var parts = new List<object> { new { text = prompt } };

        if (isImage && !string.IsNullOrEmpty(imageBase64))
        {
            parts.Add(new
            {
                inline_data = new
                {
                    mime_type = "image/jpeg",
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
                temperature = 0.1,
                maxOutputTokens = 16384,
                topP = 0.95,
                responseMimeType = "application/json"
            }
        };

        try
        {
            using var response = await _http.PostAsJsonAsync(url, payload, ct);
            var responseBody = await response.Content.ReadAsStringAsync(ct);

            if (!response.IsSuccessStatusCode)
            {
                _logger.LogError("Google AI Error ({Status}): {Body}", response.StatusCode, responseBody);

                if (response.StatusCode == System.Net.HttpStatusCode.NotFound)
                    throw new InvalidOperationException($"Model '{targetModel}' not found. Check GoogleAi:Model in appsettings.");

                if (response.StatusCode == System.Net.HttpStatusCode.TooManyRequests)
                    throw new InvalidOperationException($"429 Rate limit hit. Will retry.");

                if ((int)response.StatusCode >= 500)
                    throw new InvalidOperationException($"{(int)response.StatusCode} AI server error. Will retry.");

                throw new InvalidOperationException($"AI Provider Error: {response.StatusCode} — {responseBody[..Math.Min(300, responseBody.Length)]}");
            }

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
            _logger.LogError(ex, "Network error reaching Google AI.");
            throw new InvalidOperationException($"Could not connect to AI service: {ex.Message}");
        }
    }

    // ═══════════════════════════════════════════════════════════
    // File extraction
    // ═══════════════════════════════════════════════════════════
    private static async Task<(string text, bool isImage)> ExtractAsync(IFormFile file, CancellationToken ct)
    {
        var ext = Path.GetExtension(file.FileName ?? "").ToLowerInvariant();
        return ext switch
        {
            ".txt"  => await ExtractTxtAsync(file, ct),
            ".pdf"  => await ExtractPdfAsync(file, ct),
            ".docx" => (ReadDocx(file), false),
            ".png" or ".jpg" or ".jpeg" or ".webp" => (await ToBase64Async(file, ct), true),
            _ => throw new NotSupportedException($"File type '{ext}' is not supported.")
        };
    }

    private static async Task<(string text, bool isImage)> ExtractTxtAsync(IFormFile file, CancellationToken ct)
    {
        await using var s = file.OpenReadStream();
        return (await new StreamReader(s, detectEncodingFromByteOrderMarks: true).ReadToEndAsync(ct), false);
    }

    /// <summary>
    /// Extracts text from a PDF using reading-order word grouping.
    /// If the extracted text is very short (scanned/image-based PDF), falls back to
    /// extracting the largest embedded image from the first page for AI OCR.
    /// </summary>
    private static async Task<(string text, bool isImage)> ExtractPdfAsync(IFormFile file, CancellationToken ct)
    {
        // Buffer the entire file so we can open it twice if needed
        byte[] bytes;
        await using (var ms = new MemoryStream())
        {
            await using var s = file.OpenReadStream();
            await s.CopyToAsync(ms, ct);
            bytes = ms.ToArray();
        }

        // Primary text extraction with reading-order reconstruction
        string extractedText = "";
        try
        {
            using var pdf = PdfDocument.Open(bytes);
            extractedText = ReadPdfWithWordOrder(pdf);
        }
        catch { /* corrupted or locked PDF — try empty text path below */ }

        // Scanned PDF heuristic: fewer than 300 chars for the whole document almost
        // certainly means no selectable text layer.  Try to pull a large embedded image
        // from the first page (scanned pages are stored as one full-page raster image).
        if (extractedText.Length < 300)
        {
            try
            {
                using var pdf = PdfDocument.Open(bytes);
                foreach (var page in pdf.GetPages().Take(3)) // sample up to 3 pages
                {
                    try
                    {
                        var largest = page.GetImages()
                            .Where(img => img.Bounds.Width > 100 && img.Bounds.Height > 100)
                            .OrderByDescending(img => img.Bounds.Width * img.Bounds.Height)
                            .FirstOrDefault();

                        if (largest == null) continue;
                        if (!largest.TryGetPng(out var pngBytes) || pngBytes.Length < 2_000) continue;

                        return (Convert.ToBase64String(pngBytes), true);
                    }
                    catch { /* try next page */ }
                }
            }
            catch { /* no images found — fall through with whatever text we have */ }
        }

        return (extractedText, false);
    }

    /// <summary>
    /// Reconstructs PDF text in visual reading order by grouping PdfPig word objects
    /// into lines (words within 5 pt of each other vertically), then sorting each line
    /// left-to-right.  This preserves MCQ structure far better than page.Text, which
    /// dumps characters in PDF stream order (often scrambled for complex layouts).
    /// </summary>
    // Lines that are just a URL (watermark), a lone page number, or a decorative separator
    private static readonly System.Text.RegularExpressions.Regex NoisePdfLineRx =
        new(@"^(https?://\S+|www\.\S+|\d{1,4}|[-=_\.]{3,})$",
            System.Text.RegularExpressions.RegexOptions.Compiled |
            System.Text.RegularExpressions.RegexOptions.IgnoreCase);

    private static bool IsPdfNoiseLine(string line)
        => NoisePdfLineRx.IsMatch(line.Trim());

    private static string ReadPdfWithWordOrder(PdfDocument pdf)
    {
        var sb = new StringBuilder();
        foreach (var page in pdf.GetPages())
        {
            try
            {
                var wordEntries = new List<(string text, double x, double y)>();
                foreach (var w in page.GetWords())
                    wordEntries.Add((w.Text, w.BoundingBox.Left, w.BoundingBox.Top));

                if (wordEntries.Count == 0)
                {
                    // Fallback: use page.Text if GetWords() returned nothing
                    var raw = page.Text;
                    if (!string.IsNullOrWhiteSpace(raw)) sb.AppendLine(raw.Trim());
                    continue;
                }

                // Group words into visual lines: words within 5 pt vertical tolerance
                // are considered to be on the same line.
                var sorted  = wordEntries.OrderByDescending(w => w.y).ThenBy(w => w.x).ToList();
                var lines   = new List<List<(string text, double x)>>();
                var curLine = new List<(string text, double x)> { (sorted[0].text, sorted[0].x) };
                double curY = sorted[0].y;

                for (int i = 1; i < sorted.Count; i++)
                {
                    var (text, x, y) = sorted[i];
                    if (Math.Abs(y - curY) > 5.0)
                    {
                        lines.Add(curLine);
                        curLine = new();
                        curY = y;
                    }
                    curLine.Add((text, x));
                }
                if (curLine.Count > 0) lines.Add(curLine);

                foreach (var line in lines)
                {
                    var lineText = string.Join(" ", line.OrderBy(w => w.x).Select(w => w.text));
                    if (!string.IsNullOrWhiteSpace(lineText) && !IsPdfNoiseLine(lineText))
                        sb.AppendLine(lineText.Trim());
                }
            }
            catch
            {
                // Per-page fallback
                try
                {
                    var raw = page.Text;
                    if (!string.IsNullOrWhiteSpace(raw)) sb.AppendLine(raw.Trim());
                }
                catch { }
            }
        }
        return sb.ToString().Trim();
    }

    private static string ReadDocx(IFormFile file)
    {
        using var s = file.OpenReadStream();
        using var doc = WordprocessingDocument.Open(s, false);
        return doc.MainDocumentPart?.Document.Body?.InnerText?.Trim() ?? "";
    }

    private static async Task<string> ToBase64Async(IFormFile file, CancellationToken ct)
    {
        await using var s = file.OpenReadStream();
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
  "Explanation": "One sentence explaining why the correct answer is correct.",
  "Topic": "Specific topic or concept this question tests (e.g. Agile Team Characteristics)",
  "SectionReference": "Section or chapter number from the official syllabus/standard (e.g. 2.2.1). Use your knowledge of the certification structure to fill this in — do NOT leave empty if the subject is a known certification or standard.",
  "CertificationName": "Full official certification name (e.g. ISTQB Agile Tester, CompTIA A+, AWS Solutions Architect). Derive from the subject if not explicitly stated.",
  "SourceName": "Full official document/syllabus name (e.g. ISTQB Agile Extension Syllabus v2019, CompTIA A+ Core 1 Exam Objectives). Derive from the subject if not explicitly stated.",
  "Difficulty": "{{difficulty}}"
}

Rules:
- Generate exactly {{count}} questions.
- Options must start with A) B) C) D).
- CorrectAnswer must match one of the Options exactly.
- Wrong answers must be plausible but incorrect.
- All questions must be relevant to: {{subject}}.
- IMPORTANT: Make all four options similar in length (word count and character count). Avoid making the correct answer significantly longer than the others.
- Randomize which option (A, B, C, or D) is the correct answer across questions.
- Topic, SectionReference, CertificationName, SourceName and Difficulty MUST be filled in every item using your training knowledge. Do not use empty strings unless the subject is completely generic and has no known structure.

Output ONLY the JSON array. Begin with [ and end with ].
""";


    private static string Prompt1(string text) => $$"""
You are a JSON API. Output ONLY a JSON array. No prose. No markdown.

Extract up to 25 quiz questions from the provided text. The text may come from certification exam PDFs and can include:
- Options formatted as "A." "B." "C." "D." (period) or "A)" "B)" or "(A)" "(B)" — reformat all to "A)" "B)" "C)" "D)"
- Multi-line options where the option text wraps onto the next indented line — join continuation lines back into one option string
- NO answer key (the PDF may intentionally omit correct answers) — in that case use your knowledge to determine the best answer
- Watermarks, URLs, page numbers, and headers — ignore them completely

For every quiz question found, output one JSON object:
{
  "QuestionText": "the full question including all scenario/context text needed to answer it",
  "Options": ["A) option one", "B) option two", "C) option three", "D) option four"],
  "CorrectAnswer": "A) option one",
  "Explanation": "Why this answer is correct.",
  "Topic": "The specific topic or concept this question tests (infer from context)",
  "SectionReference": "Section or chapter reference if visible in text, else empty string",
  "CertificationName": "Certification name if identifiable, else empty string",
  "SourceName": "Source document name if identifiable, else empty string",
  "Difficulty": "easy, medium, or hard based on question complexity"
}

Rules:
- Extract a maximum of 25 questions. Stop after 25 even if more exist.
- Options: exactly 4 strings, each starting with A) B) C) D)
- CorrectAnswer: if an answer is marked in the text, copy it exactly from Options; otherwise use your knowledge to choose the correct answer and copy it exactly from Options
- Make all four options similar in length.
- Start response with [ and end with ]

TEXT:
{{text}}
""";


    private static string Prompt2(string text) => $$"""
Output only a JSON array. Example:
[{"QuestionText":"What is 2+2?","Options":["A) 3","B) 4","C) 5","D) 6"],"CorrectAnswer":"B) 4","Explanation":"2+2=4."}]

Extract up to 25 questions from the text. Stop after 25.
Options may use A. B. C. D. (period) — reformat to A) B) C) D).
Multi-line option text that wraps to the next indented line — join it into one string.
Ignore watermarks, URLs, and page numbers.
If no correct answer is marked, use your knowledge to determine it.
If options are missing, invent 3 plausible wrong answers.
CorrectAnswer must match an Options string exactly.
Make all options similar in length.
No text outside the array.

TEXT: {{text}}
""";


    private static string Prompt3(string text) => $$"""
Output valid JSON array only. Begin with [
Extract up to 25 questions from the text. Stop after 25.
Reformat options A. B. C. D. → A) B) C) D). Join wrapped continuation lines into their option.
Ignore watermarks, URLs, and page numbers.
If no answer is marked, use your knowledge to pick the correct one.
Format each as: {"QuestionText":"...","Options":["A) ...","B) ...","C) ...","D) ..."],"CorrectAnswer":"A) ...","Explanation":"..."}
CorrectAnswer must exactly match one Option.
Keep all options similar in length.

TEXT:
{{text}}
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

            var shuffledOptions = q.Options!.OrderBy(_ => Guid.NewGuid()).ToList();
            var correctIndex = shuffledOptions.IndexOf(q.CorrectAnswer!);
            var newCorrectAnswer = shuffledOptions[correctIndex];
            string[] prefixes = ["A) ", "B) ", "C) ", "D) "];
            shuffledOptions = shuffledOptions.Select((opt, i) => prefixes[i] + opt[3..]).ToList();
            newCorrectAnswer = prefixes[correctIndex] + newCorrectAnswer[3..];

            valid.Add(new Question
            {
                QuizId            = quizId,
                QuestionText      = q.QuestionText!.Trim(),
                OptionsJson       = JsonSerializer.Serialize(shuffledOptions),
                CorrectAnswer     = newCorrectAnswer.Trim(),
                Explanation       = (q.Explanation ?? "See correct answer.").Trim(),
                OrderIndex        = valid.Count,
                Topic             = q.Topic?.Trim() ?? "",
                SectionReference  = q.SectionReference?.Trim() ?? "",
                CertificationName = q.CertificationName?.Trim() ?? "",
                SourceName        = q.SourceName?.Trim() ?? "",
                Difficulty        = q.Difficulty?.Trim() ?? "",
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

            var shuffledOptions = q.Options!.OrderBy(_ => Guid.NewGuid()).ToList();
            var correctIndex = shuffledOptions.IndexOf(q.CorrectAnswer!);
            var newCorrectAnswer = shuffledOptions[correctIndex];
            string[] prefixes = ["A) ", "B) ", "C) ", "D) "];
            shuffledOptions = shuffledOptions.Select((opt, i) => prefixes[i] + opt[3..]).ToList();
            newCorrectAnswer = prefixes[correctIndex] + newCorrectAnswer[3..];

            return q with { Options = shuffledOptions, CorrectAnswer = newCorrectAnswer };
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

            var shuffledOptions = q.Options!.OrderBy(_ => Guid.NewGuid()).ToList();
            var correctIndex = shuffledOptions.IndexOf(q.CorrectAnswer!);
            var newCorrectAnswer = shuffledOptions[correctIndex];
            string[] prefixes = ["A) ", "B) ", "C) ", "D) "];
            shuffledOptions = shuffledOptions.Select((opt, i) => prefixes[i] + opt[3..]).ToList();
            newCorrectAnswer = prefixes[correctIndex] + newCorrectAnswer[3..];

            valid.Add(q with { Options = shuffledOptions, CorrectAnswer = newCorrectAnswer });
        }
        return valid;
    }

    // ── Chunking ───────────────────────────────────────────────
    // Each chunk is sent to the AI independently; results are combined.
    // 7 500 chars ≈ 1 900 tokens — well under the model's output limit.
    private const int ChunkSize = 7_500;
    private const int MaxInputChars = ChunkSize; // kept for compat

    private static string TruncateText(string text) =>
        text.Length <= ChunkSize ? text : text[..ChunkSize];

    /// <summary>
    /// Splits text into ChunkSize chunks, breaking at the last newline within
    /// the final 20 % of each chunk to avoid cutting a question mid-sentence.
    /// </summary>
    private static List<string> SplitIntoChunks(string text)
    {
        if (text.Length <= ChunkSize) return [text.Trim()];

        var chunks = new List<string>();
        int start = 0;
        while (start < text.Length)
        {
            int end = Math.Min(start + ChunkSize, text.Length);

            // Try to break at a newline in the last 20 % of the window
            if (end < text.Length)
            {
                int searchStart = start + (int)(ChunkSize * 0.80);
                int nl = text.LastIndexOf('\n', end - 1, end - 1 - searchStart);
                if (nl > searchStart) end = nl + 1;
            }

            var chunk = text[start..end].Trim();
            if (chunk.Length > 0) chunks.Add(chunk);
            start = end;
        }
        return chunks;
    }

    /// <summary>Removes duplicate Question entities by normalized question text (first 80 chars).</summary>
    private static List<Question> DeduplicateQuestions(List<Question> questions)
    {
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var result = new List<Question>();
        int idx = 0;
        foreach (var q in questions)
        {
            var key = NormalizeKey(q.QuestionText);
            if (!string.IsNullOrEmpty(key) && seen.Add(key))
            {
                q.OrderIndex = idx++;
                result.Add(q);
            }
        }
        return result;
    }

    /// <summary>Removes duplicate RawQuestion objects by normalized question text (first 80 chars).</summary>
    private static List<RawQuestion> DeduplicateRawQuestions(List<RawQuestion> questions)
    {
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        return questions.Where(q =>
        {
            var key = NormalizeKey(q.QuestionText ?? "");
            return !string.IsNullOrEmpty(key) && seen.Add(key);
        }).ToList();
    }

    private static string NormalizeKey(string text) =>
        new string(text.ToLowerInvariant().Where(char.IsLetterOrDigit).Take(80).ToArray());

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
        if (a < 0) return s;

        var candidate = a < b ? s[a..(b + 1)] : s[a..];

        // If the array was truncated (no closing ']'), repair it by closing at
        // the last complete JSON object boundary found.
        if (a >= b) candidate = RepairTruncatedArray(s[a..]);

        return candidate;
    }

    /// <summary>
    /// Attempts to close a truncated JSON array by finding the last complete
    /// object boundary (depth == 1 after a closing '}') and appending ']'.
    /// </summary>
    private static string RepairTruncatedArray(string partial)
    {
        int depth = 0;
        bool inString = false;
        bool escaped = false;
        int lastSafeClose = -1;

        for (int i = 0; i < partial.Length; i++)
        {
            char c = partial[i];

            if (escaped) { escaped = false; continue; }
            if (c == '\\' && inString) { escaped = true; continue; }
            if (c == '"') { inString = !inString; continue; }
            if (inString) continue;

            if (c == '{' || c == '[') depth++;
            else if (c == '}' || c == ']')
            {
                depth--;
                // A complete object just closed inside the outer array (depth==1)
                if (depth == 1 && c == '}') lastSafeClose = i;
            }
        }

        if (lastSafeClose > 0)
        {
            // Trim trailing comma/whitespace after the last complete object, then close
            var trimmed = partial[..(lastSafeClose + 1)].TrimEnd().TrimEnd(',');
            return trimmed + "]";
        }

        // Nothing salvageable
        return "[]";
    }

    // Matches leading option prefixes in many real-world exam formats:
    //   A) B) C) D)   A. B. C. D.   A- B-   A:   (A) (B)   a) a.   أ) ب) ج) د)
    private static readonly System.Text.RegularExpressions.Regex OptionLeaderRx =
        new(@"^\s*[\(\（]?\s*([A-Da-d\u0623\u0628\u062C\u062F\u0647\u0648\u0632\u062D0-4])\s*[\)\）\.\-:،]\s*[\)\）]?\s*",
            System.Text.RegularExpressions.RegexOptions.Compiled);

    /// <summary>
    /// Strips any leading option-label prefix (A), A., (A), أ) …) from one option string.
    /// </summary>
    private static string StripOptionPrefix(string opt)
    {
        var m = OptionLeaderRx.Match(opt);
        return m.Success ? opt[m.Length..].TrimStart() : opt;
    }

    /// <summary>
    /// Normalises options to the canonical "A) text" / "B) text" … format used by
    /// the validator and the shuffle step.  Handles any prefix style the AI may emit.
    /// </summary>
    private static List<string> NormaliseOptionPrefixes(List<string> opts)
    {
        string[] pfx = ["A) ", "B) ", "C) ", "D) "];
        var result = new List<string>(opts.Count);
        for (int i = 0; i < opts.Count && i < 4; i++)
        {
            var bare = StripOptionPrefix(opts[i].Trim());
            result.Add(pfx[i] + bare);
        }
        return result;
    }

    /// <summary>
    /// Resolves the CorrectAnswer string to one that exactly matches an option.
    /// Tries four strategies in order:
    ///   1. Exact match (already correct)
    ///   2. Case-insensitive exact match
    ///   3. Leading-letter match ("B", "B)", "B." → "B) …")
    ///   4. Text-body match (strip prefix from CorrectAnswer and compare against option bodies)
    /// </summary>
    private static string? ResolveCorrectAnswer(string? ca, List<string> opts)
    {
        if (ca == null || opts.Count == 0) return ca;
        ca = ca.Trim();

        // 1. Exact
        if (opts.Contains(ca)) return ca;

        // 2. Case-insensitive
        var ciMatch = opts.FirstOrDefault(o => o.Equals(ca, StringComparison.OrdinalIgnoreCase));
        if (ciMatch != null) return ciMatch;

        // 3. Resolve by leading letter
        string? letter = null;
        var lm = OptionLeaderRx.Match(ca);
        if (lm.Success)
        {
            letter = lm.Groups[1].Value.ToUpperInvariant();
        }
        else if (ca.Length <= 3)
        {
            // ca might be just "B" or "B." or "B)"
            var bare = ca.Trim(')', '(', '.', '-', ':', ' ').ToUpperInvariant();
            if (bare.Length == 1 && bare[0] >= 'A' && bare[0] <= 'D') letter = bare;
        }

        if (letter != null)
        {
            var byLetter = opts.FirstOrDefault(o =>
                o.Length >= 2 && char.ToUpperInvariant(o[0]) == letter[0] && o[1] == ')');
            if (byLetter != null) return byLetter;
        }

        // 4. Text-body match
        var caBare = (lm.Success ? ca[lm.Length..] : StripOptionPrefix(ca)).Trim();
        if (!string.IsNullOrWhiteSpace(caBare))
        {
            // Exact body match (options are "X) body")
            var bodyExact = opts.FirstOrDefault(o =>
                o.Length > 3 && o[3..].Trim().Equals(caBare, StringComparison.OrdinalIgnoreCase));
            if (bodyExact != null) return bodyExact;

            // Partial: option body contains ca body or vice versa
            var bodyPartial = opts.FirstOrDefault(o =>
                o.Length > 3 &&
                (o[3..].Contains(caBare, StringComparison.OrdinalIgnoreCase) ||
                 caBare.Contains(o[3..].Trim(), StringComparison.OrdinalIgnoreCase)));
            if (bodyPartial != null) return bodyPartial;
        }

        return ca; // unchanged — GetIssues will flag if still unresolved
    }

    private static RawQuestion AutoFix(RawQuestion q)
    {
        var opts = (q.Options ?? []).Select(o => (o ?? "").Trim()).ToList();

        // Normalise option prefixes to "A) " "B) " "C) " "D) "
        if (opts.Count > 0) opts = NormaliseOptionPrefixes(opts);

        // Resolve CorrectAnswer to an exact option string
        var ca = ResolveCorrectAnswer(q.CorrectAnswer?.Trim(), opts);

        return q with { Options = opts, CorrectAnswer = ca };
    }

    private static List<string> GetIssues(RawQuestion q)
    {
        var issues = new List<string>();
        if (string.IsNullOrWhiteSpace(q.QuestionText))
            issues.Add("QuestionText empty");
        if (q.Options is not { Count: 4 })
            issues.Add($"Options count={q.Options?.Count ?? 0} (need 4)");
        if (q.Options?.Any(o => string.IsNullOrWhiteSpace(o)) == true)
            issues.Add("empty option");
        if (string.IsNullOrWhiteSpace(q.CorrectAnswer))
            issues.Add("CorrectAnswer empty");
        else if (q.Options?.Contains(q.CorrectAnswer) == false)
            issues.Add($"CorrectAnswer not in Options: '{q.CorrectAnswer}'");
        return issues;
    }

    // ═══════════════════════════════════════════════════════════
    // Internal record for LLM JSON parsing
    // ═══════════════════════════════════════════════════════════
    private record RawQuestion(
        [property: JsonPropertyName("QuestionText")]     string? QuestionText,
        [property: JsonPropertyName("Options")]          List<string>? Options,
        [property: JsonPropertyName("CorrectAnswer")]    string? CorrectAnswer,
        [property: JsonPropertyName("Explanation")]      string? Explanation,
        [property: JsonPropertyName("Topic")]            string? Topic            = null,
        [property: JsonPropertyName("SectionReference")] string? SectionReference = null,
        [property: JsonPropertyName("CertificationName")] string? CertificationName = null,
        [property: JsonPropertyName("SourceName")]       string? SourceName       = null,
        [property: JsonPropertyName("Difficulty")]       string? Difficulty       = null)
    {
        public RawQuestion() : this(null, null, null, null) { }
    }

    // Used by ParsePassageBlock to deserialise the STEP Reading AI response
    private record RawPassageBlock(
        [property: JsonPropertyName("topic_domain")]      string? TopicDomain,
        [property: JsonPropertyName("topic_subcategory")] string? TopicSubcategory,
        [property: JsonPropertyName("passage")]           string? Passage,
        [property: JsonPropertyName("questions")]         List<RawQuestion>? Questions)
    {
        public RawPassageBlock() : this(null, null, null, null) { }
    }
}

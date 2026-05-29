using System.Diagnostics;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using UglyToad.PdfPig;
using UglyToad.PdfPig.Content;
using QuizPlatform.API.Data;
using QuizPlatform.API.Models;

namespace QuizPlatform.API.Services;

/// <summary>
/// Extracts images embedded in a PDF and attaches them to matching questions.
/// This runs as a completely separate, optional layer AFTER the AI pipeline.
/// Any failure is caught and logged — the AI pipeline is never affected.
///
/// Strategy (rule-based, no AI):
///   1. Build a per-page index of words (with Y coordinates) and images.
///   2. For each question, locate which page it is on and the Y of its last line.
///   3. Scan that page for an option marker (A), B) … A. B. … أ) ب) …) to find
///      the upper boundary of the answer-options block.
///   4. Look for embedded images whose bounding box sits between the question
///      bottom and the first option marker.  Pick the largest one.
///   5. If no embedded image qualifies, fall back to a page-render crop:
///      render the page with pdftoppm and crop the question→options strip with
///      ImageMagick convert.
/// </summary>
public class PdfImageExtractionService
{
    // ── Tuning constants ──────────────────────────────────────────────────────
    private const double MinImageWidth        = 50.0;   // PDF user units (1 ≈ 1/72 in)
    private const double MinImageHeight       = 50.0;
    private const double FallbackWindowUnits  = 350.0;  // used when no option marker found
    private const double HeaderFooterMargin   = 0.08;   // fraction of page to exclude
    private const int    MinMatchLength       = 10;     // chars for reliable text match
    private const int    MatchPrefixLength    = 60;
    private const int    MaxLogoOccurrences   = 3;      // images on more pages = logo
    private const int    FallbackDpi          = 150;    // render resolution for crop
    private const int    MinCropHeightPx      = 30;     // crop too thin → skip
    private const int    MinCropWidthPx       = 60;

    // Detects common option markers in English, numeric and Arabic exam styles.
    private static readonly Regex OptionMarkerRx = new(
        @"^[A-Da-d][).\-:]$|^[1-4][).\-:]$|^[أبجدهوزح][).\-:]$",
        RegexOptions.Compiled);

    private readonly AppDbContext                       _db;
    private readonly IWebHostEnvironment                _env;
    private readonly ILogger<PdfImageExtractionService> _logger;

    public PdfImageExtractionService(
        AppDbContext db, IWebHostEnvironment env,
        ILogger<PdfImageExtractionService> logger)
    {
        _db     = db;
        _env    = env;
        _logger = logger;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Public entry point — never throws
    // ─────────────────────────────────────────────────────────────────────────

    public async Task ExtractAndAttachAsync(
        byte[]         pdfBytes,
        List<Question> questions,
        string         baseUrl = "")
    {
        if (pdfBytes.Length == 0 || questions.Count == 0) return;

        try
        {
            await RunExtractionAsync(pdfBytes, questions);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(
                "PDF image extraction failed — continuing without images. Reason: {Msg}",
                ex.Message);
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Core orchestration
    // ─────────────────────────────────────────────────────────────────────────

    private async Task RunExtractionAsync(byte[] pdfBytes, List<Question> questions)
    {
        // Validate PDF magic bytes
        if (pdfBytes.Length < 4 ||
            pdfBytes[0] != '%' || pdfBytes[1] != 'P' ||
            pdfBytes[2] != 'D' || pdfBytes[3] != 'F')
        {
            _logger.LogWarning("PDF image extraction: not a valid PDF, skipping.");
            return;
        }

        // Ensure output directory exists
        var extractsDir = Path.Combine(_env.ContentRootPath, "uploads", "pdf-extracts");
        Directory.CreateDirectory(extractsDir);

        using var doc = PdfDocument.Open(pdfBytes);

        // ── Build page index once (words + image hash census) ─────────────────
        var pages = new List<PageIndex>();
        foreach (var page in doc.GetPages())
            pages.Add(BuildPageIndex(page));

        // Pre-scan all image hashes to identify logos / watermarks
        var seenHashes = new Dictionary<string, int>();
        foreach (var pg in pages)
        {
            foreach (var img in SafeGetImages(pg.Page))
            {
                try
                {
                    if (!img.TryGetPng(out var bytes) || bytes.Length == 0) continue;
                    var hash = ComputeHash(bytes);
                    seenHashes.TryGetValue(hash, out var n);
                    seenHashes[hash] = n + 1;
                }
                catch { /* ignore individual image errors */ }
            }
        }

        // ── Process each question ─────────────────────────────────────────────
        var usedHashes   = new HashSet<string>();
        var updatedCount = 0;

        foreach (var q in questions)
        {
            try
            {
                var result = await TryAttachImageAsync(
                    q, pages, seenHashes, usedHashes, pdfBytes, extractsDir);

                if (result is null)
                {
                    _logger.LogDebug(
                        "Image extraction: no image found for question {Id} (\"{T}...\")",
                        q.Id, q.QuestionText[..Math.Min(40, q.QuestionText.Length)]);
                    continue;
                }

                var (imagePath, url, pngBytes) = result.Value;

                // Write file only once (deduplication)
                if (!File.Exists(imagePath))
                    await File.WriteAllBytesAsync(imagePath, pngBytes);

                q.ImageUrl = url;
                updatedCount++;

                _logger.LogInformation(
                    "Image extraction: attached image to question {Id} ({Url})",
                    q.Id, url);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(
                    "Image extraction for question {Id} failed: {Msg}",
                    q.Id, ex.Message);
            }
        }

        if (updatedCount > 0)
        {
            await _db.SaveChangesAsync();
            _logger.LogInformation(
                "PDF image extraction: attached images to {N}/{Total} questions.",
                updatedCount, questions.Count);
        }
        else
        {
            _logger.LogInformation(
                "PDF image extraction: no images matched for {Total} questions.",
                questions.Count);
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Per-question: try embedded image first, then fallback crop
    // ─────────────────────────────────────────────────────────────────────────

    private async Task<(string imagePath, string url, byte[] pngBytes)?>
        TryAttachImageAsync(
            Question              q,
            List<PageIndex>       pages,
            Dictionary<string,int> seenHashes,
            HashSet<string>       usedHashes,
            byte[]                pdfBytes,
            string                extractsDir)
    {
        // 1. Locate the question on its page
        var loc = FindQuestionLocation(q.QuestionText, pages);
        if (loc is null) return null;

        var (pageIdx, questionBottomY) = loc.Value;
        var pg = pages[pageIdx];

        // 2. Find the first option marker below the question (tight upper bound)
        double firstOptionY = FindFirstOptionY(pg, questionBottomY)
                              ?? (questionBottomY - FallbackWindowUnits);

        // Sanity: ensure search window is non-trivial
        if (questionBottomY - firstOptionY < 10) return null;

        _logger.LogDebug(
            "Q {Id}: page {P}  questionBottom={Q:F1}  firstOptionY={O:F1}",
            q.Id, pg.Number, questionBottomY, firstOptionY);

        // 3a. Try embedded image in the [question → option] band
        var embedded = TryEmbeddedImage(
            pg, questionBottomY, firstOptionY, seenHashes, usedHashes);

        if (embedded is not null)
        {
            var (pngBytes, hash) = embedded.Value;
            usedHashes.Add(hash);

            var fileName  = $"{Guid.NewGuid():N}.png";
            var imagePath = Path.Combine(extractsDir, fileName);
            // Use /api/uploads/ path — travels through the proven /api Vite-proxy route
            var url       = $"/api/uploads/pdf-extracts/{fileName}";
            return (imagePath, url, pngBytes);
        }

        _logger.LogDebug(
            "Q {Id}: no embedded image found — trying fallback crop.", q.Id);

        // 3b. Fallback: render page and crop the question→options strip
        var crop = await TryCropPageRegionAsync(
            pdfBytes, pg.Number, pg.Width, pg.Height,
            questionBottomY, firstOptionY);

        if (crop is null) return null;

        // Validate crop is not corrupted (PNG magic bytes)
        if (crop.Length < 8 ||
            crop[0] != 0x89 || crop[1] != 0x50 || crop[2] != 0x4E || crop[3] != 0x47)
        {
            _logger.LogWarning("Image extraction: fallback crop produced invalid PNG for Q {Id}.", q.Id);
            return null;
        }

        var cropHash = ComputeHash(crop);
        if (!usedHashes.Add(cropHash)) return null; // already used

        var cropName = $"{Guid.NewGuid():N}.png";
        var cropPath = Path.Combine(extractsDir, cropName);
        var cropUrl  = $"/api/uploads/pdf-extracts/{cropName}";
        return (cropPath, cropUrl, crop);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Embedded image search within the question→options band
    // ─────────────────────────────────────────────────────────────────────────

    private (byte[] pngBytes, string hash)? TryEmbeddedImage(
        PageIndex             pg,
        double                questionBottomY,
        double                firstOptionY,
        Dictionary<string,int> seenHashes,
        HashSet<string>       usedHashes)
    {
        var headerLimit = pg.Height * (1.0 - HeaderFooterMargin);
        var footerLimit = pg.Height * HeaderFooterMargin;

        // Collect all valid candidates in the band, keyed by area (largest first)
        var candidates = new List<(double area, byte[] png, string hash)>();

        foreach (var img in SafeGetImages(pg.Page))
        {
            try
            {
                var b = img.Bounds;

                // ── Position: image must sit between question bottom and first option ──
                // PDF Y-axis: origin bottom-left, Y increases upward.
                // questionBottomY > firstOptionY (question is higher on page).
                // Image "between" means its top ≤ question bottom  AND
                //                               its bottom ≥ first option Y.
                if (b.Top  > questionBottomY) continue;  // overlaps or above question
                if (b.Bottom < firstOptionY)   continue;  // below the options band

                // ── Header / footer exclusion ────────────────────────────────
                if (b.Top > headerLimit || b.Bottom < footerLimit) continue;

                // ── Size filter ──────────────────────────────────────────────
                if (b.Width < MinImageWidth || b.Height < MinImageHeight) continue;

                // ── Coordinate sanity ────────────────────────────────────────
                if (b.Left < 0 || b.Bottom < 0 ||
                    b.Right > pg.Width + 1 || b.Top > pg.Height + 1) continue;

                // ── Extract PNG bytes ────────────────────────────────────────
                if (!img.TryGetPng(out var pngBytes) || pngBytes.Length == 0) continue;

                var hash = ComputeHash(pngBytes);

                // Skip logos / watermarks (appear on many pages)
                if (seenHashes.TryGetValue(hash, out var occ) && occ > MaxLogoOccurrences)
                    continue;

                // Skip already used in this run
                if (usedHashes.Contains(hash)) continue;

                candidates.Add((b.Width * b.Height, pngBytes, hash));
            }
            catch { /* skip corrupted image stream */ }
        }

        // Pick the largest image in the valid band
        if (candidates.Count == 0) return null;
        var best = candidates.OrderByDescending(c => c.area).First();
        return (best.png, best.hash);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Fallback crop: render with pdftoppm, crop with ImageMagick
    // ─────────────────────────────────────────────────────────────────────────

    private async Task<byte[]?> TryCropPageRegionAsync(
        byte[] pdfBytes,
        int    pageNumber,
        double pageWidthPt,
        double pageHeightPt,
        double questionBottomY,  // PDF coords — higher value = higher on page
        double firstOptionY)     // PDF coords — lower value = lower on page
    {
        try
        {
            // Validate crop region
            if (questionBottomY <= firstOptionY) return null;
            double regionHeightPt = questionBottomY - firstOptionY;
            if (regionHeightPt < 20) return null;

            double scale = FallbackDpi / 72.0;

            // Convert from PDF coords (bottom-left) to image coords (top-left)
            // image_y_top = pageHeight - pdf_y_top
            // We want: from questionBottomY (top of crop region) down to firstOptionY
            int cropY = (int)((pageHeightPt - questionBottomY) * scale);
            int cropH = (int)(regionHeightPt * scale);
            int cropX = 0;
            int cropW = (int)(pageWidthPt * scale);

            // Add a small vertical padding so edges of the image aren't clipped
            const int padPx = 8;
            cropY = Math.Max(0, cropY - padPx);
            cropH = cropH + padPx * 2;

            int imageHeightPx = (int)(pageHeightPt * scale);
            if (cropY + cropH > imageHeightPx) cropH = imageHeightPx - cropY;

            if (cropH < MinCropHeightPx || cropW < MinCropWidthPx)
            {
                _logger.LogDebug("Fallback crop too small ({W}×{H}px) — skipping.", cropW, cropH);
                return null;
            }

            var tempDir    = Path.GetTempPath();
            var pdfPath    = Path.Combine(tempDir, Guid.NewGuid().ToString("N") + "_fbc.pdf");
            var imgPrefix  = Path.Combine(tempDir, Guid.NewGuid().ToString("N") + "_page");
            var croppedPath = Path.Combine(tempDir, Guid.NewGuid().ToString("N") + "_crop.png");

            try
            {
                await File.WriteAllBytesAsync(pdfPath, pdfBytes);

                // Render the target page to PNG using pdftoppm
                bool rendered = await RunProcessAsync(
                    "pdftoppm",
                    $"-r {FallbackDpi} -png -f {pageNumber} -l {pageNumber} \"{pdfPath}\" \"{imgPrefix}\"");

                if (!rendered)
                {
                    _logger.LogDebug("Fallback crop: pdftoppm failed for page {P}.", pageNumber);
                    return null;
                }

                // pdftoppm names the output: prefix + "-001.png" (zero-padded page number)
                var renderedFiles = Directory.GetFiles(
                    tempDir, Path.GetFileName(imgPrefix) + "*.png");

                if (renderedFiles.Length == 0)
                {
                    _logger.LogDebug("Fallback crop: pdftoppm produced no output for page {P}.", pageNumber);
                    return null;
                }

                var renderedPath = renderedFiles.OrderBy(f => f).First();

                // Crop the rendered image with ImageMagick
                bool cropped = await RunProcessAsync(
                    "convert",
                    $"\"{renderedPath}\" -crop {cropW}x{cropH}+{cropX}+{cropY} +repage \"{croppedPath}\"");

                if (!cropped || !File.Exists(croppedPath))
                {
                    _logger.LogDebug("Fallback crop: ImageMagick crop failed for Q page {P}.", pageNumber);
                    return null;
                }

                var result = await File.ReadAllBytesAsync(croppedPath);

                _logger.LogInformation(
                    "Fallback crop: rendered {W}×{H}px region from page {P} ({B} bytes).",
                    cropW, cropH, pageNumber, result.Length);

                return result;
            }
            finally
            {
                // Always clean up temp files
                SafeDelete(pdfPath);
                SafeDelete(croppedPath);
                foreach (var f in Directory.GetFiles(tempDir, Path.GetFileName(imgPrefix) + "*.png"))
                    SafeDelete(f);
            }
        }
        catch (Exception ex)
        {
            _logger.LogDebug("Fallback crop exception: {Msg} — Image extraction failed, continuing without image.", ex.Message);
            return null;
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Option marker detection — finds the topmost option just below questionY
    // ─────────────────────────────────────────────────────────────────────────

    private static double? FindFirstOptionY(PageIndex pg, double questionBottomY)
    {
        try
        {
            // Scan words that are below the question text (lower Y values)
            // and match common option marker patterns (A), B), 1., etc.)
            var candidate = pg.Words
                .Where(w => w.Bottom < questionBottomY - 2.0) // must be below question
                .Where(w => OptionMarkerRx.IsMatch(w.Text.Trim()))
                .OrderByDescending(w => w.Bottom) // closest to question = highest Y
                .FirstOrDefault();

            return candidate?.Bottom;
        }
        catch
        {
            return null;
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Page indexing
    // ─────────────────────────────────────────────────────────────────────────

    private static PageIndex BuildPageIndex(Page page)
    {
        var words = new List<WordEntry>();
        try
        {
            foreach (var w in page.GetWords())
                words.Add(new WordEntry(w.Text, w.BoundingBox.Bottom, w.BoundingBox.Top));
        }
        catch { /* partial extraction is fine */ }

        var normalizedText = NormalizeText(string.Join(" ", words.Select(w => w.Text)));

        return new PageIndex(page.Number, page.Width, page.Height, normalizedText, words, page);
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Question → page + Y-position
    // ─────────────────────────────────────────────────────────────────────────

    private static (int pageIndex, double questionBottomY)?
        FindQuestionLocation(string questionText, List<PageIndex> pages)
    {
        var normalized = NormalizeText(questionText);
        if (normalized.Length < MinMatchLength) return null;

        var prefix = normalized.Length > MatchPrefixLength
            ? normalized[..MatchPrefixLength]
            : normalized;

        var tokens = prefix
            .Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Where(t => t.Length >= 3)
            .Take(8)
            .ToArray();

        if (tokens.Length == 0) return null;

        for (int pi = 0; pi < pages.Count; pi++)
        {
            var pg = pages[pi];

            if (!pg.NormalizedText.Contains(tokens[0])) continue;

            int matches = tokens.Count(t => pg.NormalizedText.Contains(t));
            if (matches < Math.Max(2, tokens.Length * 0.6)) continue;

            var matchedWords = pg.Words
                .Where(w => tokens.Contains(NormalizeText(w.Text)))
                .ToList();

            if (matchedWords.Count == 0) continue;

            // questionBottomY = lowest Y of question text block
            // (in PDF coords: bottom-left origin, so Min = nearest to page bottom)
            var questionBottomY = matchedWords.Min(w => w.Bottom);
            return (pi, questionBottomY);
        }

        return null;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Process helper — runs an external command with a timeout
    // ─────────────────────────────────────────────────────────────────────────

    private static async Task<bool> RunProcessAsync(string exe, string args)
    {
        try
        {
            var psi = new ProcessStartInfo(exe, args)
            {
                RedirectStandardOutput = true,
                RedirectStandardError  = true,
                UseShellExecute        = false,
                CreateNoWindow         = true,
            };

            using var cts  = new CancellationTokenSource(TimeSpan.FromSeconds(20));
            using var proc = Process.Start(psi);
            if (proc is null) return false;

            await proc.WaitForExitAsync(cts.Token);
            return proc.ExitCode == 0;
        }
        catch
        {
            return false;
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Helpers
    // ─────────────────────────────────────────────────────────────────────────

    private static IEnumerable<IPdfImage> SafeGetImages(Page page)
    {
        try { return page.GetImages().ToList(); }
        catch { return []; }
    }

    private static string NormalizeText(string text) =>
        new string(text.ToLowerInvariant()
                       .Where(c => char.IsLetterOrDigit(c) || char.IsWhiteSpace(c))
                       .ToArray()).Trim();

    private static string ComputeHash(byte[] data) =>
        Convert.ToHexString(MD5.HashData(data));

    private static void SafeDelete(string path)
    {
        try { if (File.Exists(path)) File.Delete(path); } catch { }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Value types
    // ─────────────────────────────────────────────────────────────────────────

    private record PageIndex(
        int             Number,
        double          Width,
        double          Height,
        string          NormalizedText,
        List<WordEntry> Words,
        Page            Page);

    private record WordEntry(string Text, double Bottom, double Top);
}

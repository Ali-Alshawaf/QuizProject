using Microsoft.AspNetCore.Mvc;
using UglyToad.PdfPig;

namespace QuizPlatform.API.Controllers;

[ApiController]
[Route("api/pdf")]
public class PdfController : ControllerBase
{
    private const long MaxFileSizeBytes = 50L * 1024 * 1024;
    private static readonly byte[] PdfMagic = [0x25, 0x50, 0x44, 0x46];

    /* ── POST /api/pdf/validate ────────────────────────────────── */
    [HttpPost("validate")]
    [DisableRequestSizeLimit]
    public async Task<IActionResult> Validate(IFormFile? file)
    {
        if (file is null || file.Length == 0)
            return BadRequest(new { success = false, error_code = "FILE_REQUIRED",
                message = "Please upload a PDF file." });

        var ext = Path.GetExtension(file.FileName ?? "").ToLowerInvariant();
        var ct  = (file.ContentType ?? "").ToLowerInvariant();
        if (ext != ".pdf" && !ct.Contains("pdf"))
            return BadRequest(new { success = false, error_code = "INVALID_FILE_TYPE",
                message = "Only PDF files are allowed." });

        if (file.Length > MaxFileSizeBytes)
            return BadRequest(new { success = false, error_code = "FILE_TOO_LARGE",
                message = "The uploaded file exceeds the maximum allowed size of 50 MB." });

        using var ms = new MemoryStream();
        await file.CopyToAsync(ms);
        var bytes = ms.ToArray();

        if (bytes.Length < 4 || !bytes[..4].SequenceEqual(PdfMagic))
            return BadRequest(new { success = false, error_code = "INVALID_PDF",
                message = "The uploaded file does not appear to be a valid PDF." });

        try
        {
            using var doc = PdfDocument.Open(bytes);
            var pageCount = doc.NumberOfPages;

            if (pageCount == 0)
                return BadRequest(new { success = false, error_code = "EMPTY_PDF",
                    message = "The uploaded PDF contains no pages." });

            return Ok(new { success = true, pageCount, fileSizeBytes = file.Length, fileName = file.FileName });
        }
        catch
        {
            return BadRequest(new { success = false, error_code = "CORRUPTED_PDF",
                message = "The PDF file appears to be corrupted or unreadable." });
        }
    }

    /* ── POST /api/pdf/validate-split ──────────────────────────── */
    [HttpPost("validate-split")]
    public IActionResult ValidateSplit([FromBody] SplitValidationRequest req)
    {
        if (req is null)
            return BadRequest(new { success = false, error_code = "BAD_REQUEST",
                message = "Request body is required." });

        if (req.TotalPages <= 0)
            return BadRequest(new { success = false, error_code = "INVALID_PAGE_COUNT",
                message = "Total page count is invalid." });

        if (req.Mode == "range")
        {
            if (req.RangeFrom < 1)
                return BadRequest(new { success = false, error_code = "INVALID_START_PAGE",
                    message = "Start page must be greater than or equal to 1." });
            if (req.RangeTo > req.TotalPages)
                return BadRequest(new { success = false, error_code = "END_PAGE_EXCEEDS_TOTAL",
                    message = $"End page cannot exceed total PDF pages ({req.TotalPages})." });
            if (req.RangeFrom > req.RangeTo)
                return BadRequest(new { success = false, error_code = "INVALID_PAGE_RANGE",
                    message = "Start page cannot be greater than end page." });
        }
        else if (req.Mode == "equal")
        {
            if (req.EqualParts < 2)
                return BadRequest(new { success = false, error_code = "INVALID_PARTS",
                    message = "Please enter a valid number of parts (minimum 2)." });
            if (req.EqualParts > req.TotalPages)
                return BadRequest(new { success = false, error_code = "TOO_MANY_PARTS",
                    message = "Number of parts cannot exceed total pages." });
        }
        else if (req.Mode == "custom")
        {
            if (req.Segments is null || req.Segments.Count == 0)
                return BadRequest(new { success = false, error_code = "NO_SEGMENTS",
                    message = "Please define at least one custom segment." });

            foreach (var seg in req.Segments)
            {
                if (seg.From < 1)
                    return BadRequest(new { success = false, error_code = "INVALID_START_PAGE",
                        message = $"Segment \"{seg.Name}\": start page must be at least 1." });
                if (seg.To > req.TotalPages)
                    return BadRequest(new { success = false, error_code = "END_PAGE_EXCEEDS_TOTAL",
                        message = $"Segment \"{seg.Name}\": end page cannot exceed total pages ({req.TotalPages})." });
                if (seg.From > seg.To)
                    return BadRequest(new { success = false, error_code = "INVALID_PAGE_RANGE",
                        message = $"Segment \"{seg.Name}\": start page cannot be greater than end page." });
            }

            for (int i = 0; i < req.Segments.Count; i++)
                for (int j = i + 1; j < req.Segments.Count; j++)
                {
                    var a = req.Segments[i];
                    var b = req.Segments[j];
                    if (a.From <= b.To && b.From <= a.To)
                        return BadRequest(new { success = false, error_code = "OVERLAPPING_SEGMENTS",
                            message = "Custom segments cannot overlap." });
                }
        }
        else
        {
            return BadRequest(new { success = false, error_code = "INVALID_MODE",
                message = "Please select a valid split option." });
        }

        return Ok(new { success = true });
    }
}

public record SplitValidationRequest(
    string Mode,
    int TotalPages,
    int RangeFrom,
    int RangeTo,
    int EqualParts,
    List<SegmentInput>? Segments);

public record SegmentInput(string Name, int From, int To);

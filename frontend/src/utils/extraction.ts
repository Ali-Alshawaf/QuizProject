// Utilities for pulling plain text out of uploaded files in the browser.
// Dynamic imports keep the initial bundle small.

type ExtractionResult = { text: string; isImage: boolean };

export async function extractTextFromFile(file: File): Promise<ExtractionResult> {
  const name = file.name.toLowerCase();
  const ext = name.split('.').pop() || '';

  // Images — OCR via Tesseract
  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|tiff?)$/.test(name)) {
    const Tesseract = await import('tesseract.js');
    const { data: { text } } = await Tesseract.recognize(file, 'eng');
    return { text, isImage: true };
  }

  // PDF — parallel page extraction for speed
  if (ext === 'pdf') {
    const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf');
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

    // Load all pages concurrently
    const pageNumbers = Array.from({ length: pdf.numPages }, (_, i) => i + 1);
    const pageTexts = await Promise.all(
      pageNumbers.map(async (pageNum) => {
        const page = await pdf.getPage(pageNum);
        const content = await page.getTextContent();
        return content.items.map((item: any) => item.str).join(' ');
      })
    );

    return { text: pageTexts.join('\n'), isImage: false };
  }

  // DOCX
  if (ext === 'docx') {
    const mammoth = await import('mammoth');
    const arrayBuffer = await file.arrayBuffer();
    const { value } = await mammoth.extractRawText({ arrayBuffer });
    return { text: value, isImage: false };
  }

  // Plain text / everything else
  const text = await file.text();
  return { text, isImage: false };
}

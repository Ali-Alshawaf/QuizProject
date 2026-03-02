// utilities for pulling plain text out of uploaded files in the browser

// note: the library imports are dynamic in order to keep the initial bundle small.

type ExtractionResult = { text: string; isImage: boolean };

export async function extractTextFromFile(file: File): Promise<ExtractionResult> {
  const name = file.name.toLowerCase();
  const ext = name.split('.').pop() || '';

  // image types -> OCR
  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|tiff?)$/.test(name)) {
    const Tesseract = await import('tesseract.js');
    // simple API that downloads the worker and language automatically
    const { data: { text } } = await Tesseract.recognize(file, 'eng');
    return { text, isImage: true };
  }

  if (ext === 'pdf') {
    // pdfjs-dist has a big worker; using the legacy build includes the worker in the
    // bundle which avoids having to configure `workerSrc` manually.
    const pdfjsLib = await import('pdfjs-dist/legacy/build/pdf');
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let text = '';
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const pageText = content.items.map((item: any) => item.str).join(' ');
      text += pageText + '\n';
    }
    return { text, isImage: false };
  }

  if (ext === 'docx') {
    const mammoth = await import('mammoth');
    const arrayBuffer = await file.arrayBuffer();
    const { value } = await mammoth.extractRawText({ arrayBuffer });
    return { text: value, isImage: false };
  }

  // everything else we treat as plain text
  const text = await file.text();
  return { text, isImage: false };
}

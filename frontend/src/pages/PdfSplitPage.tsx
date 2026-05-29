import { useState, useRef, useCallback, useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faFilePdf, faUpload, faScissors, faDownload, faEye,
  faPlus, faTrash, faCheckCircle, faSpinner, faLayerGroup,
  faChevronLeft, faChevronRight, faShieldAlt, faArrowRotateRight,
  faExclamationTriangle,
} from '@fortawesome/free-solid-svg-icons';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import axios from 'axios';

/* ══════════════════════════════════════════════════════════════ */
/*  Constants                                                      */
/* ══════════════════════════════════════════════════════════════ */
const MAX_FILE_MB    = 50;
const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;
const THUMB_WIDTH    = 110;
const PREVIEW_WIDTH  = 900;
const PDF_WORKER_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

/* ══════════════════════════════════════════════════════════════ */
/*  Types                                                          */
/* ══════════════════════════════════════════════════════════════ */
type SplitMode = 'range' | 'equal' | 'custom';

interface CustomSegment { id: number; name: string; from: number; to: number; }
interface GeneratedSegment { name: string; from: number; to: number; blob: Blob; }
type PdfjsDoc = { numPages: number; getPage: (n: number) => Promise<any> };

/* ══════════════════════════════════════════════════════════════ */
/*  pdfjs helpers                                                  */
/* ══════════════════════════════════════════════════════════════ */
async function getPdfjs() {
  const m = await import('pdfjs-dist/legacy/build/pdf');
  if (!m.GlobalWorkerOptions.workerSrc) m.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;
  return m;
}
async function openDoc(bytes: ArrayBuffer): Promise<PdfjsDoc> {
  const m = await getPdfjs();
  return m.getDocument({ data: bytes }).promise as Promise<PdfjsDoc>;
}
async function renderToCanvas(
  doc: PdfjsDoc, pageNum: number, canvas: HTMLCanvasElement, width: number
) {
  const page     = await doc.getPage(pageNum);
  const scale    = width / page.getViewport({ scale: 1 }).width;
  const viewport = page.getViewport({ scale });
  canvas.width  = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
}
async function renderToDataUrl(doc: PdfjsDoc, pageNum: number, width = THUMB_WIDTH): Promise<string> {
  const canvas = document.createElement('canvas');
  await renderToCanvas(doc, pageNum, canvas, width);
  return canvas.toDataURL('image/jpeg', 0.78);
}

/* ══════════════════════════════════════════════════════════════ */
/*  Component                                                      */
/* ══════════════════════════════════════════════════════════════ */
export default function PdfSplitPage() {
  const { lang, isRtl } = useLang();
  const tr = useT(lang);
  const ar = lang === 'ar';

  /* ── File / PDF ── */
  const [file, setFile]               = useState<File | null>(null);
  const [pdfBytes, setPdfBytes]       = useState<ArrayBuffer | null>(null);
  const [totalPages, setTotalPages]   = useState(0);
  const [loadingPdf, setLoadingPdf]   = useState(false);
  const [dragOver, setDragOver]       = useState(false);
  const [backendOk, setBackendOk]     = useState(false);
  const pdfDocRef                     = useRef<PdfjsDoc | null>(null);
  const fileInputRef                  = useRef<HTMLInputElement>(null);

  /* ── Thumbnails (lazy, all pages) ── */
  const [thumbMap, setThumbMap]       = useState<Map<number, string>>(new Map());
  const thumbRendering                = useRef<Set<number>>(new Set());
  const thumbObserver                 = useRef<IntersectionObserver | null>(null);

  /* ── Page-preview modal ── */
  const [pageModal, setPageModal]     = useState<number | null>(null);
  const [pageModalLoading, setPageModalLoading] = useState(false);
  const [pageModalError, setPageModalError]     = useState('');
  const pageCanvasRef                 = useRef<HTMLCanvasElement | null>(null);

  /* ── Split options ── */
  const [mode, setMode]               = useState<SplitMode>('range');
  const [rangeFrom, setRangeFrom]     = useState(1);
  const [rangeTo, setRangeTo]         = useState(1);
  const [equalParts, setEqualParts]   = useState(2);
  const [customSegs, setCustomSegs]   = useState<CustomSegment[]>([{ id: 1, name: '', from: 1, to: 1 }]);
  const segIdCounter                  = useRef(2);

  /* ── Generate ── */
  const [generating, setGenerating]   = useState(false);
  const [segments, setSegments]       = useState<GeneratedSegment[]>([]);

  /* ── Segment-preview modal (canvas – no blob iframe) ── */
  const [segModal, setSegModal]       = useState<GeneratedSegment | null>(null);
  const [segDoc, setSegDoc]           = useState<PdfjsDoc | null>(null);
  const [segPage, setSegPage]         = useState(1);
  const [segModalLoading, setSegModalLoading] = useState(false);
  const [segModalError, setSegModalError]     = useState('');
  const segCanvasRef                  = useRef<HTMLCanvasElement | null>(null);

  /* ── Errors ── */
  const [uploadError, setUploadError] = useState('');
  const [splitError, setSplitError]   = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [validating, setValidating]   = useState(false);

  /* ══ Thumbnail lazy-loading ══════════════════════════════════ */
  const setupObserver = useCallback((doc: PdfjsDoc) => {
    thumbObserver.current?.disconnect();
    const obs = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const p = parseInt((entry.target as HTMLElement).dataset.page ?? '0', 10);
        if (!p || thumbRendering.current.has(p)) return;
        thumbRendering.current.add(p);
        renderToDataUrl(doc, p).then(url => {
          setThumbMap(prev => new Map(prev).set(p, url));
        }).catch(() => thumbRendering.current.delete(p));
      });
    }, { rootMargin: '300px 0px', threshold: 0 });
    thumbObserver.current = obs;
    return obs;
  }, []);

  const thumbElRef = useCallback((el: HTMLElement | null, pageNum: number) => {
    if (!el || !thumbObserver.current) return;
    el.dataset.page = String(pageNum);
    thumbObserver.current.observe(el);
  }, []);

  useEffect(() => () => thumbObserver.current?.disconnect(), []);

  /* ══ Page-preview canvas rendering ══════════════════════════ */
  const renderPageModal = useCallback(async (pageNum: number) => {
    if (!pdfDocRef.current || !pageCanvasRef.current) return;
    setPageModalLoading(true);
    setPageModalError('');
    try {
      await renderToCanvas(pdfDocRef.current, pageNum, pageCanvasRef.current, PREVIEW_WIDTH);
    } catch {
      setPageModalError(ar
        ? 'تعذر عرض هذه الصفحة. يرجى المحاولة مرة أخرى.'
        : 'Unable to render this page. Please try again.');
    } finally {
      setPageModalLoading(false);
    }
  }, [ar]);

  useEffect(() => {
    if (pageModal !== null) renderPageModal(pageModal);
  }, [pageModal, renderPageModal]);

  /* ══ Segment-preview canvas rendering ═══════════════════════ */
  useEffect(() => {
    if (!segDoc || !segCanvasRef.current) return;
    setSegModalLoading(true);
    setSegModalError('');
    renderToCanvas(segDoc, segPage, segCanvasRef.current, PREVIEW_WIDTH)
      .then(() => setSegModalLoading(false))
      .catch(() => {
        setSegModalError(ar
          ? 'تعذر عرض معاينة الملف.'
          : 'Preview is unavailable for this file. Please regenerate and try again.');
        setSegModalLoading(false);
      });
  }, [segDoc, segPage, ar]);

  /* ══ File loading ════════════════════════════════════════════ */
  const loadFile = useCallback(async (f: File) => {
    /* ── Frontend pre-checks ── */
    if (!f.type.includes('pdf') && !f.name.toLowerCase().endsWith('.pdf')) {
      setUploadError(ar ? 'مسموح بملفات PDF فقط.' : 'Only PDF files are allowed.');
      return;
    }
    if (f.size === 0) {
      setUploadError(ar ? 'الملف فارغ.' : 'The file is empty. Please choose a valid file.');
      return;
    }
    if (f.size > MAX_FILE_BYTES) {
      setUploadError(ar
        ? `حجم الملف يتجاوز الحد المسموح (${MAX_FILE_MB} MB).`
        : `The uploaded file exceeds the maximum allowed size of ${MAX_FILE_MB} MB.`);
      return;
    }

    setUploadError('');
    setSplitError('');
    setFieldErrors({});
    setSegments([]);
    setTotalPages(0);
    setThumbMap(new Map());
    thumbRendering.current.clear();
    thumbObserver.current?.disconnect();
    thumbObserver.current = null;
    setBackendOk(false);
    pdfDocRef.current = null;
    setFile(f);
    setLoadingPdf(true);

    try {
      const bytes = await f.arrayBuffer();

      /* ── Magic bytes check ── */
      const h = new Uint8Array(bytes, 0, 4);
      if (h[0] !== 0x25 || h[1] !== 0x50 || h[2] !== 0x44 || h[3] !== 0x46) {
        setUploadError(ar
          ? 'الملف لا يبدو ملف PDF صحيح.'
          : 'The file does not appear to be a valid PDF.');
        setFile(null);
        return;
      }

      setPdfBytes(bytes);

      /* ── Backend validation ── */
      setValidating(true);
      try {
        const fd = new FormData();
        fd.append('file', f);
        await axios.post('/api/pdf/validate', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        setBackendOk(true);
      } catch (err: any) {
        const msg = err?.response?.data?.message;
        setUploadError(msg ?? (ar
          ? 'فشل التحقق من الملف على الخادم.'
          : 'Server-side validation failed. Please try a different file.'));
        setFile(null);
        return;
      } finally {
        setValidating(false);
      }

      /* ── pdfjs parse & thumbnails ── */
      const doc = await openDoc(bytes.slice(0));
      const n   = doc.numPages;
      if (n === 0) {
        setUploadError(ar ? 'ملف PDF لا يحتوي على صفحات.' : 'The uploaded PDF contains no pages.');
        setFile(null);
        return;
      }

      pdfDocRef.current = doc;
      setTotalPages(n);
      setRangeFrom(1);
      setRangeTo(n);
      setEqualParts(Math.min(2, n));
      setCustomSegs([{ id: 1, name: '', from: 1, to: Math.ceil(n / 2) }]);
      setupObserver(doc);

    } catch (err) {
      console.error('PDF load error:', err);
      setUploadError(ar
        ? 'فشل تحليل ملف PDF. يبدو أن الملف تالف أو غير مدعوم.'
        : 'The PDF file appears to be corrupted or unreadable.');
      setFile(null);
    } finally {
      setLoadingPdf(false);
    }
  }, [ar, setupObserver]);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) loadFile(f);
    e.target.value = '';
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f) loadFile(f);
  };

  /* ══ Segment helpers ═════════════════════════════════════════ */
  const addSegment = () => {
    const id = segIdCounter.current++;
    setCustomSegs(p => [...p, { id, name: '', from: 1, to: totalPages }]);
  };
  const removeSegment = (id: number) => setCustomSegs(p => p.filter(s => s.id !== id));
  const updateSegment = (id: number, field: keyof CustomSegment, value: string | number) =>
    setCustomSegs(p => p.map(s => s.id === id ? { ...s, [field]: value } : s));

  /* ══ Validation ══════════════════════════════════════════════ */
  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (mode === 'range') {
      if (!rangeFrom || rangeFrom < 1)
        e.rangeFrom = ar ? 'صفحة البداية مطلوبة وتكون 1 على الأقل.' : 'Start page is required and must be at least 1.';
      if (!rangeTo)
        e.rangeTo = ar ? 'صفحة النهاية مطلوبة.' : 'End page is required.';
      else if (rangeTo > totalPages)
        e.rangeTo = ar ? `لا تتجاوز ${totalPages} صفحة.` : `End page cannot exceed ${totalPages} (total pages).`;
      if (rangeFrom > rangeTo && !e.rangeFrom)
        e.rangeFrom = ar ? 'صفحة البداية أكبر من النهاية.' : 'Start page cannot be greater than end page.';
    } else if (mode === 'equal') {
      if (!equalParts || equalParts < 2)
        e.equalParts = ar ? 'أدخل عدد أجزاء صحيحاً (الحد الأدنى 2).' : 'Please enter a valid number of parts (minimum 2).';
      else if (equalParts > totalPages)
        e.equalParts = ar ? 'عدد الأجزاء لا يتجاوز عدد الصفحات.' : 'Number of parts cannot exceed total pages.';
    } else {
      if (!customSegs.length)
        e.custom = ar ? 'أضف جزءاً واحداً على الأقل.' : 'Please define at least one custom segment.';
      customSegs.forEach(seg => {
        const k = `seg_${seg.id}`;
        if (Number(seg.from) < 1) e[`${k}_from`] = ar ? 'البداية ≥ 1.' : 'Start page must be ≥ 1.';
        if (Number(seg.to) > totalPages) e[`${k}_to`] = ar ? `النهاية ≤ ${totalPages}.` : `End page ≤ ${totalPages}.`;
        if (Number(seg.from) > Number(seg.to)) e[`${k}_from`] = ar ? 'البداية أكبر من النهاية.' : 'Start > end.';
      });
      for (let i = 0; i < customSegs.length; i++)
        for (let j = i + 1; j < customSegs.length; j++) {
          const a = customSegs[i], b = customSegs[j];
          if (Number(a.from) <= Number(b.to) && Number(b.from) <= Number(a.to)) {
            e[`seg_${a.id}_overlap`] = ar ? 'الأجزاء المخصصة لا تتداخل.' : 'Custom segments cannot overlap.';
            e[`seg_${b.id}_overlap`] = ' ';
          }
        }
    }
    setFieldErrors(e);
    return !Object.keys(e).length;
  };

  /* ══ Split generation ════════════════════════════════════════ */
  const generateSplits = async () => {
    if (!pdfBytes || !pdfDocRef.current) {
      setSplitError(ar ? 'يرجى رفع ملف PDF أولاً.' : 'Please upload a PDF file first.');
      return;
    }
    if (totalPages === 0) {
      setSplitError(ar ? 'لم يتم قراءة صفحات الملف.' : 'Page count could not be read. Try re-uploading.');
      return;
    }
    if (!validate()) return;

    setSplitError('');
    setGenerating(true);
    setSegments([]);

    try {
      /* backend split-validation */
      try {
        await axios.post('/api/pdf/validate-split', {
          mode, totalPages, rangeFrom, rangeTo, equalParts,
          segments: customSegs.map(s => ({ name: s.name, from: Number(s.from), to: Number(s.to) })),
        });
      } catch (err: any) {
        const msg = err?.response?.data?.message;
        setSplitError(msg ?? (ar ? 'فشل التحقق من إعدادات التقسيم.' : 'Split validation failed on the server.'));
        return;
      }

      const { PDFDocument } = await import('pdf-lib');
      let ranges: { name: string; from: number; to: number }[] = [];

      if (mode === 'range') {
        ranges = [{ name: `${ar ? 'صفحات' : 'Pages'} ${rangeFrom}–${rangeTo}`, from: rangeFrom, to: rangeTo }];
      } else if (mode === 'equal') {
        const parts = Math.max(2, Math.min(equalParts, totalPages));
        const size  = Math.ceil(totalPages / parts);
        for (let i = 0; i < parts; i++) {
          const from = i * size + 1;
          const to   = Math.min((i + 1) * size, totalPages);
          if (from <= to)
            ranges.push({ name: `${ar ? 'الجزء' : 'Part'} ${i + 1} (${ar ? 'ص' : 'p.'}${from}–${to})`, from, to });
        }
      } else {
        for (const seg of customSegs) {
          const from = Math.max(1, Number(seg.from));
          const to   = Math.min(totalPages, Number(seg.to));
          ranges.push({ name: seg.name.trim() || `${ar ? 'الجزء' : 'Segment'} (p.${from}–${to})`, from, to });
        }
      }

      const srcDoc    = await PDFDocument.load(pdfBytes);
      const generated: GeneratedSegment[] = [];
      for (const r of ranges) {
        const newDoc  = await PDFDocument.create();
        const idxs    = Array.from({ length: r.to - r.from + 1 }, (_, i) => r.from - 1 + i);
        const copied  = await newDoc.copyPages(srcDoc, idxs);
        copied.forEach(p => newDoc.addPage(p));
        const bytes2  = await newDoc.save();
        generated.push({ name: r.name, from: r.from, to: r.to, blob: new Blob([bytes2], { type: 'application/pdf' }) });
      }
      setSegments(generated);
    } catch (err) {
      setSplitError(ar ? 'حدث خطأ أثناء تقسيم الملف.' : 'An error occurred while splitting the PDF.');
      console.error(err);
    } finally {
      setGenerating(false);
    }
  };

  const downloadSegment = (seg: GeneratedSegment) => {
    const url = URL.createObjectURL(seg.blob);
    const a   = document.createElement('a');
    a.href     = url;
    a.download = `${(file?.name ?? 'document').replace('.pdf', '')}_${seg.name.replace(/[^a-zA-Z0-9_\u0600-\u06FF]/g, '_')}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const openSegPreview = async (seg: GeneratedSegment) => {
    setSegModal(seg);
    setSegPage(1);
    setSegDoc(null);
    setSegModalLoading(true);
    setSegModalError('');
    try {
      const bytes = await seg.blob.arrayBuffer();
      const doc   = await openDoc(bytes);
      setSegDoc(doc);
    } catch {
      setSegModalError(ar
        ? 'تعذر فتح معاينة الملف. يرجى إعادة التقسيم والمحاولة مرة أخرى.'
        : 'Unable to open preview. Please regenerate the split file and try again.');
      setSegModalLoading(false);
    }
  };

  /* ══ Shared input style ══════════════════════════════════════ */
  const numInput = (extra?: React.CSSProperties): React.CSSProperties => ({
    width: 90, padding: '.4rem .6rem',
    border: '1.5px solid var(--border-default)',
    borderRadius: 9, background: 'var(--surface)',
    color: 'var(--text-primary)', fontFamily: 'var(--font)',
    fontSize: '.88rem', outline: 'none',
    ...extra,
  });
  const fieldErr = (key: string) =>
    fieldErrors[key] ? (
      <p style={{ color: 'var(--rose-500)', fontSize: '.73rem', margin: '.25rem 0 0', display: 'flex', alignItems: 'center', gap: '.3rem' }}>
        <FontAwesomeIcon icon={faExclamationTriangle} style={{ fontSize: '.65rem' }} />
        {fieldErrors[key]}
      </p>
    ) : null;

  /* ══════════════════════════════════════════════════════════════
     RENDER
  ══════════════════════════════════════════════════════════════ */
  return (
    <div className="page" dir={isRtl ? 'rtl' : 'ltr'}>
      <style>{`
        .pdfsp-upload {
          border: 2.5px dashed var(--border-default);
          border-radius: var(--radius-xl);
          transition: border-color .2s, background .2s;
          cursor: pointer;
        }
        .pdfsp-upload:hover, .pdfsp-upload.drag-over {
          border-color: var(--primary);
          background: color-mix(in srgb, var(--primary) 5%, transparent);
        }
        .pdfsp-tab {
          padding: .45rem 1rem; border-radius: 9px;
          border: 1.5px solid var(--border-default);
          background: var(--surface); color: var(--text-muted);
          cursor: pointer; font-size: .82rem; font-weight: 600;
          font-family: var(--font); transition: all .15s;
        }
        .pdfsp-tab.active {
          border-color: var(--primary);
          background: color-mix(in srgb, var(--primary) 10%, transparent);
          color: var(--primary);
        }
        .pdfsp-tab:hover:not(.active) { border-color: var(--border-strong); color: var(--text-secondary); }
        .pdfsp-thumb-wrap {
          border-radius: 8px; border: 2px solid var(--border-default);
          overflow: hidden; box-shadow: var(--shadow-sm);
          cursor: pointer; transition: transform .15s, box-shadow .15s, border-color .15s;
          position: relative; flex-shrink: 0;
          background: var(--background-subtle);
        }
        .pdfsp-thumb-wrap:hover { transform: translateY(-2px); box-shadow: var(--shadow-md); border-color: var(--primary); }
        .pdfsp-thumb-wrap.selected { border-color: var(--primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 30%, transparent); }
        .pdfsp-thumb-placeholder {
          display: flex; align-items: center; justify-content: center;
          background: var(--background-subtle);
        }
        .pdfsp-seg-card {
          background: var(--surface); border: 1.5px solid var(--border-default);
          border-radius: var(--radius-lg); padding: 1rem 1.25rem;
          display: flex; align-items: center; gap: 1rem; transition: border-color .15s;
        }
        .pdfsp-seg-card:hover { border-color: var(--primary); }
        .pdfsp-canvas-wrap {
          flex: 1; overflow: auto; display: flex; align-items: flex-start; justify-content: center;
          padding: 1rem; background: var(--background-subtle);
        }
        .pdfsp-canvas-wrap canvas { max-width: 100%; height: auto; display: block;
          border-radius: 4px; box-shadow: var(--shadow-lg); }
        .pdfsp-modal-overlay {
          position: fixed; inset: 0; background: rgba(0,0,0,.65);
          backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
          z-index: 9999; display: flex; align-items: center; justify-content: center;
          padding: 1rem;
        }
        .pdfsp-modal-panel {
          background: var(--surface); border: 1.5px solid var(--border-default);
          border-radius: var(--radius-xl); width: min(96vw, 960px);
          height: min(90vh, 860px); display: flex; flex-direction: column;
          overflow: hidden; box-shadow: var(--shadow-xl);
        }
        .pdfsp-field-err {
          color: var(--rose-500); font-size: .73rem; margin: .25rem 0 0;
          display: flex; align-items: center; gap: .3rem;
        }
        input[type=number]::-webkit-inner-spin-button { opacity: .6; }
      `}</style>

      <div style={{ maxWidth: 900, margin: '0 auto' }}>

        {/* ── Page header ─────────────────────────────────────── */}
        <div style={{ marginBottom: '2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '.5rem' }}>
            <div style={{
              width: 48, height: 48, borderRadius: 14, flexShrink: 0,
              background: 'linear-gradient(135deg, var(--rose-500), var(--indigo-600))',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 6px 18px rgba(244,63,94,.25)',
            }}>
              <FontAwesomeIcon icon={faScissors} style={{ color: 'white', fontSize: '1.1rem' }} />
            </div>
            <div>
              <h1 style={{ fontSize: 'clamp(1.4rem,3vw,1.9rem)', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                {tr.pdfSplitterTitle}
              </h1>
              <p style={{ color: 'var(--text-muted)', fontSize: '.88rem', margin: 0 }}>{tr.pdfSplitterSub}</p>
            </div>
          </div>
        </div>

        {/* ── Upload zone ─────────────────────────────────────── */}
        <div
          className={`pdfsp-upload${dragOver ? ' drag-over' : ''}`}
          style={{ padding: 'clamp(1.75rem,4vw,2.75rem)', textAlign: 'center', marginBottom: uploadError ? '.75rem' : '1.5rem' }}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={e => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
        >
          <input ref={fileInputRef} type="file" accept=".pdf,application/pdf"
            style={{ display: 'none' }} onChange={onFileChange} />

          {loadingPdf || validating ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '.75rem' }}>
              <FontAwesomeIcon icon={faSpinner} spin style={{ fontSize: '2.25rem', color: 'var(--primary)' }} />
              <p style={{ color: 'var(--text-muted)', fontWeight: 600, margin: 0 }}>
                {validating
                  ? (ar ? 'التحقق من الملف على الخادم...' : 'Validating on server…')
                  : (ar ? 'جارٍ تحليل الملف...' : 'Analysing PDF…')}
              </p>
            </div>
          ) : file ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '.65rem' }}>
              <div style={{
                width: 56, height: 56, borderRadius: 16,
                background: 'linear-gradient(135deg, var(--rose-500), var(--indigo-600))',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 6px 18px rgba(244,63,94,.22)',
              }}>
                <FontAwesomeIcon icon={faFilePdf} style={{ color: 'white', fontSize: '1.4rem' }} />
              </div>
              <div>
                <p style={{ fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 .2rem', fontSize: '.95rem', wordBreak: 'break-all' }}>
                  {file.name}
                </p>
                <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '.82rem' }}>
                  {totalPages} {ar ? 'صفحة' : 'pages'} · {(file.size / 1024 / 1024).toFixed(2)} MB
                </p>
              </div>
              {backendOk && (
                <span style={{
                  display: 'inline-flex', alignItems: 'center', gap: '.35rem',
                  background: 'color-mix(in srgb, var(--emerald-500) 12%, transparent)',
                  color: 'var(--emerald-500)', border: '1.5px solid color-mix(in srgb, var(--emerald-500) 30%, transparent)',
                  borderRadius: 99, padding: '.2rem .75rem', fontSize: '.75rem', fontWeight: 700,
                }}>
                  <FontAwesomeIcon icon={faShieldAlt} />
                  {ar ? 'تم التحقق من الملف' : 'Server-validated'}
                </span>
              )}
              <p style={{ color: 'var(--primary)', fontSize: '.8rem', fontWeight: 600, margin: 0 }}>
                {ar ? 'انقر لتغيير الملف' : 'Click to change file'}
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '.75rem' }}>
              <div style={{
                width: 64, height: 64, borderRadius: 18,
                background: 'var(--background-subtle)', border: '2px solid var(--border-default)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <FontAwesomeIcon icon={faUpload} style={{ fontSize: '1.6rem', color: 'var(--text-muted)' }} />
              </div>
              <div>
                <p style={{ fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 .25rem' }}>{tr.dragDropPdf}</p>
                <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '.82rem' }}>{tr.pdfOnly} · {ar ? `الحد الأقصى ${MAX_FILE_MB} MB` : `Max ${MAX_FILE_MB} MB`}</p>
              </div>
            </div>
          )}
        </div>

        {/* ── Upload error ── */}
        {uploadError && (
          <div className="alert alert-error" style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '.5rem' }}>
            <FontAwesomeIcon icon={faExclamationTriangle} />
            {uploadError}
          </div>
        )}

        {/* ── Thumbnails grid (ALL pages, lazy) ─────────────── */}
        {totalPages > 0 && (
          <div style={{ marginBottom: '1.5rem' }}>
            <p style={{
              fontSize: '.72rem', fontWeight: 700, letterSpacing: '.08em',
              textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '.75rem',
            }}>
              {ar ? 'معاينة الصفحات' : 'Page Preview'} · {totalPages} {ar ? 'صفحة' : 'pages'}
              <span style={{ fontWeight: 400, textTransform: 'none', marginInlineStart: '.4em' }}>
                {ar ? '— انقر على أي صفحة لمعاينتها' : '— click any page to preview it'}
              </span>
            </p>
            <div style={{
              display: 'flex', flexWrap: 'wrap', gap: '.55rem',
              maxHeight: totalPages > 24 ? 360 : undefined,
              overflowY: totalPages > 24 ? 'auto' : undefined,
              paddingBottom: '.5rem', scrollbarWidth: 'thin',
            }}>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                <div
                  key={p}
                  className={`pdfsp-thumb-wrap${pageModal === p ? ' selected' : ''}`}
                  style={{ width: THUMB_WIDTH }}
                  ref={el => thumbElRef(el, p)}
                  onClick={() => setPageModal(p)}
                  title={ar ? `صفحة ${p}` : `Page ${p}`}
                >
                  {thumbMap.has(p) ? (
                    <div style={{ position: 'relative' }}>
                      <img src={thumbMap.get(p)} alt={`page ${p}`}
                        style={{ width: THUMB_WIDTH, height: 'auto', display: 'block' }} />
                      <div style={{
                        position: 'absolute', bottom: 3, insetInlineEnd: 4,
                        background: 'rgba(0,0,0,.62)', color: 'white',
                        fontSize: '.6rem', fontWeight: 700, borderRadius: 4, padding: '1px 5px',
                      }}>{p}</div>
                    </div>
                  ) : (
                    <div className="pdfsp-thumb-placeholder"
                      style={{ width: THUMB_WIDTH, height: Math.round(THUMB_WIDTH * 1.41) }}>
                      <FontAwesomeIcon icon={faSpinner} spin
                        style={{ color: 'var(--border-default)', fontSize: '.9rem' }} />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Split options ────────────────────────────────────── */}
        {file && !loadingPdf && !validating && (
          <div style={{
            background: 'var(--surface)', border: '1.5px solid var(--border-default)',
            borderRadius: 'var(--radius-xl)', padding: 'clamp(1.25rem,3vw,2rem)',
            marginBottom: '1.5rem', boxShadow: 'var(--shadow-sm)',
          }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 1.1rem' }}>
              {tr.splitOptions}
            </h2>

            {/* Mode tabs */}
            <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
              {(['range', 'equal', 'custom'] as SplitMode[]).map(m => (
                <button key={m}
                  className={`pdfsp-tab${mode === m ? ' active' : ''}`}
                  onClick={() => { setMode(m); setFieldErrors({}); }}>
                  {m === 'range' ? tr.splitByRange : m === 'equal' ? tr.splitEqually : tr.splitCustom}
                </button>
              ))}
            </div>

            {/* ── Range ── */}
            {mode === 'range' && (
              <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '.3rem' }}>
                    {tr.fromPage}
                  </label>
                  <input type="number" min={1} max={totalPages} value={rangeFrom} style={numInput()}
                    onChange={e => { setRangeFrom(Number(e.target.value)); setFieldErrors(p => ({ ...p, rangeFrom: '' })); }} />
                  {fieldErr('rangeFrom')}
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '.3rem' }}>
                    {tr.toPage}
                  </label>
                  <input type="number" min={1} max={totalPages} value={rangeTo} style={numInput()}
                    onChange={e => { setRangeTo(Number(e.target.value)); setFieldErrors(p => ({ ...p, rangeTo: '' })); }} />
                  {fieldErr('rangeTo')}
                </div>
                <div style={{ alignSelf: 'flex-end', color: 'var(--text-muted)', fontSize: '.82rem', paddingBottom: '.25rem' }}>
                  {ar ? `من إجمالي ${totalPages} صفحة` : `of ${totalPages} total pages`}
                </div>
              </div>
            )}

            {/* ── Equal ── */}
            {mode === 'equal' && (
              <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '.3rem' }}>
                    {tr.numberOfParts}
                  </label>
                  <input type="number" min={2} max={totalPages} value={equalParts} style={numInput()}
                    onChange={e => { setEqualParts(Math.max(2, Number(e.target.value))); setFieldErrors(p => ({ ...p, equalParts: '' })); }} />
                  {fieldErr('equalParts')}
                </div>
                <div style={{ alignSelf: 'flex-end', color: 'var(--text-muted)', fontSize: '.82rem', paddingBottom: '.25rem' }}>
                  {ar ? `≈ ${Math.ceil(totalPages / (equalParts || 2))} صفحة لكل جزء`
                      : `≈ ${Math.ceil(totalPages / (equalParts || 2))} pages per part`}
                </div>
              </div>
            )}

            {/* ── Custom ── */}
            {mode === 'custom' && (
              <div>
                {fieldErrors.custom && (
                  <p className="pdfsp-field-err" style={{ marginBottom: '.75rem' }}>
                    <FontAwesomeIcon icon={faExclamationTriangle} style={{ fontSize: '.65rem' }} />
                    {fieldErrors.custom}
                  </p>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '.65rem', marginBottom: '.75rem' }}>
                  {customSegs.map((seg, idx) => (
                    <div key={seg.id} style={{
                      background: 'var(--background-subtle)', border: '1.5px solid var(--border-subtle)',
                      borderRadius: 'var(--radius)', padding: '.85rem',
                    }}>
                      <div style={{ display: 'flex', gap: '.65rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                        <div style={{ flex: 2, minWidth: 120 }}>
                          <label style={{ display: 'block', fontSize: '.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '.3rem' }}>
                            {tr.segmentName}
                          </label>
                          <input type="text" className="input"
                            placeholder={`${ar ? 'الجزء' : 'Segment'} ${idx + 1}`}
                            value={seg.name} onChange={e => updateSegment(seg.id, 'name', e.target.value)} />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '.3rem' }}>
                            {tr.fromPage}
                          </label>
                          <input type="number" min={1} max={totalPages} style={numInput({ width: 80 })}
                            value={seg.from}
                            onChange={e => { updateSegment(seg.id, 'from', Number(e.target.value)); setFieldErrors(p => ({ ...p, [`seg_${seg.id}_from`]: '' })); }} />
                          {fieldErr(`seg_${seg.id}_from`)}
                          {fieldErr(`seg_${seg.id}_overlap`)}
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '.3rem' }}>
                            {tr.toPage}
                          </label>
                          <input type="number" min={1} max={totalPages} style={numInput({ width: 80 })}
                            value={seg.to}
                            onChange={e => { updateSegment(seg.id, 'to', Number(e.target.value)); setFieldErrors(p => ({ ...p, [`seg_${seg.id}_to`]: '' })); }} />
                          {fieldErr(`seg_${seg.id}_to`)}
                        </div>
                        {customSegs.length > 1 && (
                          <button onClick={() => removeSegment(seg.id)} style={{
                            background: 'var(--rose-50)', color: 'var(--rose-500)',
                            border: '1.5px solid var(--rose-200)', borderRadius: 9,
                            padding: '.4rem .7rem', cursor: 'pointer',
                            fontFamily: 'var(--font)', fontSize: '.78rem', fontWeight: 600,
                          }}>
                            <FontAwesomeIcon icon={faTrash} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <button onClick={addSegment} style={{
                  background: 'transparent', border: '1.5px dashed var(--border-default)',
                  borderRadius: 'var(--radius)', padding: '.55rem 1rem',
                  color: 'var(--text-muted)', cursor: 'pointer',
                  fontFamily: 'var(--font)', fontSize: '.82rem', fontWeight: 600,
                  display: 'flex', alignItems: 'center', gap: '.35rem',
                }}>
                  <FontAwesomeIcon icon={faPlus} /> {tr.addSegment}
                </button>
              </div>
            )}

            {/* Split-level error */}
            {splitError && (
              <div className="alert alert-error" style={{ marginTop: '1rem', display: 'flex', alignItems: 'center', gap: '.5rem' }}>
                <FontAwesomeIcon icon={faExclamationTriangle} /> {splitError}
              </div>
            )}
          </div>
        )}

        {/* ── Start Splitting CTA ──────────────────────────────── */}
        {file && !loadingPdf && !validating && (
          <div style={{ marginBottom: '1.75rem' }}>
            <button
              onClick={generateSplits}
              disabled={generating}
              style={{
                width: '100%',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '.65rem',
                background: generating
                  ? 'var(--background-subtle)'
                  : 'linear-gradient(135deg, var(--rose-500) 0%, var(--indigo-600) 100%)',
                border: generating ? '2px solid var(--border-default)' : 'none',
                borderRadius: 'var(--radius-xl)',
                padding: '1rem 2rem', cursor: generating ? 'not-allowed' : 'pointer',
                fontFamily: 'var(--font)', fontSize: '1.05rem', fontWeight: 800,
                color: generating ? 'var(--text-muted)' : 'white',
                boxShadow: generating ? 'none' : '0 6px 20px rgba(244,63,94,.30)',
                transition: 'all .2s',
              }}
            >
              {generating
                ? <><FontAwesomeIcon icon={faSpinner} spin style={{ fontSize: '1.1rem' }} /> {tr.generating2}</>
                : <><FontAwesomeIcon icon={faScissors} style={{ fontSize: '1.1rem' }} /> {ar ? 'بدء التقسيم' : 'Start Splitting'}</>}
            </button>
          </div>
        )}

        {/* ── Generated segments ───────────────────────────────── */}
        {segments.length > 0 && (
          <div>
            <p style={{
              fontSize: '.72rem', fontWeight: 700, letterSpacing: '.08em',
              textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '1rem',
              display: 'flex', alignItems: 'center', gap: '.5rem',
            }}>
              <FontAwesomeIcon icon={faCheckCircle} style={{ color: 'var(--emerald-500)' }} />
              {tr.segments} · {segments.length}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '.65rem' }}>
              {segments.map((seg, i) => (
                <div key={i} className="pdfsp-seg-card">
                  <div style={{
                    width: 44, height: 44, borderRadius: 12, flexShrink: 0,
                    background: 'linear-gradient(135deg, var(--rose-50), var(--indigo-50))',
                    border: '1.5px solid var(--border-default)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <FontAwesomeIcon icon={faLayerGroup} style={{ color: 'var(--primary)', fontSize: '1rem' }} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontWeight: 700, color: 'var(--text-primary)', margin: 0, fontSize: '.9rem',
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {seg.name}
                    </p>
                    <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '.78rem' }}>
                      {tr.pagesRange}: {seg.from}–{seg.to} · {seg.to - seg.from + 1} {ar ? 'صفحة' : 'pages'} · {(seg.blob.size / 1024).toFixed(0)} KB
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '.5rem', flexShrink: 0 }}>
                    <button onClick={() => openSegPreview(seg)} style={{
                      background: 'var(--background-subtle)', border: '1.5px solid var(--border-default)',
                      borderRadius: 9, padding: '.4rem .75rem', cursor: 'pointer',
                      fontFamily: 'var(--font)', fontSize: '.78rem', fontWeight: 600,
                      color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '.3rem',
                    }}>
                      <FontAwesomeIcon icon={faEye} /> {tr.previewSegment}
                    </button>
                    <button onClick={() => downloadSegment(seg)} style={{
                      background: 'linear-gradient(135deg, var(--rose-500), var(--indigo-600))',
                      border: 'none', borderRadius: 9, padding: '.4rem .75rem',
                      cursor: 'pointer', fontFamily: 'var(--font)',
                      fontSize: '.78rem', fontWeight: 600, color: 'white',
                      display: 'flex', alignItems: 'center', gap: '.3rem',
                      boxShadow: '0 2px 8px rgba(244,63,94,.2)',
                    }}>
                      <FontAwesomeIcon icon={faDownload} /> {tr.downloadSegment}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ══ Page-preview modal ═════════════════════════════════ */}
      {pageModal !== null && (
        <div className="pdfsp-modal-overlay" onClick={e => { if (e.target === e.currentTarget) setPageModal(null); }}>
          <div className="pdfsp-modal-panel" dir={isRtl ? 'rtl' : 'ltr'}>
            {/* Header */}
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '.85rem 1.25rem', borderBottom: '1px solid var(--border-subtle)', flexShrink: 0,
            }}>
              <p style={{ fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                {ar ? `صفحة ${pageModal} من ${totalPages}` : `Page ${pageModal} of ${totalPages}`}
              </p>
              <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center' }}>
                <button
                  onClick={() => setPageModal(p => (p !== null && p > 1 ? p - 1 : p))}
                  disabled={pageModal <= 1}
                  style={{
                    background: 'var(--background-subtle)', border: '1.5px solid var(--border-default)',
                    borderRadius: 8, padding: '.35rem .7rem', cursor: pageModal <= 1 ? 'default' : 'pointer',
                    opacity: pageModal <= 1 ? .4 : 1, color: 'var(--text-secondary)',
                  }}>
                  <FontAwesomeIcon icon={isRtl ? faChevronRight : faChevronLeft} />
                </button>
                <button
                  onClick={() => setPageModal(p => (p !== null && p < totalPages ? p + 1 : p))}
                  disabled={pageModal >= totalPages}
                  style={{
                    background: 'var(--background-subtle)', border: '1.5px solid var(--border-default)',
                    borderRadius: 8, padding: '.35rem .7rem', cursor: pageModal >= totalPages ? 'default' : 'pointer',
                    opacity: pageModal >= totalPages ? .4 : 1, color: 'var(--text-secondary)',
                  }}>
                  <FontAwesomeIcon icon={isRtl ? faChevronLeft : faChevronRight} />
                </button>
                <button onClick={() => setPageModal(null)} style={{
                  background: 'var(--background-subtle)', border: '1.5px solid var(--border-default)',
                  borderRadius: 8, padding: '.35rem .75rem', cursor: 'pointer',
                  color: 'var(--text-secondary)', fontWeight: 700,
                }}>✕</button>
              </div>
            </div>
            {/* Canvas */}
            <div className="pdfsp-canvas-wrap">
              {pageModalLoading && (
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <FontAwesomeIcon icon={faSpinner} spin style={{ fontSize: '2rem', color: 'var(--primary)' }} />
                </div>
              )}
              {pageModalError ? (
                <div style={{ textAlign: 'center', padding: '2rem' }}>
                  <p style={{ color: 'var(--rose-500)', fontWeight: 600 }}>{pageModalError}</p>
                  <button onClick={() => renderPageModal(pageModal)} style={{
                    marginTop: '1rem', background: 'var(--primary)', color: 'white',
                    border: 'none', borderRadius: 9, padding: '.5rem 1.2rem',
                    cursor: 'pointer', fontFamily: 'var(--font)', fontWeight: 600,
                    display: 'inline-flex', alignItems: 'center', gap: '.4rem',
                  }}>
                    <FontAwesomeIcon icon={faArrowRotateRight} /> {ar ? 'إعادة المحاولة' : 'Try again'}
                  </button>
                </div>
              ) : (
                <canvas ref={el => { pageCanvasRef.current = el; }} style={{ opacity: pageModalLoading ? 0 : 1 }} />
              )}
            </div>
          </div>
        </div>
      )}

      {/* ══ Segment-preview modal (canvas-based – no blob iframe) ══ */}
      {segModal && (
        <div className="pdfsp-modal-overlay" onClick={e => { if (e.target === e.currentTarget) { setSegModal(null); setSegDoc(null); } }}>
          <div className="pdfsp-modal-panel" dir={isRtl ? 'rtl' : 'ltr'}>
            {/* Header */}
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '.85rem 1.25rem', borderBottom: '1px solid var(--border-subtle)', flexShrink: 0,
            }}>
              <div>
                <p style={{ fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>{segModal.name}</p>
                {segDoc && (
                  <p style={{ color: 'var(--text-muted)', fontSize: '.78rem', margin: 0 }}>
                    {ar ? `صفحة ${segPage} من ${segDoc.numPages}` : `Page ${segPage} of ${segDoc.numPages}`}
                  </p>
                )}
              </div>
              <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center' }}>
                {segDoc && (
                  <>
                    <button
                      onClick={() => setSegPage(p => Math.max(1, p - 1))}
                      disabled={segPage <= 1}
                      style={{
                        background: 'var(--background-subtle)', border: '1.5px solid var(--border-default)',
                        borderRadius: 8, padding: '.35rem .7rem', cursor: segPage <= 1 ? 'default' : 'pointer',
                        opacity: segPage <= 1 ? .4 : 1, color: 'var(--text-secondary)',
                      }}>
                      <FontAwesomeIcon icon={isRtl ? faChevronRight : faChevronLeft} />
                    </button>
                    <button
                      onClick={() => setSegPage(p => Math.min(segDoc.numPages, p + 1))}
                      disabled={segPage >= segDoc.numPages}
                      style={{
                        background: 'var(--background-subtle)', border: '1.5px solid var(--border-default)',
                        borderRadius: 8, padding: '.35rem .7rem', cursor: segPage >= segDoc.numPages ? 'default' : 'pointer',
                        opacity: segPage >= segDoc.numPages ? .4 : 1, color: 'var(--text-secondary)',
                      }}>
                      <FontAwesomeIcon icon={isRtl ? faChevronLeft : faChevronRight} />
                    </button>
                  </>
                )}
                <button onClick={() => downloadSegment(segModal)} style={{
                  background: 'linear-gradient(135deg, var(--rose-500), var(--indigo-600))',
                  border: 'none', borderRadius: 9, padding: '.4rem .9rem',
                  cursor: 'pointer', fontFamily: 'var(--font)',
                  fontSize: '.82rem', fontWeight: 600, color: 'white',
                  display: 'flex', alignItems: 'center', gap: '.35rem',
                }}>
                  <FontAwesomeIcon icon={faDownload} /> {tr.downloadSegment}
                </button>
                <button onClick={() => { setSegModal(null); setSegDoc(null); }} style={{
                  background: 'var(--background-subtle)', border: '1.5px solid var(--border-default)',
                  borderRadius: 8, padding: '.35rem .75rem', cursor: 'pointer',
                  color: 'var(--text-secondary)', fontWeight: 700,
                }}>✕</button>
              </div>
            </div>
            {/* Canvas */}
            <div className="pdfsp-canvas-wrap" style={{ position: 'relative' }}>
              {segModalLoading && (
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2, background: 'var(--background-subtle)' }}>
                  <FontAwesomeIcon icon={faSpinner} spin style={{ fontSize: '2rem', color: 'var(--primary)' }} />
                </div>
              )}
              {segModalError ? (
                <div style={{ textAlign: 'center', padding: '2rem' }}>
                  <p style={{ color: 'var(--rose-500)', fontWeight: 600 }}>{segModalError}</p>
                </div>
              ) : (
                <canvas ref={el => { segCanvasRef.current = el; }} style={{ opacity: segModalLoading ? 0 : 1 }} />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

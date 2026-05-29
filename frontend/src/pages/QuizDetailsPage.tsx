import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { quizApi, attemptApi } from '../services/api';
import { normalizeImageUrl } from '../utils/answers';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import { useAuth } from '../context/AuthContext';
import ShareQuizModal from '../components/ShareQuizModal';
import ResultsModal from '../components/ResultsModal';
import type { QuizDetail } from '../types';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faClipboardList, faArrowLeft, faFileLines, faLink,
  faPen, faChartBar, faPlay, faClock,
  faBullseye, faShieldHalved, faCircleQuestion, faArrowRight,
} from '@fortawesome/free-solid-svg-icons';
import { swalError, swalSuccess } from '../utils/swal';

export default function QuizDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { lang } = useLang();
  const tr = useT(lang);
  const { isAuthenticated, userId } = useAuth();

  const downloadPdf = () => {
    if (!quiz) return;
    const isArabic = lang === 'ar';

    // ── 1. Snapshot the active theme and force light mode ──────────────────────
    const root = document.documentElement;
    const previousTheme = root.getAttribute('data-theme');
    root.removeAttribute('data-theme');            // strip dark theme for capture

    // ── 2. Build the print-safe content div with explicit light-mode styles ────
    const contentDiv = document.createElement('div');
    Object.assign(contentDiv.style, {
      width:       '800px',
      padding:     '40px',
      fontFamily:  'Arial, sans-serif',
      direction:   isArabic ? 'rtl' : 'ltr',
      fontSize:    '14px',
      background:  '#ffffff',
      color:       '#111111',
      lineHeight:  '1.6',
      position:    'fixed',
      top:         '-9999px',
      left:        '-9999px',
    });

    const answerLabel = isArabic ? 'الإجابة' : 'Answer';
    contentDiv.innerHTML = `
      <div style="border-bottom: 3px solid #4f46e5; padding-bottom: 16px; margin-bottom: 24px;">
        <h1 style="font-size: 22px; font-weight: 700; color: #1e1b4b; margin: 0 0 4px;">
          ${quiz.title}
        </h1>
        ${quiz.description
          ? `<p style="font-size: 13px; color: #555; margin: 0;">${quiz.description}</p>`
          : ''}
      </div>
      ${quiz.questions.map((q, i) => `
        <div style="margin-bottom: 20px; padding: 12px 16px; background: #f8f8ff;
                    border: 1px solid #e0e0f0; border-radius: 6px;">
          <p style="font-weight: 700; color: #1e1b4b; margin: 0 0 8px; font-size: 14px;">
            ${i + 1}. ${q.questionText}
          </p>
          ${q.options.map((opt, oi) => {
            const isCorrect = opt === q.correctAnswer;
            return `<p style="margin: 3px 0 3px ${isArabic ? '0' : '20px'};
                              ${isArabic ? 'margin-right:20px;' : ''}
                              color: ${isCorrect ? '#166534' : '#374151'};
                              font-weight: ${isCorrect ? '700' : '400'};">
              ${String.fromCharCode(65 + oi)}. ${opt}${isCorrect ? ' ✓' : ''}
            </p>`;
          }).join('')}
          <p style="margin-top: 8px; font-size: 12px; color: #4f46e5; font-weight: 600;">
            ${answerLabel}: ${q.correctAnswer}
          </p>
        </div>
      `).join('')}
    `;

    document.body.appendChild(contentDiv);

    // ── 3. Capture → PDF ───────────────────────────────────────────────────────
    html2canvas(contentDiv, {
      scale:           2,
      backgroundColor: '#ffffff',
      useCORS:         true,
      logging:         false,
    }).then(canvas => {
      // Restore the original theme immediately after snapshot
      if (previousTheme) root.setAttribute('data-theme', previousTheme);

      const imgData    = canvas.toDataURL('image/png');
      const doc        = new jsPDF();
      const imgWidth   = 210;        // A4 width in mm
      const pageHeight = 297;
      const imgHeight  = (canvas.height * imgWidth) / canvas.width;
      let heightLeft   = imgHeight;
      let position     = 0;

      doc.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;
      while (heightLeft > 0) {
        position   -= pageHeight;
        doc.addPage();
        doc.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }

      doc.save(`${quiz.title}.pdf`);
      document.body.removeChild(contentDiv);
    }).catch(error => {
      // Always restore theme even on failure
      if (previousTheme) root.setAttribute('data-theme', previousTheme);
      document.body.removeChild(contentDiv);
      console.error('PDF generation failed:', error);
      swalError('Failed to generate PDF. Please try again.', 'Error');
    });
  };

  const [quiz, setQuiz] = useState<QuizDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showResultsModal, setShowResultsModal] = useState(false);
  const [canStart, setCanStart] = useState<boolean | null>(null);
  const [startInfo, setStartInfo] = useState<{ currentAttempts?: number; maxAttempts?: number } | null>(null);

  const isOwner = quiz && userId ? quiz.ownerId === userId : false;

  useEffect(() => {
    if (!id) return;
    quizApi.getById(Number(id))
      .then(q => setQuiz(q))
      .catch(err => {
        if (axios.isAxiosError(err) && err.response?.status === 403) {
          setIsPrivate(true);
        } else {
          setError(tr.errGeneral);
        }
      })
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!quiz || !isAuthenticated) return;
    attemptApi.canStart(quiz.id).then(res => {
      setCanStart(res.canStart);
      if (!res.canStart && res.currentAttempts !== undefined) {
        setStartInfo({ currentAttempts: res.currentAttempts, maxAttempts: res.maxAttempts });
      }
    }).catch(() => setCanStart(false));
  }, [quiz?.id, isAuthenticated]);

  const ar2 = lang === 'ar';

  if (loading) return <div className="page-center"><div className="spinner" /></div>;

  if (isPrivate) return (
    <div className="page-center">
      <div style={{ textAlign: 'center', maxWidth: 400, padding: '2rem 1.5rem' }}>
        <div style={{
          width: 72, height: 72, borderRadius: '50%', margin: '0 auto 1.5rem',
          background: 'linear-gradient(135deg, var(--violet-100), var(--violet-200))',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: '2rem',
        }}>🔒</div>
        <h2 style={{ fontWeight: 800, fontSize: '1.35rem', color: 'var(--text)', marginBottom: '.5rem' }}>
          {ar2 ? 'هذا الاختبار خاص' : 'This quiz is private'}
        </h2>
        <p style={{ color: 'var(--muted)', fontSize: '.9rem', marginBottom: '1.5rem', lineHeight: 1.6 }}>
          {ar2
            ? 'لا يمكنك الوصول إلى هذا الاختبار لأن المالك جعله خاصًا.'
            : 'The owner has made this quiz private. Only the owner can access it.'}
        </p>
        <button className="btn btn-primary" onClick={() => navigate('/')}>
          {ar2 ? 'العودة للرئيسية' : 'Go to Home'}
        </button>
      </div>
    </div>
  );

  if (error || !quiz) return (
    <div className="page-center">
      <div style={{ textAlign: 'center' }}>
        <div className="alert alert-error">{error || tr.errGeneral}</div>
        <button className="btn btn-ghost" style={{ marginTop: '1rem' }} onClick={() => navigate('/quizzes')}>
          ← {tr.backDashboard}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <style>{`
        .details-page {
          width: 100%;
          max-width: 860px;
          margin: 0 auto;
          padding: 2.5rem 1.5rem 6rem;
        }

        /* ── Sticky top bar ── */
        .details-topbar {
          position: sticky;
          top: 0;
          z-index: 100;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 1rem;
          flex-wrap: wrap;
          margin-bottom: 2rem;
          padding: .9rem 1.25rem;
          background: var(--bg-surface);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          border: 1px solid var(--border);
          border-radius: 16px;
          box-shadow: 0 4px 24px rgba(100,130,230,.10);
        }
        .details-topbar-left {
          display: flex;
          align-items: center;
          gap: .65rem;
          min-width: 0;
        }
        .details-topbar-icon {
          width: 36px; height: 36px; flex-shrink: 0;
          background: linear-gradient(135deg, var(--sky-400), var(--violet-600));
          border-radius: 11px;
          display: flex; align-items: center; justify-content: center;
          font-size: 1rem;
          box-shadow: 0 2px 10px var(--accentGlow);
        }
        .details-topbar-title {
          font-weight: 800;
          font-size: 1.15rem;
          letter-spacing: -.03em;
          color: var(--text);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .details-topbar-actions { display: flex; gap: .6rem; flex-shrink: 0; }

        /* ── Section heading ── */
        .section-heading {
          display: flex;
          align-items: center;
          gap: .6rem;
          margin-bottom: 1rem;
          font-weight: 700;
          font-size: .78rem;
          text-transform: uppercase;
          letter-spacing: .1em;
          color: var(--muted);
        }
        .section-heading::after {
          content: '';
          flex: 1;
          height: 1px;
          background: var(--border);
        }

        /* ── Description card ── */
        .desc-card {
          background: linear-gradient(135deg, rgba(240,249,255,.7), rgba(244,246,255,.7));
          border: 1.5px solid var(--border);
          border-radius: 16px;
          padding: 1.1rem 1.4rem;
          margin-bottom: 1.5rem;
          font-size: .92rem;
          color: var(--text2);
          line-height: 1.65;
          backdrop-filter: blur(8px);
        }

        /* ── Stats row ── */
        .stats-row {
          display: flex;
          gap: .75rem;
          flex-wrap: wrap;
          margin-bottom: 2rem;
        }
        .stat-chip {
          display: flex;
          align-items: center;
          gap: .45rem;
          padding: .5rem 1rem;
          border-radius: 999px;
          font-size: .8rem;
          font-weight: 600;
          border: 1.5px solid var(--border);
          background: var(--bg-surface);
          color: var(--text2);
          backdrop-filter: blur(8px);
        }
        .stat-chip .dot {
          width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0;
        }
        .stat-chip.questions .dot { background: var(--violet-400); }
        .stat-chip.duration .dot  { background: var(--sky-500); }
        .stat-chip.prev .dot      { background: var(--success); }

        /* ── Question card ── */
        .dq-card {
          background: var(--bg-surface);
          border: 1.5px solid var(--border);
          border-radius: 18px;
          padding: 1.25rem 1.4rem;
          margin-bottom: .9rem;
          backdrop-filter: blur(10px);
          box-shadow: 0 2px 10px rgba(100,130,230,.06);
          transition: border-color .2s, box-shadow .2s, transform .15s;
        }
        .dq-card:hover {
          border-color: var(--violet-300);
          box-shadow: 0 4px 20px rgba(100,130,230,.12);
          transform: translateY(-1px);
        }

        .dq-top {
          display: flex;
          gap: .65rem;
          align-items: flex-start;
          margin-bottom: .85rem;
        }
        .dq-number {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 26px; height: 26px; flex-shrink: 0;
          border-radius: 8px;
          background: linear-gradient(135deg, var(--sky-400), var(--violet-500));
          color: white;
          font-size: .72rem;
          font-weight: 800;
          margin-top: 2px;
        }
        .dq-text {
          font-weight: 600;
          font-size: .93rem;
          line-height: 1.55;
          color: var(--text);
          flex: 1;
        }

        /* ── Options ── */
        .dq-options { display: flex; flex-wrap: wrap; gap: .4rem; }
        .dq-opt {
          display: inline-flex; align-items: center; gap: .3rem;
          padding: .28rem .75rem;
          border-radius: 999px;
          font-size: .78rem; font-weight: 500;
          border: 1.5px solid var(--border);
          background: var(--bg-primary);
          color: var(--muted);
          transition: all .15s;
        }
        .dq-opt.correct {
          background: linear-gradient(135deg, rgba(91,180,245,.13), rgba(94,120,244,.13));
          border-color: var(--sky-300);
          color: var(--sky-700);
          font-weight: 700;
        }
        .dq-opt.correct::before { content: '✓  '; }

        /* ── Image preview ── */
        .dq-img {
          margin-top: .85rem;
          width: 180px; height: 120px;
          border-radius: 12px; overflow: hidden;
          border: 1.5px solid var(--border2);
          background: var(--surface2);
          display: flex; align-items: center; justify-content: center;
        }
        .dq-img img { width: 100%; height: 100%; object-fit: contain; }

        /* ── Quiz hero card ── */
        .quiz-hero-wrapper {
          margin-top: 2.5rem;
          padding: 2px;
          border-radius: 22px;
          background: linear-gradient(135deg, var(--violet-400), var(--sky-400), var(--violet-500));
          box-shadow: 0 12px 40px rgba(99,102,241,.25);
          animation: fadeUp .45s cubic-bezier(.22,.68,0,1.2) both;
        }
        .quiz-hero-card {
          background: var(--bg-surface);
          border-radius: 20px;
          overflow: hidden;
        }
        .quiz-hero-header {
          background: linear-gradient(135deg, var(--primary-hover) 0%, var(--violet-600) 100%);
          padding: 2rem 2rem 1.75rem;
          text-align: center;
        }
        .quiz-hero-icon {
          width: 64px; height: 64px; border-radius: 50%;
          background: rgba(255,255,255,.18);
          border: 2px solid rgba(255,255,255,.35);
          display: flex; align-items: center; justify-content: center;
          font-size: 1.6rem; margin: 0 auto 1rem;
          color: white;
        }
        .quiz-hero-title {
          font-weight: 800;
          font-size: clamp(1.1rem, 4vw, 1.35rem);
          color: white;
          margin: 0 0 1rem;
          line-height: 1.4;
          letter-spacing: -.02em;
        }
        .quiz-hero-badges {
          display: flex; justify-content: center; gap: .5rem; flex-wrap: wrap;
        }
        .quiz-hero-badge {
          display: inline-flex; align-items: center; gap: .35rem;
          background: rgba(255,255,255,.2);
          color: white;
          padding: .3rem .85rem; border-radius: 99px;
          font-size: .78rem; font-weight: 700;
          border: 1px solid rgba(255,255,255,.25);
        }
        .quiz-hero-body {
          padding: 1.5rem 1.75rem 1.75rem;
        }
        .quiz-hero-rules {
          background: var(--primary-subtle);
          border-radius: 14px;
          padding: 1rem 1.25rem;
          margin-bottom: 1.5rem;
          border: 1px solid var(--quiz-border);
        }
        .quiz-hero-rules-heading {
          font-weight: 700;
          font-size: .82rem;
          color: var(--primary-hover);
          margin-bottom: .6rem;
          display: flex; align-items: center; gap: .45rem;
        }
        .quiz-hero-rule {
          color: var(--quiz-sub-color);
          font-size: .82rem;
          line-height: 1.65;
          margin-top: .3rem;
          display: flex; gap: .5rem; align-items: flex-start;
        }
        .quiz-hero-rule-dot {
          color: var(--primary-hover); flex-shrink: 0;
          font-size: .7rem; margin-top: .25rem;
        }
        .quiz-hero-start-btn {
          width: 100%; padding: 1rem;
          font-size: .95rem; font-weight: 700;
          border-radius: 14px; border: none;
          background: linear-gradient(135deg, var(--primary-hover), var(--violet-600));
          box-shadow: 0 6px 20px rgba(79,93,192,.35);
          display: flex; align-items: center; justify-content: center; gap: .6rem;
          cursor: pointer;
          transition: transform .15s, box-shadow .15s;
          font-family: var(--font);
          color: white;
        }
        .quiz-hero-start-btn:hover { transform: translateY(-2px); box-shadow: 0 8px 28px rgba(79,93,192,.45); }
        .quiz-hero-start-btn:active { transform: scale(.98); }
        .quiz-hero-start-btn:disabled {
          opacity: .55; cursor: not-allowed; transform: none; box-shadow: none;
        }

        @media (max-width: 600px) {
          .details-page { padding: 1.25rem 1rem 5rem; }
          .details-topbar { border-radius: 12px; padding: .75rem 1rem; }
          .details-topbar-title { font-size: .95rem; }
          .dq-card { padding: 1rem 1rem; }
          .dq-options { gap: .3rem; }
          .quiz-hero-body { padding: 1.25rem; }
        }
        @media (max-width: 480px) {
          .details-page { padding: 1rem .85rem 4.5rem; }
          .details-topbar { padding: .65rem .85rem; border-radius: 10px; }
          .details-topbar-title { font-size: .88rem; }
          .stats-row { gap: .5rem; }
          .stat-chip { padding: .4rem .75rem; font-size: .75rem; }
        }
      `}</style>

      <div className="details-page">

        {/* ── Sticky top bar ── */}
        <div className="details-topbar">
          <div className="details-topbar-left">
            <div className="details-topbar-icon"><FontAwesomeIcon icon={faClipboardList} /></div>
            <span className="details-topbar-title">{quiz.title}</span>
          </div>
          <div className="details-topbar-actions">
            <button className="btn btn-ghost" onClick={() => navigate('/quizzes')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem' }}>
              <FontAwesomeIcon icon={faArrowLeft} /> {lang === 'ar' ? 'رجوع' : 'Back'}
            </button>
            {(isOwner || quiz.allowDownload !== false) && (
              <button className="btn btn-soft" onClick={downloadPdf} title={lang === 'ar' ? 'تحميل PDF' : 'Download PDF'}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem' }}>
                <FontAwesomeIcon icon={faFileLines} /> {lang === 'ar' ? 'تحميل' : 'Download'}
              </button>
            )}
            {isOwner && (
              <>
                <button className="btn btn-ghost" onClick={() => setShowShareModal(true)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem' }}>
                  <FontAwesomeIcon icon={faLink} /> {lang === 'ar' ? 'مشاركة' : 'Share'}
                </button>
                <button className="btn btn-ghost" onClick={() => navigate(`/quiz/edit/${quiz.id}`)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem' }}>
                  <FontAwesomeIcon icon={faPen} /> {tr.edit}
                </button>
              </>
            )}
            {(isOwner || (isAuthenticated && quiz.isPublic)) && (
              <button className="btn btn-ghost" onClick={() => setShowResultsModal(true)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem' }}>
                <FontAwesomeIcon icon={faChartBar} /> {lang === 'ar' ? 'النتائج' : 'Results'}
              </button>
            )}
            {isAuthenticated ? (
              <button
                className="btn btn-primary"
                onClick={() => navigate(
                  quiz.examMode === 'step' ? `/step/exam/${quiz.id}` : `/quiz/${quiz.id}`
                )}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem' }}
              >
                <FontAwesomeIcon icon={faPlay} />
                {quiz.examMode === 'step'
                  ? (lang === 'ar' ? 'ابدأ محاكاة STEP' : 'Start STEP Exam')
                  : tr.startQuiz}
              </button>
            ) : (
              <button className="btn btn-primary" onClick={() => window.dispatchEvent(new CustomEvent('open-login'))} title="Login to take quiz"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '.4rem' }}>
                <FontAwesomeIcon icon={faPlay} /> {tr.startQuiz}
              </button>
            )}
          </div>
        </div>

        {/* ── Description ── */}
        {quiz.description && (
          <>
            <div className="section-heading">
              {lang === 'ar' ? 'الوصف' : 'Description'}
            </div>
            <div className="desc-card">{quiz.description}</div>
          </>
        )}

        {/* ── Stats row ── */}
        <div className="stats-row">
          <div className="stat-chip questions">
            <span className="dot" />
            {quiz.questions.length} {tr.questions}
          </div>
          {quiz.timeLimitSeconds && (
            <div className="stat-chip duration">
              <span className="dot" />
              <FontAwesomeIcon icon={faClock} /> {Math.floor(quiz.timeLimitSeconds / 60)} {lang === 'ar' ? 'دقيقة' : 'min'}
            </div>
          )}
          <div className="stat-chip prev">
            <span className="dot" />
            {quiz.allowPrevious
              ? (lang === 'ar' ? 'يسمح بالرجوع' : 'Can go back')
              : (lang === 'ar' ? 'لا يسمح بالرجوع' : 'No going back')}
          </div>
        </div>

        {/* ── Questions ── */}
        <div className="section-heading">
          {lang === 'ar' ? 'الأسئلة' : 'Questions'}
        </div>

        {(!isOwner && quiz.showPreview === false) ? (
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            gap: '1rem', padding: '2.5rem 1.5rem',
            background: 'var(--primary-subtle)', borderRadius: '16px',
            border: '1.5px dashed var(--primary-hover)', marginBottom: '1.5rem',
          }}>
            <span style={{ fontSize: '2rem' }}>🔒</span>
            <p style={{ fontWeight: 700, color: 'var(--primary-hover)', fontSize: '.95rem', margin: 0, textAlign: 'center' }}>
              {lang === 'ar' ? 'معاينة الأسئلة مقيّدة' : 'Question preview is restricted'}
            </p>
            <p style={{ color: 'var(--muted2)', fontSize: '.83rem', margin: 0, textAlign: 'center' }}>
              {lang === 'ar'
                ? `يحتوي هذا الاختبار على ${quiz.questions.length} سؤال — ستظهر الأسئلة بعد بدء الاختبار.`
                : `This quiz has ${quiz.questions.length} question${quiz.questions.length !== 1 ? 's' : ''} — they'll appear once you start.`}
            </p>
          </div>
        ) : (
          quiz.questions.map((q, i) => (
            <div key={q.id} className="dq-card">
              <div className="dq-top">
                <span className="dq-number">{i + 1}</span>
                <span className="dq-text">{q.questionText}</span>
              </div>

              <div className="dq-options">
                {q.options.map((opt, oi) => (
                  <span key={oi} className={`dq-opt ${(quiz.showAnswers !== false) && opt === q.correctAnswer ? 'correct' : ''}`}>
                    {opt}
                  </span>
                ))}
              </div>

              {q.imageUrl && (
                <div className="dq-img">
                  <img src={normalizeImageUrl(q.imageUrl) ?? ''} alt={lang === 'ar' ? 'صورة السؤال' : 'Question image'} />
                </div>
              )}
            </div>
          ))
        )}

        {/* ── Quiz hero card ── */}
        <div className="quiz-hero-wrapper">
          <div className="quiz-hero-card">

            {/* Header band */}
            <div className="quiz-hero-header">
              <div className="quiz-hero-icon">
                <FontAwesomeIcon icon={faBullseye} />
              </div>
              <h2 className="quiz-hero-title">{quiz.title}</h2>
              <div className="quiz-hero-badges">
                <span className="quiz-hero-badge">
                  <FontAwesomeIcon icon={faCircleQuestion} />
                  {quiz.questions.length} {tr.questions}
                </span>
                {quiz.timeLimitSeconds ? (
                  <span className="quiz-hero-badge">
                    <FontAwesomeIcon icon={faClock} />
                    {Math.floor(quiz.timeLimitSeconds / 60)}{ar2 ? ' دقيقة' : ' min'}
                  </span>
                ) : (
                  <span className="quiz-hero-badge">
                    {ar2 ? 'بدون حد زمني' : 'No time limit'}
                  </span>
                )}
              </div>
            </div>

            {/* Body */}
            <div className="quiz-hero-body">

              {/* Rules */}
              <div className="quiz-hero-rules">
                <p className="quiz-hero-rules-heading" style={{ textAlign: ar2 ? 'right' : 'left' }}>
                  <FontAwesomeIcon icon={faShieldHalved} />
                  {tr.rules}
                </p>
                {[tr.rule1, tr.rule2, tr.rule3, ...(quiz.timeLimitSeconds ? [tr.rule4] : [])].map((rule, i) => (
                  <p key={i} className="quiz-hero-rule" style={{ textAlign: ar2 ? 'right' : 'left', flexDirection: ar2 ? 'row-reverse' : 'row' }}>
                    <span className="quiz-hero-rule-dot">●</span>
                    <span>{rule}</span>
                  </p>
                ))}
              </div>

              {/* Start action */}
              {!isAuthenticated ? (
                <button
                  className="quiz-hero-start-btn"
                  onClick={() => window.dispatchEvent(new CustomEvent('open-login'))}
                >
                  <FontAwesomeIcon icon={faPlay} />
                  {ar2 ? 'تسجيل الدخول للبدء' : 'Login to Start'}
                </button>
              ) : canStart === null ? (
                <button className="quiz-hero-start-btn" disabled>
                  {ar2 ? 'جاري التحقق...' : 'Checking…'}
                </button>
              ) : canStart === false ? (
                <div className="alert alert-error" style={{
                  padding: '1rem', borderRadius: 14, textAlign: 'center',
                  fontWeight: 700, fontSize: '.9rem',
                }}>
                  {startInfo
                    ? (ar2 ? `لقد وصلت إلى الحد الأقصى (${startInfo.currentAttempts}/${startInfo.maxAttempts})` : `Max attempts reached (${startInfo.currentAttempts}/${startInfo.maxAttempts})`)
                    : (ar2 ? 'لا يمكنك البدء بهذا الاختبار' : 'Cannot start this quiz')}
                </div>
              ) : (
                <button
                  className="quiz-hero-start-btn"
                  onClick={() => navigate(`/quiz/${quiz.id}`)}
                >
                  <span>{tr.startQuiz}</span>
                  <FontAwesomeIcon icon={ar2 ? faArrowLeft : faArrowRight} />
                </button>
              )}
            </div>
          </div>
        </div>

      </div>

      <ShareQuizModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        quizId={quiz.id}
        quizTitle={quiz.title}
        isPublic={quiz.isPublic}
        hasTags={!!quiz.tags?.trim()}
        onMakePublic={() => {
          quizApi.publish(quiz.id, true)
            .then(() => {
              setQuiz({ ...quiz, isPublic: true });
              swalSuccess(lang === 'ar' ? 'أصبح الاختبار عامًا!' : 'Quiz is now public!');
            })
            .catch((err: any) => {
              const msg = err?.response?.data?.message
                || (lang === 'ar' ? 'فشل في تعيين الاختبار كعام' : 'Failed to make quiz public');
              swalError(msg, 'Error');
            });
        }}
        onMakePrivate={() => {
          quizApi.publish(quiz.id, false)
            .then(() => {
              setQuiz({ ...quiz, isPublic: false });
              swalSuccess(lang === 'ar' ? 'أصبح الاختبار خاصًا!' : 'Quiz is now private!');
            })
            .catch((err: any) => {
              const msg = err?.response?.data?.message
                || (lang === 'ar' ? 'فشل في تعيين الاختبار كخاص' : 'Failed to make quiz private');
              swalError(msg, 'Error');
            });
        }}
      />

      <ResultsModal
        isOpen={showResultsModal}
        onClose={() => setShowResultsModal(false)}
        quizId={quiz.id}
      />

    </>
  );
}

import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { quizApi, attemptApi } from '../services/api';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import { useAuth } from '../context/AuthContext';
import ShareQuizModal from '../components/ShareQuizModal';
import ResultsModal from '../components/ResultsModal';
import type { QuizDetail } from '../types';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

const api = axios.create({ baseURL: '/api' });
api.interceptors.request.use(cfg => {
  const s = localStorage.getItem('auth');
  if (s) cfg.headers.Authorization = `Bearer ${JSON.parse(s).token}`;
  return cfg;
});

export default function QuizDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { lang } = useLang();
  const tr = useT(lang);
  const { isAuthenticated, userId } = useAuth();

  const downloadPdf = () => {
    if (!quiz) return;
    const isArabic = lang === 'ar';
    const contentDiv = document.createElement('div');
    contentDiv.style.width = '800px';
    contentDiv.style.padding = '20px';
    contentDiv.style.fontFamily = isArabic ? 'Arial, sans-serif' : 'Arial, sans-serif';
    contentDiv.style.direction = isArabic ? 'rtl' : 'ltr';
    contentDiv.style.fontSize = '14px';
    contentDiv.innerHTML = `
      <h1 style="font-size: 24px; margin-bottom: 20px;">${quiz.title}</h1>
      ${quiz.questions.map((q, i) => `
        <div style="margin-bottom: 15px;">
          <p style="font-weight: bold; margin-bottom: 5px;">${i + 1}. ${q.questionText}</p>
          ${q.options.map(opt => `<p style="margin-left: 20px;">- ${opt}</p>`).join('')}
          <p style="margin-left: 20px; font-weight: bold;">Answer: ${q.correctAnswer}</p>
        </div>
      `).join('')}
    `;
    document.body.appendChild(contentDiv);
    html2canvas(contentDiv, { scale: 2 }).then(canvas => {
      const imgData = canvas.toDataURL('image/png');
      const doc = new jsPDF();
      const imgWidth = 210; // A4 width in mm
      const pageHeight = 295;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      let heightLeft = imgHeight;
      let position = 0;
      doc.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;
      while (heightLeft >= 0) {
        position = heightLeft - imgHeight;
        doc.addPage();
        doc.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
        heightLeft -= pageHeight;
      }
      doc.save(`${quiz.title}.pdf`);
      document.body.removeChild(contentDiv);
    }).catch(error => {
      console.error('PDF generation failed:', error);
      alert('Failed to generate PDF. Please try again.');
    });
  };

  const [quiz, setQuiz] = useState<QuizDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showShareModal, setShowShareModal] = useState(false);
  const [showResultsModal, setShowResultsModal] = useState(false);
  
  const isOwner = quiz && userId ? quiz.ownerId === userId : false;

  useEffect(() => {
    if (!id) return;
    quizApi.getById(Number(id))
      .then(q => setQuiz(q))
      .catch(() => setError(tr.errGeneral))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="page-center"><div className="spinner" /></div>;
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
          background: rgba(255,255,255,0.85);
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
          background: rgba(255,255,255,0.8);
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
          background: rgba(255,255,255,0.82);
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
          color: #fff;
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
          background: rgba(255,255,255,0.6);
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

        /* ── Start banner ── */
        .start-banner {
          margin-top: 2.5rem;
          padding: 1.75rem;
          border-radius: 20px;
          background: linear-gradient(135deg, var(--sky-400), var(--violet-600));
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 1rem;
          flex-wrap: wrap;
          box-shadow: 0 8px 32px rgba(94,120,244,.3);
        }
        .start-banner-text { color: #fff; }
        .start-banner-text h3 {
          font-weight: 800; font-size: 1.05rem; margin-bottom: .2rem;
        }
        .start-banner-text p {
          font-size: .85rem; opacity: .85;
        }
        .btn-white {
          background: #fff;
          color: var(--violet-700);
          border: none;
          font-weight: 700;
          padding: .6rem 1.5rem;
          border-radius: 10px;
          font-size: .9rem;
          cursor: pointer;
          transition: all .18s;
          display: inline-flex; align-items: center; gap: .4rem;
          font-family: var(--font);
          white-space: nowrap;
          flex-shrink: 0;
          box-shadow: 0 2px 10px rgba(0,0,0,.1);
        }
        .btn-white:hover { transform: translateY(-1px); box-shadow: 0 4px 18px rgba(0,0,0,.15); }
        .btn-white:active { transform: scale(.97); }

        @media (max-width: 600px) {
          .details-page { padding: 1.25rem 1rem 5rem; }
          .details-topbar { border-radius: 12px; }
          .start-banner { flex-direction: column; align-items: flex-start; }
        }
      `}</style>

      <div className="details-page">

        {/* ── Sticky top bar ── */}
        <div className="details-topbar">
          <div className="details-topbar-left">
            <div className="details-topbar-icon">📋</div>
            <span className="details-topbar-title">{quiz.title}</span>
          </div>
          <div className="details-topbar-actions">
            <button className="btn btn-ghost" onClick={() => navigate('/quizzes')}>
              ← {lang === 'ar' ? 'رجوع' : 'Back'}
            </button>
            <button className="btn btn-soft" onClick={downloadPdf} title={lang === 'ar' ? 'تحميل PDF' : 'Download PDF'}>
              📄 {lang === 'ar' ? 'تحميل' : 'Download'}
            </button>
            {isOwner && (
              <>
                <button className="btn btn-ghost" onClick={() => setShowShareModal(true)}>
                  🔗 {lang === 'ar' ? 'مشاركة' : 'Share'}
                </button>
                <button className="btn btn-ghost" onClick={() => navigate(`/quiz/edit/${quiz.id}`)}>
                  ✎ {tr.edit}
                </button>
              </>
            )}
            {(isOwner || (isAuthenticated && quiz.isPublic)) && (
              <button className="btn btn-ghost" onClick={() => setShowResultsModal(true)}>
                📊 {lang === 'ar' ? 'النتائج' : 'Results'}
              </button>
            )}
            {isAuthenticated ? (
              <button className="btn btn-primary" onClick={() => navigate(`/quiz/${quiz.id}`)}>
                ▶ {tr.startQuiz}
              </button>
            ) : (
              <button className="btn btn-primary" onClick={() => window.dispatchEvent(new CustomEvent('open-login'))} title="Login to take quiz">
                ▶ {tr.startQuiz}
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
              ⏱ {Math.floor(quiz.timeLimitSeconds / 60)} {lang === 'ar' ? 'دقيقة' : 'min'}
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

        {quiz.questions.map((q, i) => (
          <div key={q.id} className="dq-card">
            <div className="dq-top">
              <span className="dq-number">{i + 1}</span>
              <span className="dq-text">{q.questionText}</span>
            </div>

            <div className="dq-options">
              {q.options.map((opt, oi) => (
                <span key={oi} className={`dq-opt ${opt === q.correctAnswer ? 'correct' : ''}`}>
                  {opt}
                </span>
              ))}
            </div>

            {q.imageUrl && (
              <div className="dq-img">
                <img src={q.imageUrl} alt={lang === 'ar' ? 'صورة السؤال' : 'Question image'} />
              </div>
            )}
          </div>
        ))}

        {/* ── Start banner ── */}
        <div className="start-banner">
          <div className="start-banner-text">
            <h3>{lang === 'ar' ? 'جاهز للبدء؟' : 'Ready to begin?'}</h3>
            <p>
              {quiz.questions.length} {lang === 'ar' ? 'سؤال' : 'questions'}
              {quiz.timeLimitSeconds
                ? ` · ${Math.floor(quiz.timeLimitSeconds / 60)} ${lang === 'ar' ? 'دقيقة' : 'min'}`
                : ` · ${lang === 'ar' ? 'بدون حد زمني' : 'No time limit'}`}
            </p>
          </div>
          <button className="btn-white" onClick={() => isAuthenticated ? navigate(`/quiz/${quiz.id}`) : window.dispatchEvent(new CustomEvent('open-login'))}>
            ▶ {isAuthenticated ? tr.startQuiz : (lang === 'ar' ? 'تسجيل الدخول' : 'Login')}
          </button>
        </div>

      </div>

      <ShareQuizModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        quizId={quiz.id}
        quizTitle={quiz.title}
        isPublic={quiz.isPublic}
        onMakePublic={() => {
          // Update quiz to public
          api.put(`/quizzes/${quiz.id}/edit`, { isPublic: true }).then(() => {
            setQuiz({ ...quiz, isPublic: true });
          }).catch(() => alert('Failed to make public'));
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

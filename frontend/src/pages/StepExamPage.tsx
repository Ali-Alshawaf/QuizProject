import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { quizApi } from '../services/api';
import { QuizRunner } from '../components/QuizRunner';
import { useLang } from '../context/LangContext';
import type { QuizDetail, AttemptResult } from '../types';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faExpand, faGraduationCap } from '@fortawesome/free-solid-svg-icons';

type FsState = 'idle' | 'active' | 'denied';

async function requestFullscreen(): Promise<boolean> {
  const el = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void>;
    mozRequestFullScreen?: () => Promise<void>;
    msRequestFullscreen?: () => Promise<void>;
  };
  try {
    if (el.requestFullscreen)            await el.requestFullscreen();
    else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
    else if (el.mozRequestFullScreen)    await el.mozRequestFullScreen();
    else if (el.msRequestFullscreen)     await el.msRequestFullscreen();
    else return false;
    return true;
  } catch {
    return false;
  }
}

async function exitFullscreen(): Promise<void> {
  const doc = document as Document & {
    webkitExitFullscreen?: () => Promise<void>;
    mozCancelFullScreen?: () => Promise<void>;
    msExitFullscreen?: () => Promise<void>;
  };
  try {
    if (document.fullscreenElement) {
      if (doc.exitFullscreen)            await doc.exitFullscreen();
      else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      else if (doc.mozCancelFullScreen)  await doc.mozCancelFullScreen();
      else if (doc.msExitFullscreen)     await doc.msExitFullscreen();
    }
  } catch { /* ignore */ }
}

export default function StepExamPage() {
  const { id }   = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { lang } = useLang();
  const ar = lang === 'ar';

  const [quiz,    setQuiz]    = useState<QuizDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');
  const [fsState, setFsState] = useState<FsState>('idle');

  // ── Fullscreen helpers ─────────────────────────────────────────────────────
  const enterFullscreen = useCallback(async () => {
    const ok = await requestFullscreen();
    setFsState(ok ? 'active' : 'denied');
  }, []);

  // Detect user manually exiting fullscreen (Esc / browser button)
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        // Only mark as denied if we previously had it active
        setFsState(prev => (prev === 'active' ? 'denied' : prev));
      } else {
        setFsState('active');
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  // ── Load quiz ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!id) return;
    quizApi.getById(Number(id), { taking: true })
      .then(q => {
        setQuiz(q);
        // Request fullscreen as soon as the quiz is ready
        enterFullscreen();
      })
      .catch(err => {
        if (axios.isAxiosError(err) && err.response?.status === 403) {
          setError(ar ? 'هذا الاختبار خاص.' : 'This quiz is private.');
        } else {
          setError(ar ? 'حدث خطأ أثناء تحميل الاختبار.' : 'Failed to load the exam.');
        }
      })
      .finally(() => setLoading(false));
  }, [id]);

  // ── Exit fullscreen on unmount (e.g. navigating away) ─────────────────────
  useEffect(() => {
    return () => { exitFullscreen(); };
  }, []);

  // ── Completion ─────────────────────────────────────────────────────────────
  const handleComplete = (_attemptId: number, result: AttemptResult) => {
    exitFullscreen();
    navigate(`/step/results/${result.attemptId}`, { state: { result } });
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  if (loading) return <div className="page-center"><div className="spinner" /></div>;

  if (error || !quiz) return (
    <div className="page page-center">
      <div style={{ textAlign: 'center' }}>
        <div className="alert alert-error">{error || (ar ? 'حدث خطأ.' : 'An error occurred.')}</div>
        <button className="btn btn-ghost" style={{ marginTop: '1rem' }}
          onClick={() => navigate('/step')}>
          ← {ar ? 'العودة' : 'Back'}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* ── Fullscreen banner (shown when denied or user exited) ── */}
      {fsState === 'denied' && (
        <div style={{
          position: 'fixed', top: 0, left: 0, right: 0, zIndex: 9999,
          background: 'linear-gradient(90deg, #6366f1, #8b5cf6)',
          color: 'white',
          padding: '.55rem 1.25rem',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          gap: '.75rem', fontSize: '.84rem', fontWeight: 600,
          boxShadow: '0 2px 16px rgba(99,102,241,.35)',
        }}>
          <FontAwesomeIcon icon={faGraduationCap} />
          <span>
            {ar
              ? 'للحصول على أفضل تجربة في محاكاة STEP، يُنصح باستخدام وضع ملء الشاشة.'
              : 'For the best STEP exam experience, please use fullscreen mode.'}
          </span>
          <button
            onClick={enterFullscreen}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '.4rem',
              background: 'rgba(255,255,255,0.18)',
              border: '1.5px solid rgba(255,255,255,0.45)',
              color: 'white', borderRadius: 8,
              padding: '.3rem .85rem', cursor: 'pointer',
              fontSize: '.8rem', fontWeight: 700,
              fontFamily: 'inherit',
            }}
          >
            <FontAwesomeIcon icon={faExpand} />
            {ar ? 'ملء الشاشة' : 'Enter Fullscreen'}
          </button>
        </div>
      )}

      <QuizRunner
        quiz={quiz}
        onComplete={handleComplete}
        exitPath="/step"
      />
    </>
  );
}

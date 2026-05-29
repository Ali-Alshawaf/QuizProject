import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faXmark, faClipboard, faCheck, faDownload,
  faShareNodes, faLockOpen, faLock, faArrowUpRightFromSquare,
  faTag, faPencil,
} from '@fortawesome/free-solid-svg-icons';

interface ShareQuizModalProps {
  isOpen: boolean;
  onClose: () => void;
  quizId: number;
  quizTitle: string;
  isPublic: boolean;
  hasTags?: boolean;
  onMakePublic?: () => void;
  onMakePrivate?: () => void;
}

export default function ShareQuizModal({
  isOpen, onClose, quizId, quizTitle, isPublic, hasTags = true, onMakePublic, onMakePrivate,
}: ShareQuizModalProps) {
  const { lang, isRtl } = useLang();
  const navigate = useNavigate();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [qrGenerated, setQrGenerated] = useState(false);
  const [copied, setCopied] = useState(false);
  const ar = lang === 'ar';

  const quizUrl = `${window.location.origin}/quiz/details/${quizId}`;

  useEffect(() => {
    if (!isOpen || !canvasRef.current) return;
    QRCode.toCanvas(canvasRef.current, quizUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#4338ca', light: '#ffffff' },
    }, (err: any) => {
      if (!err) setQrGenerated(true);
    });
  }, [isOpen, quizUrl]);

  const copyLink = () => {
    navigator.clipboard.writeText(quizUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const downloadQR = () => {
    if (!canvasRef.current) return;
    const link = document.createElement('a');
    link.href = canvasRef.current.toDataURL('image/png');
    link.download = `${quizTitle}-qr.png`;
    link.click();
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose} style={{ animation: 'overlayFadeIn .18s ease both' }}>
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="modal-panel"
        onClick={e => e.stopPropagation()}
        style={{
          width: '100%', maxWidth: 460,
          margin: 'auto',
          flexShrink: 0,
          animation: 'fadeUp .3s cubic-bezier(.22,.68,0,1.2) both',
        }}
      >
        {/* ── Header ── */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '1.25rem 1.5rem 1rem',
          borderBottom: '1px solid var(--border)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '.6rem' }}>
            <div className="icon-box-brand md">
              <FontAwesomeIcon icon={faShareNodes} />
            </div>
            <div>
              <p style={{ fontWeight: 700, fontSize: '.95rem', color: 'var(--text)', margin: 0 }}>
                {ar ? 'مشاركة الاختبار' : 'Share Quiz'}
              </p>
              <p style={{
                fontSize: '.75rem', color: 'var(--muted)',
                margin: 0, maxWidth: 240, overflow: 'hidden',
                textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>
                {quizTitle}
              </p>
            </div>
          </div>
          <button className="modal-close-btn" onClick={onClose}>
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </div>

        <div style={{ padding: '1.25rem 1.5rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

          {/* ── Privacy status banner ── */}
          {!isPublic ? (
            <div style={{
              background: 'var(--violet-50)',
              border: '1px solid var(--violet-200)',
              borderRadius: 14, padding: '1rem 1.1rem',
              display: 'flex', flexDirection: 'column', gap: '.6rem',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
                <FontAwesomeIcon icon={faLock} style={{ color: 'var(--violet-600)', fontSize: '.8rem' }} />
                <p style={{ margin: 0, fontSize: '.83rem', color: 'var(--violet-700)', fontWeight: 600 }}>
                  {ar ? 'هذا الاختبار خاص' : 'This quiz is private'}
                </p>
              </div>
              <p style={{ margin: 0, fontSize: '.8rem', color: 'var(--violet-600)' }}>
                {ar ? 'لمشاركته مع الآخرين، يجب تعيينه كعام أولاً.' : 'To share it with others, set it as public first.'}
              </p>

              {/* Tags requirement hint */}
              {!hasTags && (
                <div style={{
                  background: 'var(--amber-50,#fffbeb)',
                  border: '1px solid var(--amber-200,#fde68a)',
                  borderRadius: 10, padding: '.6rem .85rem',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '.5rem',
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
                    <FontAwesomeIcon icon={faTag} style={{ color: 'var(--amber-600,#d97706)', fontSize: '.75rem' }} />
                    <span style={{ fontSize: '.78rem', color: 'var(--amber-700,#b45309)', fontWeight: 600 }}>
                      {ar ? 'الوسوم مطلوبة للنشر في المجتمع' : 'Tags required to publish to Community'}
                    </span>
                  </div>
                  <button
                    onClick={() => { onClose(); navigate(`/quiz/edit/${quizId}`); }}
                    style={{
                      background: 'var(--amber-500,#f59e0b)', color: '#fff',
                      border: 'none', borderRadius: 8,
                      padding: '.3rem .65rem', fontSize: '.75rem', fontWeight: 700,
                      cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '.3rem',
                      fontFamily: 'inherit',
                    }}
                  >
                    <FontAwesomeIcon icon={faPencil} style={{ fontSize: '.65rem' }} />
                    {ar ? 'أضف وسومًا' : 'Add Tags'}
                  </button>
                </div>
              )}

              {onMakePublic && (
                <button
                  onClick={onMakePublic}
                  className="btn btn-primary"
                  style={{
                    alignSelf: isRtl ? 'flex-start' : 'flex-end',
                    fontSize: '.82rem', padding: '.5rem 1.1rem',
                    display: 'flex', alignItems: 'center', gap: '.4rem',
                  }}
                >
                  <FontAwesomeIcon icon={faLockOpen} />
                  {ar ? 'اجعله عامًا' : 'Make Public'}
                </button>
              )}
            </div>
          ) : (
            <div style={{
              background: 'var(--emerald-50, rgba(220,252,231,0.6))',
              border: '1px solid var(--emerald-200, rgba(134,239,172,0.8))',
              borderRadius: 14, padding: '1rem 1.1rem',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '.75rem',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
                <FontAwesomeIcon icon={faLockOpen} style={{ color: 'var(--emerald-600, #16a34a)', fontSize: '.8rem' }} />
                <p style={{ margin: 0, fontSize: '.83rem', color: 'var(--emerald-700, #15803d)', fontWeight: 600 }}>
                  {ar ? 'هذا الاختبار عام — الجميع يستطيع الوصول إليه' : 'This quiz is public — anyone with the link can access it'}
                </p>
              </div>
              {onMakePrivate && (
                <button
                  onClick={onMakePrivate}
                  style={{
                    flexShrink: 0,
                    background: 'var(--bg-surface)',
                    color: 'var(--rose-600)',
                    border: '1.5px solid var(--rose-300)',
                    borderRadius: 10, padding: '.45rem 1rem',
                    fontSize: '.8rem', fontWeight: 700, cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: '.4rem',
                    transition: 'all .15s',
                    fontFamily: 'var(--font)',
                  }}
                >
                  <FontAwesomeIcon icon={faLock} />
                  {ar ? 'اجعله خاصًا' : 'Make Private'}
                </button>
              )}
            </div>
          )}

          {/* ── QR Code ── */}
          <div style={{
            background: 'linear-gradient(145deg, var(--indigo-50), var(--violet-50))',
            border: '1.5px solid var(--indigo-100)',
            borderRadius: 18, padding: '1.25rem 1rem',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '.85rem',
          }}>
            <p style={{
              margin: 0,
              fontSize: '.78rem', fontWeight: 700,
              color: 'var(--indigo-600)', letterSpacing: '.06em', textTransform: 'uppercase',
            }}>
              {ar ? 'رمز QR' : 'QR Code'}
            </p>

            {/* Canvas frame */}
            <div style={{
              padding: 10,
              background: 'var(--bg-surface)',
              borderRadius: 16,
              boxShadow: '0 4px 20px rgba(79,93,192,.15)',
              border: '1.5px solid var(--indigo-100)',
              lineHeight: 0,
            }}>
              <canvas
                ref={canvasRef}
                style={{ borderRadius: 8, display: 'block' }}
              />
            </div>

            {qrGenerated && (
              <button
                onClick={downloadQR}
                style={{
                  background: 'var(--bg-surface)',
                  border: '1.5px solid var(--indigo-200)',
                  color: 'var(--indigo-600)',
                  borderRadius: 10, padding: '.45rem 1rem',
                  fontSize: '.8rem', fontWeight: 600, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: '.4rem',
                  transition: 'all .15s',
                  fontFamily: 'var(--font)',
                }}
              >
                <FontAwesomeIcon icon={faDownload} />
                {ar ? 'تحميل' : 'Download PNG'}
              </button>
            )}
          </div>

          {/* ── Share link ── */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem' }}>
            <p style={{ margin: 0, fontSize: '.78rem', fontWeight: 700, color: 'var(--muted)', letterSpacing: '.05em', textTransform: 'uppercase' }}>
              {ar ? 'رابط المشاركة' : 'Share Link'}
            </p>
            <div style={{ display: 'flex', gap: '.5rem', alignItems: 'stretch' }}>
              <div style={{
                flex: 1, display: 'flex', alignItems: 'center',
                background: 'var(--surface2)',
                border: '1.5px solid var(--border)',
                borderRadius: 10, padding: '.5rem .85rem',
                gap: '.4rem', minWidth: 0,
              }}>
                <FontAwesomeIcon icon={faArrowUpRightFromSquare} style={{ color: 'var(--muted2)', fontSize: '.75rem', flexShrink: 0 }} />
                <span style={{
                  fontFamily: 'monospace', fontSize: '.78rem',
                  color: 'var(--text2)',
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  flex: 1,
                }}>
                  {quizUrl}
                </span>
              </div>
              <button
                onClick={copyLink}
                className="btn btn-primary"
                style={{
                  flexShrink: 0,
                  background: copied
                    ? 'linear-gradient(135deg, var(--success), var(--emerald-700, #047857))'
                    : 'linear-gradient(135deg, var(--primary-hover), var(--violet-600))',
                  border: 'none',
                  borderRadius: 10, padding: '.5rem 1.1rem',
                  fontSize: '.82rem', fontWeight: 700,
                  display: 'flex', alignItems: 'center', gap: '.4rem',
                  transition: 'all .2s',
                  boxShadow: '0 3px 10px rgba(79,93,192,.3)',
                }}
              >
                <FontAwesomeIcon icon={copied ? faCheck : faClipboard} />
                {ar ? (copied ? 'تم النسخ' : 'نسخ') : (copied ? 'Copied!' : 'Copy')}
              </button>
            </div>
          </div>

          {/* ── Social ── */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem' }}>
            <p style={{ margin: 0, fontSize: '.78rem', fontWeight: 700, color: 'var(--muted)', letterSpacing: '.05em', textTransform: 'uppercase' }}>
              {ar ? 'مشاركة عبر' : 'Share via'}
            </p>
            <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
              {[
                { label: 'WhatsApp', color: '#25d366', href: `https://api.whatsapp.com/send?text=${encodeURIComponent((ar ? 'جرّب هذا الاختبار: ' : 'Take this quiz: ') + quizUrl)}` },
                { label: 'X / Twitter', color: '#000', href: `https://twitter.com/intent/tweet?text=${encodeURIComponent((ar ? 'جرّب هذا الاختبار: ' : 'Take this quiz: ') + quizUrl)}` },
                { label: 'Facebook', color: '#1877f2', href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(quizUrl)}` },
              ].map(s => (
                <button
                  key={s.label}
                  onClick={() => window.open(s.href, '_blank')}
                  style={{
                    background: 'var(--bg-surface)',
                    border: `1.5px solid ${s.color}22`,
                    color: s.color,
                    borderRadius: 10, padding: '.45rem 1rem',
                    fontSize: '.8rem', fontWeight: 600, cursor: 'pointer',
                    transition: 'background .15s',
                    fontFamily: 'var(--font)',
                  }}
                  onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.background = `${s.color}10`}
                  onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.background = 'var(--bg-surface)'}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';

interface ShareQuizModalProps {
  isOpen: boolean;
  onClose: () => void;
  quizId: number;
  quizTitle: string;
  isPublic: boolean;
  onMakePublic?: () => void;
}

export default function ShareQuizModal({ isOpen, onClose, quizId, quizTitle, isPublic, onMakePublic }: ShareQuizModalProps) {
  const { lang, isRtl } = useLang();
  const tr = useT(lang);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [qrGenerated, setQrGenerated] = useState(false);
  const [copied, setCopied] = useState(false);

  const quizUrl = `${window.location.origin}/quiz/details/${quizId}`;

  useEffect(() => {
    if (isOpen && canvasRef.current) {
      QRCode.toCanvas(canvasRef.current, quizUrl, {
        width: 150,
        margin: 1,
        color: {
          dark: '#000000',
          light: '#ffffff',
        },
      }, (error: any) => {
        if (error) {
          console.error('Failed to generate QR code:', error);
        } else {
          setQrGenerated(true);
        }
      });
    }
  }, [isOpen, quizUrl]);

  const copyToClipboard = () => {
    navigator.clipboard.writeText(quizUrl).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const downloadQR = () => {
    if (canvasRef.current) {
      const link = document.createElement('a');
      link.href = canvasRef.current.toDataURL('image/png');
      link.download = `${quizTitle}-qr.png`;
      link.click();
    }
  };

  if (!isOpen) return null;

  return (
    <div 
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="card" style={{
        width: '90%',
        maxWidth: '350px',
        padding: '1.5rem',
        direction: isRtl ? 'rtl' : 'ltr',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <h2 style={{ margin: 0 }}>
            {lang === 'ar' ? '🔗 مشاركة الاختبار' : '🔗 Share Quiz'}
          </h2>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '1.5rem',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            ✕
          </button>
        </div>

        {/* Quiz Title */}
        <div style={{
          padding: '1rem',
          backgroundColor: 'var(--bg-alt)',
          borderRadius: '4px',
          marginBottom: '1.5rem',
        }}>
          <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text2)' }}>
            {lang === 'ar' ? 'الاختبار:' : 'Quiz:'}
          </p>
          <p style={{ margin: '0.5rem 0 0 0', fontWeight: 600, fontSize: '1rem' }}>
            {quizTitle}
          </p>
        </div>

        {/* Public Warning */}
        {!isPublic && (
          <div style={{
            padding: '1rem',
            backgroundColor: '#fef3c7',
            border: '1px solid #f59e0b',
            borderRadius: '4px',
            marginBottom: '1.5rem',
          }}>
            <p style={{ margin: 0, fontSize: '0.9rem', color: '#92400e' }}>
              {lang === 'ar' ? 'هذا الاختبار خاص. لمشاركته، يجب أن يكون عامًا.' : 'This quiz is private. To share it, it must be public.'}
            </p>
            {onMakePublic && (
              <button
                className="btn btn-primary"
                onClick={onMakePublic}
                style={{ marginTop: '0.5rem', fontSize: '0.85rem' }}
              >
                {lang === 'ar' ? 'اجعله عامًا' : 'Make Public'}
              </button>
            )}
          </div>
        )}

        {/* QR Code Section */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          marginBottom: '1.5rem',
          padding: '1rem',
          backgroundColor: 'var(--bg-alt)',
          borderRadius: '4px',
        }}>
          <p style={{ margin: '0 0 1rem 0', fontSize: '0.9rem', fontWeight: 600, color: 'var(--text2)' }}>
            {lang === 'ar' ? 'كود الاستجابة السريعة' : 'QR Code'}
          </p>
          <canvas
            ref={canvasRef}
            style={{
              border: '2px solid var(--border)',
              borderRadius: '4px',
              marginBottom: '1rem',
            }}
          />
          {qrGenerated && (
            <button
              className="btn btn-soft"
              onClick={downloadQR}
              style={{ fontSize: '0.9rem' }}
            >
              📥 {lang === 'ar' ? 'تحميل' : 'Download'}
            </button>
          )}
        </div>

        {/* Link Section */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
          marginBottom: '1.5rem',
        }}>
          <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: 600, color: 'var(--text2)' }}>
            {lang === 'ar' ? 'رابط المشاركة' : 'Share Link'}
          </p>
          <div style={{
            display: 'flex',
            gap: '0.5rem',
            alignItems: 'stretch',
          }}>
            <input
              type="text"
              value={quizUrl}
              readOnly
              className="input"
              style={{
                flex: 1,
                fontFamily: 'monospace',
                fontSize: '0.9rem',
                wordBreak: 'break-all',
              }}
            />
            <button
              className="btn btn-primary"
              onClick={copyToClipboard}
              style={{
                flexShrink: 0,
                minWidth: '100px',
              }}
            >
              {copied ? '✓ ' : '📋 '}{lang === 'ar' ? 'نسخ' : 'Copy'}
            </button>
          </div>
        </div>

        {/* Social Share Options */}
        <div style={{
          display: 'flex',
          gap: '0.5rem',
          justifyContent: 'center',
          flexWrap: 'wrap',
          marginBottom: '1.5rem',
        }}>
          <button
            className="btn btn-soft"
            onClick={() => window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(`Check out this quiz: ${quizUrl}`)}`, '_blank')}
            style={{ fontSize: '0.85rem' }}
          >
            WhatsApp
          </button>
          <button
            className="btn btn-soft"
            onClick={() => window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(`Take this quiz: ${quizUrl}`)}`, '_blank')}
            style={{ fontSize: '0.85rem' }}
          >
            Twitter/X
          </button>
          <button
            className="btn btn-soft"
            onClick={() => window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(quizUrl)}`, '_blank')}
            style={{ fontSize: '0.85rem' }}
          >
            Facebook
          </button>
        </div>

        {/* Close Button */}
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            className="btn btn-ghost"
            onClick={onClose}
          >
            {lang === 'ar' ? 'إغلاق' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}

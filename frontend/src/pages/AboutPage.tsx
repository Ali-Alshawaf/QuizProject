import { useEffect, useState } from 'react';
import useInView from '../hooks/useInView';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import { faBolt, faBrain, faFileLines, faBullseye, faBookOpen, faClock, faStar, faWandMagicSparkles } from '@fortawesome/free-solid-svg-icons';

/* ─── Feature card ──────────────────────────────────────────── */
function FeatureCard({ icon, title, desc, delay, inView }: {
  icon: IconDefinition; title: string; desc: string; delay: number; inView: boolean;
}) {
  return (
    <div style={{
      padding: '1.6rem',
      borderRadius: 16,
      background: 'var(--bg-surface)',
      border: '1px solid var(--border)',
      boxShadow: '0 2px 16px rgba(79,93,192,.07)',
      backdropFilter: 'blur(8px)',
      transition: 'transform .25s, box-shadow .25s, border-color .25s',
      animation: inView ? `fadeUp .55s ${delay}ms ease both` : 'none',
      cursor: 'default',
      textAlign: 'right',
    }}
      onMouseEnter={e => {
        const el = e.currentTarget as HTMLDivElement;
        el.style.transform = 'translateY(-4px)';
        el.style.boxShadow = '0 8px 32px rgba(79,93,192,.14)';
        el.style.borderColor = 'var(--violet-300)';
      }}
      onMouseLeave={e => {
        const el = e.currentTarget as HTMLDivElement;
        el.style.transform = 'translateY(0)';
        el.style.boxShadow = '0 2px 16px rgba(79,93,192,.07)';
        el.style.borderColor = 'var(--border)';
      }}>
      <div style={{
        fontSize: '1.5rem', marginBottom: '.75rem', lineHeight: 1,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: 48, height: 48, borderRadius: 12,
        background: 'linear-gradient(135deg, rgba(79,93,192,.12), rgba(124,58,237,.08))',
      }}><FontAwesomeIcon icon={icon} /></div>
      <h3 style={{
        fontWeight: 700, fontSize: '1rem', marginBottom: '.4rem',
        color: 'var(--text)', letterSpacing: '.01em',
      }}>{title}</h3>
      <p style={{ color: 'var(--text2)', fontSize: '.875rem', lineHeight: 1.8, margin: 0 }}>{desc}</p>
    </div>
  );
}

const FEATURES: Array<{ icon: IconDefinition; title: string; desc: string }> = [
  { icon: faBolt,      title: 'توليد فوري',          desc: 'أضف نصًا أو ملفًا أو صورة واحصل على اختبار متكامل في ثوانٍ دون أي إعداد مسبق.' },
  { icon: faBrain,     title: 'أسئلة ذكية',          desc: 'تستخرج النماذج اللغوية المفاهيم الجوهرية وتحوّلها إلى أسئلة تقيس الفهم الحقيقي.' },
  { icon: faFileLines, title: 'جميع صيغ الملفات',   desc: 'PDF وDOCX والصور والنص العادي — تقرأ المنصة كل شيء وتحوّله إلى اختبار منظّم.' },
  { icon: faBullseye,  title: 'مستويات متعددة',      desc: 'اختر بين التذكر السهل أو الفهم المفاهيمي أو مستوى التطبيق والتحليل العميق.' },
  { icon: faBookOpen,  title: 'بنك أسئلة تفاعلي',   desc: 'أنشئ مكتبة أسئلة شخصية يمكن إعادة استخدامها في أي وقت للمراجعة أو التقييم.' },
  { icon: faClock,     title: 'توفير الوقت',         desc: 'اختصر ساعات إعداد الأسئلة يدويًا وركّز على تطوير العملية التعليمية وتحسين التجربة.' },
];

/* ═══════════════════════════════════════════════════════════════ */
export default function AboutPage() {
  const [heroVisible, setHeroVisible] = useState(false);
  const { ref: featRef,    inView: featInView    } = useInView(0.1);
  const { ref: missionRef, inView: missionInView } = useInView(0.15);
  const { ref: visionRef,  inView: visionInView  } = useInView(0.15);

  useEffect(() => {
    const t = setTimeout(() => setHeroVisible(true), 80);
    return () => clearTimeout(t);
  }, []);

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Noto+Kufi+Arabic:wght@400;500;600;700;800;900&display=swap');

        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(24px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes float {
          0%, 100% { transform: translateY(0) rotate(0deg); }
          50%       { transform: translateY(-10px) rotate(3deg); }
        }
        @keyframes pulse-ring {
          0%   { transform: scale(.9); opacity: .5; }
          100% { transform: scale(1.25); opacity: 0; }
        }
        @keyframes shimmer {
          0%   { background-position: -200% center; }
          100% { background-position: 200% center; }
        }

        .about-ar * { box-sizing: border-box; }
        .about-ar { font-family: 'Noto Kufi Arabic', sans-serif; direction: rtl; }
      `}</style>

      <div className="about-ar chat-wrap" style={{
        minHeight: 'calc(100vh - 60px)',
        padding: 0,
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        overflow: 'hidden',
        background: 'var(--bg-primary)',
      }}>

        {/* ── Ambient blobs ── */}
        <div style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none', overflow: 'hidden' }}>
          <div style={{
            position: 'absolute', top: '-10%', right: '-8%',
            width: 420, height: 420, borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(167,139,250,.18) 0%, transparent 70%)',
          }} />
          <div style={{
            position: 'absolute', bottom: '10%', left: '-6%',
            width: 360, height: 360, borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(79,93,192,.12) 0%, transparent 70%)',
          }} />
          <div style={{
            position: 'absolute', top: '40%', left: '30%',
            width: 280, height: 280, borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(236,72,153,.06) 0%, transparent 70%)',
          }} />
        </div>

        {/* ══ HERO ════════════════════════════════════════════════ */}
        <section style={{
          position: 'relative', zIndex: 1,
          width: '100%', maxWidth: 780,
          padding: 'clamp(3rem, 8vw, 5rem) 1.5rem clamp(2rem, 5vw, 3rem)',
          textAlign: 'center',
        }}>
          {/* Orb */}
          <div style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 80, height: 80, borderRadius: '50%',
            background: 'linear-gradient(135deg, var(--primary-hover), var(--violet-600))',
            fontSize: '1.8rem', fontWeight: 900, marginBottom: '1.5rem',
            position: 'relative',
            animation: heroVisible ? 'fadeUp .5s ease both, float 5s 1s ease-in-out infinite' : 'none',
            boxShadow: '0 8px 32px rgba(79,93,192,.35)',
            color: 'white',
            fontFamily: "'Noto Kufi Arabic', sans-serif",
          }}>
            م
            <div style={{
              position: 'absolute', inset: -8, borderRadius: '50%',
              border: '2px solid rgba(79,93,192,.4)',
              animation: 'pulse-ring 2.2s 1.5s ease-out infinite',
            }} />
          </div>

          {/* Badge */}
          <div style={{ animation: heroVisible ? 'fadeUp .5s 80ms ease both' : 'none' }}>
            <span style={{
              display: 'inline-block',
              fontSize: '.8rem', fontWeight: 700, letterSpacing: '.04em',
              color: 'var(--primary-hover)', marginBottom: '.9rem',
              background: 'rgba(79,93,192,.08)',
              padding: '.35rem 1rem', borderRadius: 99,
              border: '1px solid rgba(79,93,192,.2)',
            }}>
              عن منصة مِسبار
            </span>
          </div>

          {/* Headline */}
          <h1 style={{
            fontWeight: 900,
            fontSize: 'clamp(1.9rem, 6vw, 3.1rem)',
            lineHeight: 1.3, letterSpacing: '.01em',
            color: 'var(--text)',
            marginBottom: '1rem',
            animation: heroVisible ? 'fadeUp .6s 150ms ease both' : 'none',
          }}>
            منصة ذكية لتحويل{' '}
            <span style={{
              background: 'linear-gradient(90deg, var(--primary-hover), var(--violet-600), var(--rose-500))',
              backgroundSize: '200% auto',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              animation: 'shimmer 3s linear infinite',
            }}>
              المحتوى إلى اختبارات
            </span>
          </h1>

          {/* Divider */}
          <div style={{
            width: 60, height: 3, borderRadius: 99,
            background: 'linear-gradient(90deg, var(--primary-hover), var(--violet-400))',
            margin: '0 auto 1.1rem',
            animation: heroVisible ? 'fadeUp .5s 220ms ease both' : 'none',
          }} />

          {/* Sub */}
          <p style={{
            fontSize: 'clamp(.9rem, 2vw, 1.05rem)', lineHeight: 1.9,
            color: 'var(--text2)', maxWidth: 560, margin: '0 auto',
            animation: heroVisible ? 'fadeUp .6s 280ms ease both' : 'none',
          }}>
            تعتمد منصة مِسبار على تقنيات الذكاء الاصطناعي لمساعدة المتعلمين والمدربين
            على إنشاء اختبارات تفاعلية بسهولة وسرعة من أي محتوى تعليمي.
          </p>
        </section>

        {/* ══ WHAT WE OFFER ═══════════════════════════════════════ */}
        <section ref={missionRef} style={{
          position: 'relative', zIndex: 1,
          width: '100%', maxWidth: 780, padding: '0 1.5rem 2rem',
        }}>
          <div style={{
            borderRadius: 20,
            background: 'linear-gradient(135deg, rgba(79,93,192,.08) 0%, rgba(124,58,237,.05) 100%)',
            border: '1px solid var(--border)',
            padding: 'clamp(1.5rem, 4vw, 2.5rem)',
            animation: missionInView ? 'fadeUp .6s ease both' : 'none',
          }}>
            <div style={{
              fontSize: '.75rem', fontWeight: 700, letterSpacing: '.06em',
              color: 'var(--violet-600)', marginBottom: '.9rem',
              display: 'flex', alignItems: 'center', gap: '.5rem', justifyContent: 'flex-end',
            }}>
              <span>ما نقدّمه</span>
              <FontAwesomeIcon icon={faBullseye} />
            </div>
            <p style={{
              fontSize: 'clamp(.9rem, 2vw, 1.05rem)', lineHeight: 2,
              color: 'var(--text2)', margin: 0,
            }}>
              تتيح المنصة تحويل أي محتوى تعليمي — سواء كان{' '}
              <strong style={{ color: 'var(--primary-hover)', fontWeight: 700 }}>نصوصًا، ملفات PDF، أو حتى صور</strong>{' '}
              — إلى أسئلة اختيار من متعدد بشكل تلقائي ومنظّم. تستخدم المنصة نماذج لغوية متقدمة
              لتحليل المحتوى واستخراج المفاهيم الأساسية، ثم تحويلها إلى أسئلة يمكن استخدامها
              في الاختبارات أو المراجعة. كما توفر إمكانية إنشاء{' '}
              <strong style={{ color: 'var(--primary-hover)', fontWeight: 700 }}>بنك أسئلة تفاعلي</strong>{' '}
              يساعد المستخدمين على تقييم فهمهم للمادة التعليمية.
            </p>
          </div>
        </section>

        {/* ══ FEATURES ════════════════════════════════════════════ */}
        <section ref={featRef} style={{
          position: 'relative', zIndex: 1,
          width: '100%', maxWidth: 780, padding: '0 1.5rem 2rem',
        }}>
          <div style={{
            fontSize: '.75rem', fontWeight: 700, letterSpacing: '.06em',
            color: 'var(--muted2)', marginBottom: '1.25rem',
            textAlign: 'right',
            animation: featInView ? 'fadeUp .5s ease both' : 'none',
            display: 'flex', alignItems: 'center', gap: '.5rem', justifyContent: 'flex-end',
          }}>
            <span>ما يجعل المنصة مميزة</span>
            <FontAwesomeIcon icon={faWandMagicSparkles} />
          </div>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(220px, 100%), 1fr))',
            gap: '1rem',
          }}>
            {FEATURES.map((f, i) => (
              <FeatureCard key={i} {...f} delay={i * 80} inView={featInView} />
            ))}
          </div>
        </section>

        {/* ══ VISION ══════════════════════════════════════════════ */}
        <section ref={visionRef} style={{
          position: 'relative', zIndex: 1,
          width: '100%', maxWidth: 780,
          padding: '0 1.5rem clamp(3rem, 8vw, 5rem)',
        }}>
          <div style={{
            borderRadius: 20,
            background: 'linear-gradient(135deg, rgba(236,72,153,.05) 0%, rgba(167,139,250,.08) 100%)',
            border: '1px solid var(--border)',
            padding: 'clamp(1.5rem, 4vw, 2.5rem)',
            animation: visionInView ? 'fadeUp .6s ease both' : 'none',
            position: 'relative', overflow: 'hidden',
          }}>
            {/* decorative quote mark */}
            <div style={{
              position: 'absolute', top: '-10px', left: '1.5rem',
              fontSize: '8rem', lineHeight: 1, opacity: .05,
              color: 'var(--primary-hover)', fontFamily: 'Georgia, serif',
              pointerEvents: 'none', userSelect: 'none',
            }}>«</div>

            <div style={{
              fontSize: '.75rem', fontWeight: 700, letterSpacing: '.06em',
              color: 'var(--rose-500)', marginBottom: '.9rem',
              display: 'flex', alignItems: 'center', gap: '.5rem', justifyContent: 'flex-end',
            }}>
              <span>رؤيتنا</span>
              <FontAwesomeIcon icon={faStar} />
            </div>
            <p style={{
              fontSize: 'clamp(.9rem, 2vw, 1.05rem)', lineHeight: 2,
              color: 'var(--text2)', margin: 0,
            }}>
              سواء كنت تستعد للاختبارات، أو ترغب في إنشاء أسئلة لأي محتوى تعليمي بهدف
              التدريب أو التقييم، فإن منصة مِسبار تحوّل المحتوى التعليمي إلى{' '}
              <strong style={{ color: 'var(--violet-600)', fontWeight: 700 }}>
                تجربة تعلم تفاعلية
              </strong>{' '}
              تساعد على الفهم والمراجعة بشكل أسرع وأكثر كفاءة — مما يُمكّن المعلمين والمدربين
              من التركيز على تطوير العملية التعليمية وتحسين تجربة التعلم.
            </p>
          </div>
        </section>

      </div>
    </>
  );
}

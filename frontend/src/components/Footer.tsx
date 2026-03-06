import { Link } from 'react-router-dom';
import { useState } from 'react';
import { useLang } from '../context/LangContext';

/* ─── Bilingual copy ─────────────────────────────────────────── */
const COPY = {
  en: {
    tagline: 'Turn any content into a quiz — instantly.',
    sections: [
      {
        heading: 'Product',
        links: [
          { label: 'Generate Quiz', to: '/' },
          { label: 'My Quizzes',   to: '/quizzes' },
          { label: 'Contact',      to: '/contact' },
        ],
      },
      {
        heading: 'Company',
        links: [
          { label: 'About',        to: '/about' },
          { label: 'Contact',      to: '/contact' },
        ],
      },
      {
        heading: 'Legal',
        links: [
          { label: 'Privacy Policy', to: '/privacy' },
          { label: 'Terms of Use',   to: '/terms' },
        ],
      },
    ],
    social: 'Follow us',
    copyright: (year: number) => `© ${year} QuizAI. All rights reserved.`,
    madeWith: 'Made with',
    madeIn: 'for learners worldwide',
  },
  ar: {
    tagline: 'حوّل أي محتوى إلى اختبار — في ثوانٍ.',
    sections: [
      {
        heading: 'المنتج',
        links: [
          { label: 'إنشاء اختبار', to: '/' },
          { label: 'اختباراتي',    to: '/quizzes' },
          { label: 'تواصل معنا',   to: '/contact' },
        ],
      },
      {
        heading: 'الشركة',
        links: [
          { label: 'عن QuizAI',  to: '/about' },
          { label: 'تواصل معنا', to: '/contact' },
        ],
      },
      {
        heading: 'القانونية',
        links: [
          { label: 'سياسة الخصوصية', to: '/privacy' },
          { label: 'شروط الاستخدام', to: '/terms' },
        ],
      },
    ],
    social: 'تابعنا',
    copyright: (year: number) => `© ${year} QuizAI. جميع الحقوق محفوظة.`,
    madeWith: 'صُنع بـ',
    madeIn: 'من قلب الرياض ',
  },
} as const;

/* ─── Social icon SVGs ───────────────────────────────────────── */
const SOCIALS = [
  {
    label: 'X / Twitter',
    href: 'https://twitter.com',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.746l7.73-8.835L1.254 2.25H8.08l4.253 5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    ),
  },
  {
    label: 'LinkedIn',
    href: 'https://linkedin.com',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
      </svg>
    ),
  },
  {
    label: 'GitHub',
    href: 'https://github.com',
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
      </svg>
    ),
  },
];

type Lang = keyof typeof COPY;

/* ═══════════════════════════════════════════════════════════════ */
export function Footer() {
  const { lang, isRtl } = useLang();
  const tr = COPY[(lang as Lang) in COPY ? (lang as Lang) : 'en'];
  const year = new Date().getFullYear();

  return (
    <>
      <style>{`
        @keyframes footer-fade-in {
          from { opacity: 0; transform: translateY(16px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .footer-link {
          color: #5a6a9a;
          text-decoration: none;
          font-size: .85rem;
          transition: color .2s;
          display: inline-block;
          padding: .15rem 0;
        }
        .footer-link:hover { color: #4f5dc0; }
        .footer-social-btn {
          display: inline-flex; align-items: center; justify-content: center;
          width: 36px; height: 36px; border-radius: 8px;
          background: rgba(255,255,255,.55);
          border: 1px solid rgba(79,93,192,.18);
          color: #5a6a9a;
          text-decoration: none;
          transition: background .2s, color .2s, border-color .2s, transform .18s;
        }
        .footer-social-btn:hover {
          background: rgba(79,93,192,.12);
          border-color: rgba(79,93,192,.4);
          color: #4f5dc0;
          transform: translateY(-2px);
        }
      `}</style>

      <footer dir={isRtl ? 'rtl' : 'ltr'} style={{
        position: 'relative',
        borderTop: '1px solid rgba(79,93,192,.15)',
        background: 'linear-gradient(160deg, rgba(197,206,245,.45) 0%, rgba(232,213,240,.35) 60%, rgba(255,255,255,.5) 100%)',
        backdropFilter: 'blur(12px)',
        padding: 'clamp(2.5rem, 5vw, 3.5rem) clamp(1.25rem, 4vw, 3rem) 1.5rem',
        marginTop: 'auto',
        fontFamily: isRtl ? "'Noto Kufi Arabic', sans-serif" : "'DM Sans', sans-serif",
        color: '#1e2a5e',
      }}>

        {/* Subtle top accent line */}
        <div style={{
          position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)',
          width: 120, height: 1,
          background: 'linear-gradient(90deg, transparent, #4f5dc0, transparent)',
        }} />

        {/* Main grid */}
        <div style={{
          maxWidth: 1100, margin: '0 auto',
          display: 'grid',
          gridTemplateColumns: 'clamp(180px,28%,260px) 1fr',
          gap: 'clamp(2rem, 4vw, 4rem)',
          alignItems: 'start',
        }}>

          {/* ── Brand column ── */}
          <div>
            <Link to="/" style={{ textDecoration: 'none', display: 'inline-flex',
              alignItems: 'center', gap: '.55rem',
              fontWeight: 800, fontSize: '1.2rem', letterSpacing: '-.02em',
              color: '#1e2a5e', marginBottom: '.85rem' }}>
              <div style={{
                width: 32, height: 32, borderRadius: 8,
                background: 'linear-gradient(135deg, #3b4abf, #6674e8)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '.85rem', color: '#fff',
                boxShadow: '0 4px 12px rgba(79,93,192,.30)',
              }}>✦</div>
              QuizAI
            </Link>

            <p style={{
              fontSize: '.855rem', lineHeight: 1.7,
              color: '#5a6a9a', marginBottom: '1.25rem', maxWidth: 220,
            }}>
              {tr.tagline}
            </p>

            {/* Social icons */}
            <div>
              <p style={{ fontSize: '.72rem', fontWeight: 700, letterSpacing: '.1em',
                textTransform: 'uppercase', color: '#5a6a9a', marginBottom: '.65rem' }}>
                {tr.social}
              </p>
              <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
                {SOCIALS.map(s => (
                  <a key={s.label} href={s.href} target="_blank" rel="noopener noreferrer"
                    className="footer-social-btn" aria-label={s.label}>
                    {s.icon}
                  </a>
                ))}
              </div>
            </div>
          </div>

          {/* ── Link columns ── */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
            gap: '2rem',
          }}>
            {tr.sections.map(section => (
              <div key={section.heading}>
                <p style={{ fontSize: '.72rem', fontWeight: 700, letterSpacing: '.1em',
                  textTransform: 'uppercase', color: '#1e2a5e',
                  marginBottom: '.85rem', opacity: .75 }}>
                  {section.heading}
                </p>
                <ul style={{ listStyle: 'none', margin: 0, padding: 0,
                  display: 'flex', flexDirection: 'column', gap: '.3rem' }}>
                  {section.links.map(link => (
                    <li key={link.to + link.label}>
                      <Link to={link.to} className="footer-link">{link.label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* ── Bottom bar ── */}
        <div style={{
          maxWidth: 1100, margin: '2rem auto 0',
          paddingTop: '1.25rem',
          borderTop: '1px solid rgba(79,93,192,.12)',
          display: 'flex', flexWrap: 'wrap',
          alignItems: 'center', justifyContent: 'space-between',
          gap: '.75rem',
        }}>
          <p style={{ fontSize: '.78rem', color: '#5a6a9a', margin: 0 }}>
            {tr.copyright(year)}
          </p>
          <p style={{ fontSize: '.78rem', color: '#5a6a9a', margin: 0,
            display: 'flex', alignItems: 'center', gap: '.35rem' }}>
            {tr.madeWith}
            <span style={{ color: '#ef4444', fontSize: '.9rem' }}>♥</span>
            {tr.madeIn}
          </p>
        </div>

      </footer>
    </>
  );
}
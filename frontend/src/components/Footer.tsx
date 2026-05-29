import { Link } from 'react-router-dom';
import { useLang } from '../context/LangContext';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faWandMagicSparkles, faHeart } from '@fortawesome/free-solid-svg-icons';

const COPY = {
  en: {
    tagline: 'Turn any content into a quiz — instantly.',
    sections: [
      {
        heading: 'Product',
        links: [
          { label: 'Generate Quiz', to: '/' },
          { label: 'My Quizzes',   to: '/quizzes' },
        ],
      },
      {
        heading: 'Company',
        links: [
          { label: 'About',   to: '/about' },
          { label: 'Contact', to: '/contact' },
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
    copyright: (year: number) => `© ${year} QuizAI. جميع الحقوق محفوظة.`,
    madeWith: 'صُنع بـ',
    madeIn: 'للمتعلمين حول العالم',
  },
} as const;

type Lang = keyof typeof COPY;

export function Footer() {
  const { lang, isRtl } = useLang();
  const tr = COPY[(lang as Lang) in COPY ? (lang as Lang) : 'en'];
  const year = new Date().getFullYear();

  return (
    <footer className="footer text-center border-l-[0px] mt-[430px] mb-[430px]" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="footer-inner">
        <div className="footer-brand">
          <Link to="/" className="footer-logo">
            <div className="footer-logo-mark">
              <FontAwesomeIcon icon={faWandMagicSparkles} />
            </div>
            QuizAI
          </Link>
          <p className="footer-tagline">{tr.tagline}</p>
        </div>

        <div className="footer-sections" style={{ display: 'flex', gap: '3rem', flexWrap: 'wrap' }}>
          {tr.sections.map(section => (
            <div key={section.heading}>
              <p style={{
                fontSize: '.72rem', fontWeight: 700, letterSpacing: '.08em',
                textTransform: 'uppercase', color: 'var(--slate-400)',
                marginBottom: '.65rem',
              }}>
                {section.heading}
              </p>
              <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '.2rem' }}>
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

      <div className="footer-bottom">
        <span>{tr.copyright(year)}</span>
        <span className="footer-sep" />
        <span style={{ display: 'flex', alignItems: 'center', gap: '.3rem' }}>
          {tr.madeWith}
          <FontAwesomeIcon icon={faHeart} style={{ color: 'var(--rose-400)', fontSize: '.8rem' }} />
          {tr.madeIn}
        </span>
      </div>
    </footer>
  );
}

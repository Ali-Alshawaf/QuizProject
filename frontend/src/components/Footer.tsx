import { Link } from 'react-router-dom';
import { useLang } from '../context/LangContext';

export function Footer() {
  const { lang } = useLang();
  const ar = lang === 'ar';
  const currentYear = new Date().getFullYear();

  return (
    <footer className="footer" dir={ar ? 'rtl' : 'ltr'}>
      <div className="footer-inner">

        {/* Brand */}
        <div className="footer-brand">
          <div className="footer-logo">
            <div className="footer-logo-mark">✦</div>
            <span>QuizAI</span>
          </div>
          <p className="footer-tagline">
            {ar ? 'تعلّم بشكل أذكى مع الذكاء الاصطناعي' : 'Learn smarter with AI‑powered quizzes'}
          </p>
        </div>

        {/* Nav */}
        <nav className="footer-links">
          <Link to="/"        className="footer-link">{ar ? 'الرئيسية'  : 'Home'}</Link>
          <Link to="/about"   className="footer-link">{ar ? 'عن المنصة' : 'About'}</Link>
          <Link to="/contact" className="footer-link">{ar ? 'تواصل'     : 'Contact'}</Link>
          <a href="mailto:support@quizai.example.com" className="footer-link">
            {ar ? 'الدعم' : 'Support'}
          </a>
        </nav>

      </div>

      {/* Bottom row */}
      <div className="footer-bottom">
        <span>© {currentYear} QuizAI</span>
        <span className="footer-sep" />
        <span>{ar ? 'تطوير' : 'By'} <strong>{ar ? 'عد' : 'Ad'}</strong> 🇸🇦</span>
      </div>
    </footer>
  );
}

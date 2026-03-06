import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import { useEffect } from 'react';

export function Navbar() {
  const { user, logout, isAuthenticated } = useAuth();
  const { lang, setLang } = useLang();
  const tr = useT(lang);
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => { logout(); navigate('/'); };

  useEffect(() => {
    const onScroll = () => {
      const hdr = document.querySelector('.header');
      if (!hdr) return;
      if (window.scrollY > 10) hdr.classList.add('scrolled');
      else hdr.classList.remove('scrolled');
    };
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(path + '/');

  return (
    <header className="header">
      <div className="header-inner">
        {/* Logo */}
        <Link to="/" className="logo" style={{ textDecoration: 'none' }}>
          <div className="logo-icon">✦</div>
          <span>{tr.appName}</span>
        </Link>

        {/* Nav links */}
        <nav className="header-nav">
            <Link to="/" className={`nav-link ${isActive('/') ? 'active' : ''}`}>{tr.chat}</Link>
            {isAuthenticated && (
            <>
              {/* <Link to="/chat" className={`nav-link ${isActive('/chat') ? 'active' : ''}`}>
                <span>💬</span> {tr.chat}
              </Link> */}
              <Link to="/quizzes" className={`nav-link ${isActive('/quizzes') ? 'active' : ''}`}>
                {/* <span>📚</span> {tr.myQuizzes} */}{tr.myQuizzes}
              </Link>
            </>
          )}
            {/* <Link to="/about" className={`nav-link ${isActive('/about') ? 'active' : ''}`}>{tr.about}</Link>
            <Link to="/contact" className={`nav-link ${isActive('/contact') ? 'active' : ''}`}>{tr.contact}</Link> */}
          
        </nav>

        {/* Right actions */}
        <div className="header-actions">
          {/* Language toggle */}
          <button className="lang-btn" onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}>
            {lang === 'en' ? '🇸🇦 عربي' : '🇺🇸 English'}
          </button>

          {isAuthenticated ? (
            <>
              <span style={{ fontSize: '.8rem', color: 'var(--muted)', maxWidth: 120,
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user?.displayName}
              </span>
              <button className="btn btn-ghost" style={{ padding: '.4rem .9rem', fontSize: '.8rem' }}
                onClick={handleLogout}>
                {tr.logout}
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-ghost" style={{ padding: '.4rem .9rem', fontSize: '.8rem' }}
                onClick={() => window.dispatchEvent(new CustomEvent('open-login'))}>
                {tr.login}
              </button>
              <button className="btn btn-primary" style={{ padding: '.4rem .9rem', fontSize: '.8rem' }}
                onClick={() => window.dispatchEvent(new CustomEvent('open-register'))}>
                {tr.signup}
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

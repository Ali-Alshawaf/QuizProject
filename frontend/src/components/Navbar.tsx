import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';

export function Navbar() {
  const { user, logout, isAuthenticated } = useAuth();
  const { lang, setLang } = useLang();
  const tr = useT(lang);
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => { logout(); navigate('/login'); };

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
          {isAuthenticated && (
            <>
              <Link to="/chat" className={`nav-link ${isActive('/chat') ? 'active' : ''}`}>
                <span>💬</span> {tr.chat}
              </Link>
              <Link to="/quizzes" className={`nav-link ${isActive('/quizzes') ? 'active' : ''}`}>
                <span>📚</span> {tr.myQuizzes}
              </Link>
            </>
          )}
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
              <Link to="/login" className="btn btn-ghost" style={{ padding: '.4rem .9rem', fontSize: '.8rem' }}>
                {tr.login}
              </Link>
              <Link to="/register" className="btn btn-primary" style={{ padding: '.4rem .9rem', fontSize: '.8rem' }}>
                {tr.signup}
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

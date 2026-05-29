import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import { useEffect, useRef, useState, useCallback } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faWandMagicSparkles, faGlobe, faGear, faRightFromBracket,
  faChevronDown, faUser, faLock, faCheckCircle, faTimesCircle,
  faSun, faMoon, faBars, faTimes,
  faComments, faBookOpen, faGraduationCap, faUsers, faFilePdf,
} from '@fortawesome/free-solid-svg-icons';
import { authApi, apiError, api422Fields } from '../services/api';
import { useTheme } from '../context/ThemeContext';
import {
  validateEmail, validateNewPassword, validateMatch,
  passwordStrength, STRENGTH_META,
} from '../utils/validation';

type SettingsTab = 'general' | 'security';

/* ── Toast ────────────────────────────────────────────────────────────────── */
interface ToastState { msg: string; kind: 'success' | 'error'; id: number }

function Toast({ toast, onDone }: { toast: ToastState; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 3500);
    return () => clearTimeout(t);
  }, [toast.id, onDone]);

  return (
    <div className={`settings-toast settings-toast--${toast.kind}`}>
      <FontAwesomeIcon icon={toast.kind === 'success' ? faCheckCircle : faTimesCircle} />
      <span>{toast.msg}</span>
    </div>
  );
}

/* ── Navbar ───────────────────────────────────────────────────────────────── */
export function Navbar() {
  const { user, logout, isAuthenticated, updateUser } = useAuth();
  const { lang, setLang } = useLang();
  const { isDark, toggleTheme } = useTheme();
  const tr = useT(lang);
  const location = useLocation();
  const navigate = useNavigate();
  const ar = lang === 'ar';

  const [dropOpen, setDropOpen]         = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab]   = useState<SettingsTab>('general');
  const [toast, setToast]               = useState<ToastState | null>(null);
  const dropRef = useRef<HTMLDivElement>(null);

  /* ── General tab state ── */
  const [nameVal, setNameVal]   = useState('');
  const [emailVal, setEmailVal] = useState('');
  const [genTouched, setGenTouched] = useState({ email: false });
  const [savingProfile, setSavingProfile] = useState(false);

  /* ── Security tab state ── */
  const [curPwd, setCurPwd]   = useState('');
  const [newPwd, setNewPwd]   = useState('');
  const [confPwd, setConfPwd] = useState('');
  const [secTouched, setSecTouched] = useState({ cur: false, new: false, conf: false });
  const [curPwdErr, setCurPwdErr]   = useState('');  // server-side field error
  const [savingPwd, setSavingPwd]   = useState(false);

  const showToast = (msg: string, kind: 'success' | 'error') =>
    setToast({ msg, kind, id: Date.now() });
  const dismissToast = useCallback(() => setToast(null), []);

  /* ── Computed validation ── */
  const emailErr  = genTouched.email ? validateEmail(emailVal, ar) : '';
  const genCanSave = nameVal.trim() !== '' || (emailVal !== '' && !validateEmail(emailVal, ar));

  const newPwdErr  = secTouched.new  ? validateNewPassword(newPwd, ar) : '';
  const confPwdErr = secTouched.conf ? validateMatch(newPwd, confPwd, ar) : '';
  const curPwdClientErr = secTouched.cur && !curPwd.trim()
    ? (ar ? 'كلمة المرور الحالية مطلوبة.' : 'Current password is required.')
    : '';
  const activeCurPwdErr = curPwdErr || curPwdClientErr;

  const strength     = passwordStrength(newPwd);
  const strengthMeta = STRENGTH_META[strength];

  const secCanSave = !!curPwd && !validateNewPassword(newPwd, ar) && !validateMatch(newPwd, confPwd, ar) && !!confPwd;

  // Close mobile menu on route change
  useEffect(() => { setMobileMenuOpen(false); }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => {
      document.querySelector('.header')?.classList.toggle('scrolled', window.scrollY > 8);
    };
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropRef.current && !dropRef.current.contains(e.target as Node))
        setDropOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const openSettings = () => {
    setDropOpen(false);
    setNameVal(user?.displayName ?? '');
    setEmailVal(user?.email ?? '');
    setGenTouched({ email: false });
    setCurPwd(''); setNewPwd(''); setConfPwd('');
    setSecTouched({ cur: false, new: false, conf: false });
    setCurPwdErr('');
    setSettingsTab('general');
    setShowSettings(true);
  };

  /* ── Handlers ── */
  const handleSaveProfile = async () => {
    setGenTouched({ email: true });
    if (emailVal && validateEmail(emailVal, ar)) return;
    setSavingProfile(true);
    try {
      const res = await authApi.updateProfile({
        displayName: nameVal || undefined,
        email: emailVal || undefined,
      });
      updateUser(res);
      showToast(tr.profileUpdated, 'success');
    } catch (e) {
      showToast(apiError(e, lang), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    setSecTouched({ cur: true, new: true, conf: true });
    setCurPwdErr('');
    if (!curPwd || validateNewPassword(newPwd, ar) || validateMatch(newPwd, confPwd, ar) || !confPwd) return;
    setSavingPwd(true);
    try {
      await authApi.changePassword({ currentPassword: curPwd, newPassword: newPwd });
      showToast(tr.passwordChanged, 'success');
      setCurPwd(''); setNewPwd(''); setConfPwd('');
      setSecTouched({ cur: false, new: false, conf: false });
    } catch (e) {
      const fields = api422Fields(e);
      if (fields['currentPassword']) {
        /* Surface the server-validated "wrong current password" directly on the field */
        setCurPwdErr(
          ar ? tr.incorrectCurrentPassword : fields['currentPassword']
        );
      } else {
        showToast(apiError(e, lang), 'error');
      }
    } finally {
      setSavingPwd(false);
    }
  };

  const handleLogout = () => { setDropOpen(false); logout(); navigate('/'); };

  const isActive = (path: string) =>
    location.pathname === path || location.pathname.startsWith(path + '/');
  const isRtl = lang === 'ar';

  return (
    <>
      <header className="header">
        <div className="header-inner">
          <Link to="/" className="logo">
            <div className="logo-icon"><FontAwesomeIcon icon={faWandMagicSparkles} /></div>
            <span>QuizAI</span>
          </Link>

          <nav className="header-nav">
            <Link to="/" className={`nav-link${location.pathname === '/' ? ' active' : ''}`}>
              {tr.chat}
            </Link>
            {isAuthenticated && (
              <Link to="/quizzes" className={`nav-link${isActive('/quizzes') ? ' active' : ''}`}>
                {tr.myQuizzes}
              </Link>
            )}
            <Link
              to="/step"
              className={`nav-link${isActive('/step') ? ' active' : ''}`}
              style={{
                background: isActive('/step')
                  ? 'linear-gradient(135deg, var(--indigo-500), var(--violet-600))'
                  : 'linear-gradient(135deg, rgba(99,102,241,.12), rgba(139,92,246,.12))',
                color: isActive('/step') ? 'white' : 'var(--indigo-600, #4f46e5)',
                borderRadius: 8,
                padding: '.25rem .75rem',
                fontWeight: 700,
                border: isActive('/step') ? 'none' : '1px solid rgba(99,102,241,.25)',
                transition: 'all .15s',
              }}
            >
              STEP
            </Link>
            <Link to="/community" className={`nav-link${isActive('/community') ? ' active' : ''}`}>
              {ar ? 'المجتمع' : 'Community'}
            </Link>
            <Link to="/pdf-split" className={`nav-link${isActive('/pdf-split') ? ' active' : ''}`}>
              {tr.pdfSplitter}
            </Link>
          </nav>

          <div className="header-actions">
            {/* Hamburger — mobile only */}
            <button
              className="mobile-menu-btn"
              onClick={() => setMobileMenuOpen(o => !o)}
              aria-label="Toggle menu"
            >
              <FontAwesomeIcon icon={mobileMenuOpen ? faTimes : faBars} />
            </button>

            {/* Preferences group: theme + lang — always visible, matched pair */}
            <div className="nav-prefs">
              <button
                className="theme-toggle-btn"
                onClick={toggleTheme}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                title={isDark ? 'Light mode' : 'Dark mode'}
              >
                <FontAwesomeIcon icon={isDark ? faSun : faMoon} />
              </button>
              <div className="nav-prefs-divider" />
              <button className="lang-btn nav-prefs-lang" onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}>
                <FontAwesomeIcon icon={faGlobe} />
                {lang === 'en' ? 'عربي' : 'English'}
              </button>
            </div>

            {isAuthenticated ? (
              <>
                <div className="nav-prefs-sep" />
                <div className="profile-dropdown-wrap" ref={dropRef}>
                  <button
                    className="profile-trigger"
                    onClick={() => setDropOpen(o => !o)}
                    aria-expanded={dropOpen}
                  >
                    <span className="user-avatar">
                      {user?.displayName?.slice(0, 2).toUpperCase() ?? '?'}
                    </span>
                    <span className="profile-trigger-name">{user?.displayName}</span>
                    <FontAwesomeIcon icon={faChevronDown} style={{
                      fontSize: '.65rem', color: 'var(--muted)',
                      transition: 'transform .2s',
                      transform: dropOpen ? 'rotate(180deg)' : 'none',
                    }} />
                  </button>

                  {dropOpen && (
                    <div className={`profile-dropdown-card${isRtl ? ' rtl' : ''}`}>
                      <div className="profile-dropdown-user">
                        <span className="user-avatar" style={{ width: 36, height: 36, fontSize: '.9rem' }}>
                          {user?.displayName?.slice(0, 2).toUpperCase() ?? '?'}
                        </span>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '.88rem', color: 'var(--text)' }}>{user?.displayName}</div>
                          <div style={{ fontSize: '.75rem', color: 'var(--muted)', marginTop: 1 }}>{user?.email}</div>
                        </div>
                      </div>
                      <div className="profile-dropdown-divider" />
                      <button className="profile-dropdown-item" onClick={openSettings}>
                        <FontAwesomeIcon icon={faGear} style={{ width: 14 }} />{tr.settings}
                      </button>
                      <div className="profile-dropdown-divider" />
                      <button className="profile-dropdown-item danger" onClick={handleLogout}>
                        <FontAwesomeIcon icon={faRightFromBracket} style={{ width: 14 }} />{tr.logout}
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <button className="btn btn-ghost" style={{ padding: '.32rem .8rem', fontSize: '.82rem' }}
                  onClick={() => window.dispatchEvent(new CustomEvent('open-login'))}>
                  {tr.login}
                </button>
                <button className="btn btn-primary" style={{ padding: '.32rem .8rem', fontSize: '.82rem' }}
                  onClick={() => window.dispatchEvent(new CustomEvent('open-register'))}>
                  {tr.signup}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* ── Mobile nav drawer ── */}
      {mobileMenuOpen && (
        <div className="mobile-nav-drawer" dir={ar ? 'rtl' : 'ltr'}>

          {/* Logged-in user banner */}
          {isAuthenticated && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: '.75rem',
              padding: '.65rem .85rem', marginBottom: '.25rem',
              background: 'var(--bg)', borderRadius: 12,
            }}>
              <span className="user-avatar" style={{ width: 36, height: 36, fontSize: '.85rem', flexShrink: 0 }}>
                {user?.displayName?.slice(0, 2).toUpperCase() ?? '?'}
              </span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: '.9rem', color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {user?.displayName}
                </div>
                <div style={{ fontSize: '.75rem', color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {user?.email}
                </div>
              </div>
            </div>
          )}

          {/* Nav links */}
          <Link to="/" className={`mobile-nav-link${location.pathname === '/' ? ' active' : ''}`} onClick={() => setMobileMenuOpen(false)}>
            <FontAwesomeIcon icon={faComments} style={{ width: 16, opacity: .7 }} />
            {tr.chat}
          </Link>
          {isAuthenticated && (
            <Link to="/quizzes" className={`mobile-nav-link${isActive('/quizzes') ? ' active' : ''}`} onClick={() => setMobileMenuOpen(false)}>
              <FontAwesomeIcon icon={faBookOpen} style={{ width: 16, opacity: .7 }} />
              {tr.myQuizzes}
            </Link>
          )}
          <Link
            to="/step"
            className={`mobile-nav-link${isActive('/step') ? ' active' : ''}`}
            onClick={() => setMobileMenuOpen(false)}
          >
            <FontAwesomeIcon icon={faGraduationCap} style={{ width: 16, opacity: .7 }} />
            STEP
          </Link>
          <Link to="/community" className={`mobile-nav-link${isActive('/community') ? ' active' : ''}`} onClick={() => setMobileMenuOpen(false)}>
            <FontAwesomeIcon icon={faUsers} style={{ width: 16, opacity: .7 }} />
            {ar ? 'المجتمع' : 'Community'}
          </Link>
          <Link to="/pdf-split" className={`mobile-nav-link${isActive('/pdf-split') ? ' active' : ''}`} onClick={() => setMobileMenuOpen(false)}>
            <FontAwesomeIcon icon={faFilePdf} style={{ width: 16, opacity: .7 }} />
            {tr.pdfSplitter}
          </Link>

          {/* Preferences row */}
          <div style={{
            display: 'flex', gap: '.5rem', alignItems: 'center',
            padding: '.6rem .85rem', marginTop: '.25rem',
            borderTop: '1px solid var(--border)',
          }}>
            <button
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              style={{
                flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '.45rem',
                padding: '.5rem', borderRadius: 10, border: '1.5px solid var(--border)',
                background: 'var(--bg)', color: 'var(--text)', cursor: 'pointer',
                fontFamily: 'inherit', fontSize: '.83rem', fontWeight: 600,
              }}
            >
              <FontAwesomeIcon icon={isDark ? faSun : faMoon} />
              {isDark ? (ar ? 'فاتح' : 'Light') : (ar ? 'داكن' : 'Dark')}
            </button>
            <button
              onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}
              style={{
                flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '.45rem',
                padding: '.5rem', borderRadius: 10, border: '1.5px solid var(--border)',
                background: 'var(--bg)', color: 'var(--text)', cursor: 'pointer',
                fontFamily: 'inherit', fontSize: '.83rem', fontWeight: 600,
              }}
            >
              <FontAwesomeIcon icon={faGlobe} />
              {lang === 'en' ? 'عربي' : 'English'}
            </button>
          </div>

          {/* Auth actions */}
          {isAuthenticated ? (
            <div style={{
              display: 'flex', gap: '.5rem',
              padding: '0 .85rem .35rem',
            }}>
              <button
                className="btn btn-ghost"
                style={{ flex: 1, fontSize: '.83rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '.4rem' }}
                onClick={() => { setMobileMenuOpen(false); openSettings(); }}
              >
                <FontAwesomeIcon icon={faGear} />
                {tr.settings}
              </button>
              <button
                className="btn btn-ghost"
                style={{ flex: 1, fontSize: '.83rem', color: 'var(--rose-500)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '.4rem' }}
                onClick={() => { setMobileMenuOpen(false); handleLogout(); }}
              >
                <FontAwesomeIcon icon={faRightFromBracket} />
                {tr.logout}
              </button>
            </div>
          ) : (
            <div className="mobile-nav-auth">
              <button className="btn btn-ghost" style={{ flex: 1 }}
                onClick={() => { setMobileMenuOpen(false); window.dispatchEvent(new CustomEvent('open-login')); }}>
                {tr.login}
              </button>
              <button className="btn btn-primary" style={{ flex: 1 }}
                onClick={() => { setMobileMenuOpen(false); window.dispatchEvent(new CustomEvent('open-register')); }}>
                {tr.signup}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── Toast ── */}
      {toast && <Toast toast={toast} onDone={dismissToast} />}

      {/* ── Settings Modal ── */}
      {showSettings && (
        <div
          className="modal-overlay settings-overlay"
          onClick={e => { if (e.target === e.currentTarget) setShowSettings(false); }}
        >
          <div className="settings-card" dir={isRtl ? 'rtl' : 'ltr'}>

            {/* Header */}
            <div className="settings-header">
              <div className="settings-header-info">
                <span className="settings-avatar">
                  {user?.displayName?.slice(0, 2).toUpperCase() ?? '?'}
                </span>
                <div>
                  <div className="settings-header-name">{user?.displayName}</div>
                  <div className="settings-header-email">{user?.email}</div>
                </div>
              </div>
              <button className="settings-close-btn" onClick={() => setShowSettings(false)}>✕</button>
            </div>

            {/* Tab bar */}
            <div className="settings-tabs">
              <button
                className={`settings-tab${settingsTab === 'general' ? ' active' : ''}`}
                onClick={() => setSettingsTab('general')}
              >
                <FontAwesomeIcon icon={faUser} />
                {ar ? 'معلومات الحساب' : 'General'}
              </button>
              <button
                className={`settings-tab${settingsTab === 'security' ? ' active' : ''}`}
                onClick={() => setSettingsTab('security')}
              >
                <FontAwesomeIcon icon={faLock} />
                {ar ? 'الأمان' : 'Security'}
              </button>
            </div>

            {/* Tab body */}
            <div className="settings-body">

              {/* ── General tab ── */}
              {settingsTab === 'general' && (
                <div className="settings-section">
                  <p className="settings-section-desc">
                    {ar
                      ? 'حدّث اسمك وبريدك الإلكتروني المعروض في التطبيق.'
                      : 'Update the name and email displayed across the app.'}
                  </p>

                  <div className="settings-field">
                    <label className="settings-label">{tr.updateName}</label>
                    <input
                      className={`input${nameVal.trim() ? ' input--success' : ''}`}
                      type="text"
                      value={nameVal}
                      onChange={e => setNameVal(e.target.value)}
                      placeholder={user?.displayName ?? tr.namePlaceholder}
                    />
                  </div>

                  <div className="settings-field">
                    <label className="settings-label">{tr.updateEmail}</label>
                    <input
                      className={`input${emailErr ? ' input--error' : emailVal && !emailErr ? ' input--success' : ''}`}
                      type="email"
                      value={emailVal}
                      onChange={e => { setEmailVal(e.target.value); }}
                      onBlur={() => setGenTouched(t => ({ ...t, email: true }))}
                      placeholder={user?.email ?? tr.emailPlaceholder}
                    />
                    {emailErr && <p className="field-hint field-hint--error">{emailErr}</p>}
                  </div>

                  <button
                    className="btn btn-primary settings-save-btn"
                    onClick={handleSaveProfile}
                    disabled={savingProfile || !genCanSave}
                  >
                    {savingProfile
                      ? <><span className="spinner-sm" /> {tr.saving}</>
                      : tr.saveChanges}
                  </button>
                </div>
              )}

              {/* ── Security tab ── */}
              {settingsTab === 'security' && (
                <div className="settings-section">
                  <p className="settings-section-desc">
                    {ar
                      ? 'استخدم كلمة مرور قوية لتأمين حسابك.'
                      : 'Use a strong password to keep your account secure.'}
                  </p>

                  {/* Current password */}
                  <div className="settings-field">
                    <label className="settings-label">{tr.currentPassword}</label>
                    <input
                      className={`input${activeCurPwdErr ? ' input--error' : curPwd && !activeCurPwdErr ? ' input--success' : ''}`}
                      type="password"
                      value={curPwd}
                      onChange={e => { setCurPwd(e.target.value); setCurPwdErr(''); }}
                      onBlur={() => setSecTouched(t => ({ ...t, cur: true }))}
                      placeholder="••••••••"
                      autoComplete="current-password"
                    />
                    {activeCurPwdErr && (
                      <p className="field-hint field-hint--error">{activeCurPwdErr}</p>
                    )}
                  </div>

                  {/* New password */}
                  <div className="settings-field">
                    <label className="settings-label">{tr.newPassword}</label>
                    <input
                      className={`input${newPwdErr ? ' input--error' : newPwd && !validateNewPassword(newPwd, ar) ? ' input--success' : ''}`}
                      type="password"
                      value={newPwd}
                      onChange={e => setNewPwd(e.target.value)}
                      onBlur={() => setSecTouched(t => ({ ...t, new: true }))}
                      placeholder={tr.passwordPlaceholder}
                      autoComplete="new-password"
                    />
                    {newPwd && (
                      <>
                        <div className="pwd-strength-track">
                          <div className="pwd-strength-fill"
                            style={{ width: `${strengthMeta.pct}%`, background: strengthMeta.color }} />
                        </div>
                        <p className="pwd-strength-label" style={{ color: strengthMeta.color }}>
                          {ar ? strengthMeta.labelAr : strengthMeta.label}
                        </p>
                      </>
                    )}
                    {newPwdErr && <p className="field-hint field-hint--error">{newPwdErr}</p>}
                    {!newPwdErr && !newPwd && (
                      <p className="field-hint field-hint--muted">{tr.passwordStrengthHint}</p>
                    )}
                  </div>

                  {/* Confirm password */}
                  <div className="settings-field">
                    <label className="settings-label">{tr.confirmNewPassword}</label>
                    <input
                      className={`input${confPwdErr ? ' input--error' : confPwd && newPwd === confPwd ? ' input--success' : ''}`}
                      type="password"
                      value={confPwd}
                      onChange={e => setConfPwd(e.target.value)}
                      onBlur={() => setSecTouched(t => ({ ...t, conf: true }))}
                      placeholder={tr.passwordPlaceholder}
                      autoComplete="new-password"
                    />
                    {confPwdErr && <p className="field-hint field-hint--error">{confPwdErr}</p>}
                    {confPwd && newPwd === confPwd && (
                      <p className="field-hint field-hint--ok">
                        {ar ? 'كلمتا المرور متطابقتان ✓' : 'Passwords match ✓'}
                      </p>
                    )}
                  </div>

                  <button
                    className="btn btn-primary settings-save-btn"
                    onClick={handleChangePassword}
                    disabled={savingPwd || !secCanSave}
                  >
                    {savingPwd
                      ? <><span className="spinner-sm" /> {tr.saving}</>
                      : tr.changePassword}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <style>{`
        /* ── Preferences group (theme + lang pair) ───────── */
        .nav-prefs {
          display: flex; align-items: center;
          border: 1.5px solid var(--border);
          border-radius: 10px; overflow: hidden;
          background: var(--bg-surface);
          transition: border-color .18s;
          flex-shrink: 0;
        }
        .nav-prefs:hover { border-color: var(--violet-300); }
        .nav-prefs .theme-toggle-btn {
          border: none !important;
          border-radius: 0 !important;
          height: 34px; width: 34px;
          background: transparent;
        }
        .nav-prefs-divider {
          width: 1px; height: 18px; flex-shrink: 0;
          background: var(--border);
          margin: 0;
        }
        .nav-prefs-lang {
          border: none !important;
          border-radius: 0 !important;
          height: 34px; padding: 0 .7rem;
          font-size: .79rem;
          background: transparent;
          white-space: nowrap;
        }
        .nav-prefs-sep {
          width: 1px; height: 22px; flex-shrink: 0;
          background: var(--border);
          margin: 0 .1rem;
        }
        [data-theme="dark"] .nav-prefs { border-color: rgba(148,163,184,0.15); }
        [data-theme="dark"] .nav-prefs:hover { border-color: var(--violet-500); }
        [data-theme="dark"] .nav-prefs-divider { background: rgba(148,163,184,0.15); }
        [data-theme="dark"] .nav-prefs-sep { background: rgba(148,163,184,0.15); }
        @media (max-width: 480px) {
          .nav-prefs-lang { font-size: .72rem; padding: 0 .5rem; }
        }

        /* ── Profile dropdown ─────────────────────────────── */
        .profile-dropdown-wrap { position: relative; }
        .profile-trigger {
          display: flex; align-items: center; gap: .45rem;
          padding: .3rem .6rem .3rem .3rem;
          border-radius: 999px;
          border: 1.5px solid var(--border);
          background: var(--bg-surface);
          cursor: pointer;
          transition: border-color .18s, box-shadow .18s;
          font-family: var(--font);
        }
        .profile-trigger:hover {
          border-color: var(--violet-300);
          box-shadow: 0 2px 12px rgba(139,92,246,.12);
        }
        .profile-trigger-name {
          font-size: .8rem; font-weight: 600; color: var(--text2);
          max-width: 90px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
        }
        .profile-dropdown-card {
          position: absolute; top: calc(100% + 8px); right: 0;
          min-width: 210px;
          background: var(--bg-surface);
          border: 1.5px solid var(--border);
          border-radius: 16px;
          box-shadow: 0 8px 32px rgba(100,120,230,.18);
          padding: .5rem; z-index: 9999;
          animation: fadeSlideDown .15s ease;
          backdrop-filter: blur(16px);
        }
        .profile-dropdown-card.rtl { right: auto; left: 0; }
        @keyframes fadeSlideDown {
          from { opacity: 0; transform: translateY(-6px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .profile-dropdown-user {
          display: flex; align-items: center; gap: .65rem;
          padding: .6rem .75rem .75rem;
        }
        .profile-dropdown-divider { height: 1px; background: var(--border); margin: .25rem 0; }
        .profile-dropdown-item {
          display: flex; align-items: center; gap: .65rem;
          width: 100%; padding: .55rem .75rem; border-radius: 10px;
          border: none; background: transparent;
          font-family: var(--font); font-size: .84rem; font-weight: 600;
          color: var(--text2); cursor: pointer;
          transition: background .14s, color .14s; text-align: start;
        }
        .profile-dropdown-item:hover { background: var(--violet-50); color: var(--violet-700); }
        .profile-dropdown-item.danger { color: var(--danger); }
        .profile-dropdown-item.danger:hover { background: var(--rose-50); color: var(--danger); }

        /* ── Toast ───────────────────────────────────────── */
        .settings-toast {
          position: fixed; bottom: 2rem; left: 50%;
          transform: translateX(-50%);
          display: flex; align-items: center; gap: .6rem;
          padding: .75rem 1.4rem;
          border-radius: 999px;
          font-size: .875rem; font-weight: 600;
          box-shadow: 0 8px 32px rgba(0,0,0,.15);
          z-index: 99999;
          animation: toastIn .25s cubic-bezier(.22,1,.36,1) both;
          white-space: nowrap;
        }
        @keyframes toastIn {
          from { opacity: 0; transform: translateX(-50%) translateY(12px); }
          to   { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
        .settings-toast--success { background: var(--emerald-50, #f0fdf4); color: var(--emerald-700, #15803d); border: 1.5px solid var(--emerald-200, #bbf7d0); }
        .settings-toast--error   { background: var(--rose-50);             color: var(--rose-700);              border: 1.5px solid var(--rose-200);              }

        /* ── Settings overlay ────────────────────────────── */
        .settings-overlay { align-items: center !important; padding: 1rem !important; }
        @media (max-width: 500px) {
          .settings-overlay { align-items: flex-end !important; padding: 0 !important; }
        }

        /* ── Settings card ───────────────────────────────── */
        .settings-card {
          width: 100%; max-width: 460px;
          background: var(--bg-surface);
          border: 1.5px solid var(--border);
          border-radius: 24px;
          box-shadow: 0 24px 64px rgba(100,110,230,.18), 0 2px 8px rgba(0,0,0,.06);
          overflow: hidden;
          backdrop-filter: blur(24px);
          animation: cardIn .22s cubic-bezier(.22,1,.36,1) both;
        }
        @keyframes cardIn {
          from { opacity: 0; transform: scale(.96) translateY(8px); }
          to   { opacity: 1; transform: scale(1) translateY(0); }
        }
        @media (max-width: 500px) {
          .settings-card { max-width: 100%; border-radius: 24px 24px 0 0; }
        }

        /* ── Settings header ─────────────────────────────── */
        .settings-header {
          display: flex; align-items: center; justify-content: space-between; gap: 1rem;
          padding: 1.5rem 1.5rem 1.25rem;
          background: linear-gradient(135deg, rgba(99,102,241,.06), rgba(139,92,246,.06));
          border-bottom: 1px solid var(--border);
        }
        .settings-header-info { display: flex; align-items: center; gap: .8rem; }
        .settings-avatar {
          width: 42px; height: 42px; border-radius: 12px;
          background: linear-gradient(135deg, var(--indigo-500), var(--violet-500));
          color: white; font-size: .95rem; font-weight: 800;
          display: flex; align-items: center; justify-content: center; flex-shrink: 0;
        }
        .settings-header-name  { font-weight: 800; font-size: .95rem; color: var(--text); }
        .settings-header-email { font-size: .78rem; color: var(--muted); margin-top: 1px; }
        .settings-close-btn {
          width: 30px; height: 30px; border-radius: 8px;
          border: 1.5px solid var(--border); background: var(--bg-surface);
          color: var(--muted); cursor: pointer; font-size: .82rem;
          display: flex; align-items: center; justify-content: center;
          transition: background .14s, color .14s; font-family: var(--font); flex-shrink: 0;
        }
        .settings-close-btn:hover { background: var(--surface2); color: var(--text); }

        /* ── Tabs ────────────────────────────────────────── */
        .settings-tabs {
          display: flex; border-bottom: 1px solid var(--border);
          background: var(--surface2); padding: 0 1rem; gap: .25rem;
        }
        .settings-tab {
          display: flex; align-items: center; gap: .45rem;
          padding: .85rem .9rem .75rem;
          border: none; background: transparent;
          font-family: var(--font); font-size: .83rem; font-weight: 600;
          color: var(--muted); cursor: pointer;
          border-bottom: 2.5px solid transparent;
          transition: color .15s, border-color .15s; margin-bottom: -1px;
        }
        .settings-tab:hover { color: var(--text2); }
        .settings-tab.active { color: var(--indigo-600); border-bottom-color: var(--indigo-500); }

        /* ── Body ────────────────────────────────────────── */
        .settings-body { padding: 1.5rem; }
        .settings-section { display: flex; flex-direction: column; gap: 1.1rem; }
        .settings-section-desc {
          font-size: .82rem; color: var(--muted); line-height: 1.55;
          margin: 0; padding: .65rem .9rem;
          background: var(--surface2); border-radius: 10px; border: 1px solid var(--border);
        }
        .settings-field { display: flex; flex-direction: column; gap: .4rem; }
        .settings-label { font-size: .8rem; font-weight: 700; color: var(--text2); letter-spacing: .01em; }
        .settings-save-btn {
          width: 100% !important; font-size: .875rem !important;
          display: flex !important; align-items: center; justify-content: center; gap: .4rem;
          margin-top: .25rem;
        }

        /* ── Hamburger button ─────────────────────────────── */
        .mobile-menu-btn {
          display: none;
          align-items: center; justify-content: center;
          width: 36px; height: 36px;
          border: 1.5px solid var(--border);
          border-radius: 10px;
          background: var(--bg-surface);
          color: var(--text);
          cursor: pointer;
          font-size: 1rem;
          flex-shrink: 0;
          transition: border-color .15s, background .15s;
        }
        .mobile-menu-btn:hover { border-color: var(--indigo-400); background: var(--indigo-50,#eef2ff); }
        [data-theme="dark"] .mobile-menu-btn:hover { background: rgba(99,102,241,.15); }

        /* ── Mobile nav drawer ────────────────────────────── */
        .mobile-nav-drawer {
          display: none;
          position: fixed;
          top: var(--header-h);
          left: 0; right: 0;
          background: var(--bg-surface);
          border-bottom: 1.5px solid var(--border);
          box-shadow: 0 8px 24px rgba(0,0,0,.12);
          z-index: 999;
          padding: .75rem 1rem;
          flex-direction: column;
          gap: .25rem;
          animation: mobileNavIn .18s ease;
        }
        @keyframes mobileNavIn {
          from { opacity: 0; transform: translateY(-8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .mobile-nav-link {
          display: flex; align-items: center;
          padding: .7rem 1rem;
          border-radius: 10px;
          font-size: .95rem; font-weight: 600;
          color: var(--text2);
          text-decoration: none;
          transition: background .15s, color .15s;
        }
        .mobile-nav-link:hover { background: var(--bg); color: var(--text); }
        .mobile-nav-link.active {
          background: var(--indigo-50,#eef2ff);
          color: var(--indigo-600,#4f46e5);
        }
        [data-theme="dark"] .mobile-nav-link.active {
          background: rgba(99,102,241,.15);
          color: var(--indigo-400,#818cf8);
        }
        .mobile-nav-link--step {
          background: linear-gradient(135deg,rgba(99,102,241,.1),rgba(139,92,246,.1));
          color: var(--indigo-600,#4f46e5);
          border: 1px solid rgba(99,102,241,.2);
          font-weight: 700;
        }
        .mobile-nav-link--step.active {
          background: linear-gradient(135deg,var(--indigo-500),var(--violet-600,#7c3aed));
          color: #fff;
          border-color: transparent;
        }
        .mobile-nav-auth {
          display: flex; gap: .5rem;
          padding: .5rem 0 .25rem;
          border-top: 1px solid var(--border);
          margin-top: .25rem;
        }

        @media (max-width: 768px) {
          .mobile-menu-btn   { display: flex; }
          .mobile-nav-drawer { display: flex; }
        }
      `}</style>
    </>
  );
}

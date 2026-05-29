import { useState, FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { authApi, apiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import { validateEmail } from '../utils/validation';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faWandMagicSparkles } from '@fortawesome/free-solid-svg-icons';

export default function LoginPage() {
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched]   = useState({ email: false, password: false });
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);
  const { login }   = useAuth();
  const navigate    = useNavigate();
  const [params]    = useSearchParams();
  const { lang, isRtl } = useLang();
  const tr          = useT(lang);
  const ar          = lang === 'ar';
  const sessionExpired = params.get('reason') === 'expired';

  const clearServerError = () => { if (error) setError(''); };

  const emailErr = touched.email    ? validateEmail(email, ar) : '';
  const pwdErr   = touched.password && !password.trim()
    ? (ar ? 'كلمة المرور مطلوبة.' : 'Password is required.')
    : '';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched({ email: true, password: true });
    const eErr = validateEmail(email, ar);
    if (eErr || !password.trim()) return;
    setError('');
    setLoading(true);
    try {
      const data = await authApi.login({ email, password });
      login(data);
      navigate('/chat');
    } catch (err) {
      setError(apiError(err, lang));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-center" dir={isRtl ? 'rtl' : 'ltr'}>
      <div style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none',
        background: 'radial-gradient(ellipse at 20% 60%, rgba(34,197,94,.08) 0%, transparent 60%), radial-gradient(ellipse at 80% 30%, rgba(22,163,74,.06) 0%, transparent 50%)' }} />

      <div style={{ position: 'relative', zIndex: 1, width: '100%', maxWidth: 420,
        animation: 'fadeUp .4s ease both' }}>
        <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '.6rem',
            fontWeight: 800, fontSize: '1.4rem', letterSpacing: '-.02em' }}>
            <div className="logo-icon" style={{ width: 40, height: 40, fontSize: '1.1rem' }}><FontAwesomeIcon icon={faWandMagicSparkles} /></div>
            QuizAI
          </div>
        </div>

        <div className="card" style={{ padding: '2rem' }}>
          <h2 style={{ fontWeight: 800, fontSize: '1.35rem', marginBottom: '.35rem', letterSpacing: '-.02em' }}>
            {tr.welcomeBack}
          </h2>
          <p style={{ color: 'var(--muted)', marginBottom: '1.5rem', fontSize: '.9rem' }}>
            {tr.signInSub}
          </p>

          {sessionExpired && (
            <div className="alert" style={{
              background: 'var(--amber-50, #fffbeb)',
              border: '1px solid var(--amber-300, #fcd34d)',
              color: 'var(--amber-800, #92400e)',
              borderRadius: 8, padding: '.65rem 1rem',
              fontSize: '.83rem', marginBottom: '1rem',
            }}>
              {ar ? 'انتهت جلستك. يرجى تسجيل الدخول مرة أخرى.' : 'Your session has expired. Please sign in again.'}
            </div>
          )}

          {error && (
            <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label className="label">{tr.email}</label>
              <input
                className={`input${emailErr ? ' input--error' : email && !emailErr ? ' input--success' : ''}`}
                type="email"
                placeholder={tr.emailPlaceholder}
                value={email}
                onChange={e => { setEmail(e.target.value); clearServerError(); }}
                onBlur={() => setTouched(t => ({ ...t, email: true }))}
                autoComplete="email"
              />
              {emailErr && <p className="field-hint field-hint--error">{emailErr}</p>}
            </div>

            <div className="field">
              <label className="label">{tr.password}</label>
              <input
                className={`input${pwdErr ? ' input--error' : password && !pwdErr ? ' input--success' : ''}`}
                type="password"
                placeholder={tr.passwordPlaceholder}
                value={password}
                onChange={e => { setPassword(e.target.value); clearServerError(); }}
                onBlur={() => setTouched(t => ({ ...t, password: true }))}
                autoComplete="current-password"
              />
              {pwdErr && <p className="field-hint field-hint--error">{pwdErr}</p>}
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', padding: '.75rem', marginTop: '.5rem' }}
              disabled={loading}
            >
              {loading
                ? <><span className="spinner-sm" style={{ marginInlineEnd: '.5rem' }} />{tr.signingIn}</>
                : tr.signIn}
            </button>
          </form>

          <p style={{ textAlign: 'center', marginTop: '1.25rem', color: 'var(--muted)', fontSize: '.875rem' }}>
            {tr.noAccount}{' '}
            <Link to="/register" style={{ fontWeight: 600, color: 'var(--accent2)' }}>{tr.signUpFree}</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

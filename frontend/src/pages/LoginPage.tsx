import { useState, FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { authApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';

export default function LoginPage() {
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);
  const { login }   = useAuth();
  const navigate    = useNavigate();
  const { lang, isRtl } = useLang();
  const tr          = useT(lang);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault(); setError(''); setLoading(true);
    try {
      const data = await authApi.login({ email, password });
      login(data); navigate('/chat');
    } catch (err) {
      setError(axios.isAxiosError(err)
        ? (err.response?.data?.message ?? `Error ${err.response?.status}`)
        : tr.errGeneral);
    } finally { setLoading(false); }
  };

  return (
    <div className="page-center" dir={isRtl ? 'rtl' : 'ltr'}>
      {/* Decorative bg */}
      <div style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none',
        background: 'radial-gradient(ellipse at 20% 60%, rgba(34,197,94,.08) 0%, transparent 60%), radial-gradient(ellipse at 80% 30%, rgba(22,163,74,.06) 0%, transparent 50%)' }} />

      <div style={{ position: 'relative', zIndex: 1, width: '100%', maxWidth: 420,
        animation: 'fadeUp .4s ease both' }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '.6rem',
            fontWeight: 800, fontSize: '1.4rem', letterSpacing: '-.02em' }}>
            <div className="logo-icon" style={{ width: 40, height: 40, fontSize: '1.1rem' }}>✦</div>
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

          {error && <div className="alert alert-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="field">
              <label className="label">{tr.email}</label>
              <input className="input" type="email" placeholder={tr.emailPlaceholder}
                value={email} onChange={e => setEmail(e.target.value)} required />
            </div>
            <div className="field">
              <label className="label">{tr.password}</label>
              <input className="input" type="password" placeholder={tr.passwordPlaceholder}
                value={password} onChange={e => setPassword(e.target.value)} required />
            </div>
            <button className="btn btn-primary" style={{ width: '100%', padding: '.75rem', marginTop: '.5rem' }}
              disabled={loading}>
              {loading ? <><span className="spinner-sm" style={{ marginInlineEnd: '.5rem' }} />{tr.signingIn}</> : tr.signIn}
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

import { useState, FormEvent } from 'react';
import axios from 'axios';
import { authApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export default function LoginModal({ isOpen, onClose }: Props) {
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);
  const { login }   = useAuth();
  const { lang, isRtl } = useLang();
  const tr          = useT(lang);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault(); setError(''); setLoading(true);
    try {
      const data = await authApi.login({ email, password });
      login(data);
      onClose();
    } catch (err) {
      setError(axios.isAxiosError(err)
        ? (err.response?.data?.message ?? `Error ${err.response?.status}`)
        : tr.errGeneral);
    } finally { setLoading(false); }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="card" style={{ padding: '2rem', width: '90%', maxWidth: 420 }} onClick={e => e.stopPropagation()}>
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
          <button className="link-button" onClick={() => {
            onClose();
            // open register modal via custom event
            window.dispatchEvent(new CustomEvent('open-register')); 
          }} style={{ fontWeight: 600, color: 'var(--accent2)' }}>{tr.signUpFree}</button>
        </p>
      </div>
    </div>
  );
}

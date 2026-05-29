import { useState, FormEvent } from 'react';
import { authApi, apiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faXmark, faWandMagicSparkles } from '@fortawesome/free-solid-svg-icons';
import { validateEmail } from '../utils/validation';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export default function LoginModal({ isOpen, onClose }: Props) {
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched]   = useState({ email: false, password: false });
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);
  const { login }       = useAuth();
  const { lang, isRtl } = useLang();
  const tr              = useT(lang);
  const ar              = lang === 'ar';

  const clearServerError = () => { if (error) setError(''); };

  const emailErr  = touched.email    ? validateEmail(email, ar) : '';
  const pwdErr    = touched.password && !password.trim()
    ? (ar ? 'كلمة المرور مطلوبة.' : 'Password is required.')
    : '';

  const canSubmit = !emailErr && !pwdErr && email.trim() !== '' && password !== '';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched({ email: true, password: true });
    const eErr = validateEmail(email, ar);
    if (eErr || !password) { return; }
    setLoading(true);
    try {
      const data = await authApi.login({ email, password });
      login(data);
      onClose();
    } catch (err) {
      setError(apiError(err, lang));
    } finally { setLoading(false); }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="auth-modal" dir={isRtl ? 'rtl' : 'ltr'} onClick={e => e.stopPropagation()}>

        <button className="auth-modal-close" onClick={onClose} aria-label="Close">
          <FontAwesomeIcon icon={faXmark} />
        </button>

        <div className="auth-modal-brand">
          <div className="auth-modal-brand-icon"><FontAwesomeIcon icon={faWandMagicSparkles} /></div>
          QuizAI
        </div>

        <h2 className="auth-modal-title">{tr.welcomeBack}</h2>
        <p className="auth-modal-sub">{tr.signInSub}</p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} noValidate>
          {/* Email */}
          <div className="field">
            <label className="label">{tr.email}</label>
            <input
              className={`input${emailErr ? ' input--error' : email && !emailErr ? ' input--success' : ''}`}
              type="email"
              placeholder={tr.emailPlaceholder}
              value={email}
              onChange={e => { setEmail(e.target.value); clearServerError(); }}
              onBlur={() => setTouched(t => ({ ...t, email: true }))}
              autoFocus
            />
            {emailErr && <p className="field-hint field-hint--error">{emailErr}</p>}
          </div>

          {/* Password */}
          <div className="field">
            <label className="label">{tr.password}</label>
            <input
              className={`input${pwdErr ? ' input--error' : ''}`}
              type="password"
              placeholder={tr.passwordPlaceholder}
              value={password}
              onChange={e => { setPassword(e.target.value); clearServerError(); }}
              onBlur={() => setTouched(t => ({ ...t, password: true }))}
            />
            {pwdErr && <p className="field-hint field-hint--error">{pwdErr}</p>}
          </div>

          <button
            className="btn btn-primary"
            style={{ width: '100%', padding: '.78rem', marginTop: '.25rem', fontSize: '.9rem', borderRadius: 12 }}
            disabled={loading || !canSubmit}
          >
            {loading
              ? <><span className="spinner-sm" style={{ marginInlineEnd: '.5rem' }} />{tr.signingIn}</>
              : tr.signIn}
          </button>
        </form>

        <div className="auth-modal-divider">or</div>

        <p className="auth-modal-footer">
          {tr.noAccount}{' '}
          <button
            className="link-button"
            style={{ fontWeight: 700, color: 'var(--accent2)' }}
            onClick={() => { onClose(); window.dispatchEvent(new CustomEvent('open-register')); }}
          >
            {tr.signUpFree}
          </button>
        </p>
      </div>
    </div>
  );
}

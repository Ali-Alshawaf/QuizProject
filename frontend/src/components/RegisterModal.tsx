import { useState, FormEvent } from 'react';
import { authApi, apiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useLang } from '../context/LangContext';
import { useT } from '../i18n/translations';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faXmark, faWandMagicSparkles } from '@fortawesome/free-solid-svg-icons';
import {
  validateEmail, validateNewPassword,
  passwordStrength, STRENGTH_META,
} from '../utils/validation';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export default function RegisterModal({ isOpen, onClose }: Props) {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail]             = useState('');
  const [password, setPassword]       = useState('');
  const [touched, setTouched]         = useState({ name: false, email: false, password: false });
  const [error, setError]             = useState('');
  const [loading, setLoading]         = useState(false);
  const { login }       = useAuth();
  const { lang, isRtl } = useLang();
  const tr              = useT(lang);
  const ar              = lang === 'ar';

  const nameErr  = touched.name     && !displayName.trim()
    ? (ar ? 'الاسم مطلوب.' : 'Name is required.') : '';
  const emailErr = touched.email    ? validateEmail(email, ar) : '';
  const pwdErr   = touched.password ? validateNewPassword(password, ar) : '';

  const strength     = passwordStrength(password);
  const strengthMeta = STRENGTH_META[strength];

  const canSubmit = displayName.trim() !== ''
    && !validateEmail(email, ar)
    && !validateNewPassword(password, ar);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched({ name: true, email: true, password: true });
    if (!canSubmit) return;
    setError(''); setLoading(true);
    try {
      const data = await authApi.register({ email, password, displayName });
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

        <h2 className="auth-modal-title">{tr.createAccount}</h2>
        <p className="auth-modal-sub">{tr.signUpSub}</p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} noValidate>
          {/* Name */}
          <div className="field">
            <label className="label">{tr.displayName}</label>
            <input
              className={`input${nameErr ? ' input--error' : displayName.trim() ? ' input--success' : ''}`}
              type="text"
              placeholder={tr.namePlaceholder}
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              onBlur={() => setTouched(t => ({ ...t, name: true }))}
              autoFocus
            />
            {nameErr && <p className="field-hint field-hint--error">{nameErr}</p>}
          </div>

          {/* Email */}
          <div className="field">
            <label className="label">{tr.email}</label>
            <input
              className={`input${emailErr ? ' input--error' : email && !validateEmail(email, ar) ? ' input--success' : ''}`}
              type="email"
              placeholder={tr.emailPlaceholder}
              value={email}
              onChange={e => setEmail(e.target.value)}
              onBlur={() => setTouched(t => ({ ...t, email: true }))}
            />
            {emailErr && <p className="field-hint field-hint--error">{emailErr}</p>}
          </div>

          {/* Password */}
          <div className="field">
            <label className="label">{tr.password}</label>
            <input
              className={`input${pwdErr ? ' input--error' : password && !validateNewPassword(password, ar) ? ' input--success' : ''}`}
              type="password"
              placeholder={tr.passwordPlaceholder}
              value={password}
              onChange={e => setPassword(e.target.value)}
              onBlur={() => setTouched(t => ({ ...t, password: true }))}
            />
            {/* Strength bar — show whenever user has typed something */}
            {password && (
              <>
                <div className="pwd-strength-track">
                  <div
                    className="pwd-strength-fill"
                    style={{ width: `${strengthMeta.pct}%`, background: strengthMeta.color }}
                  />
                </div>
                <p className="pwd-strength-label" style={{ color: strengthMeta.color }}>
                  {ar ? strengthMeta.labelAr : strengthMeta.label}
                </p>
              </>
            )}
            {pwdErr && <p className="field-hint field-hint--error">{pwdErr}</p>}
            {!pwdErr && !password && (
              <p className="field-hint field-hint--muted">{tr.passwordStrengthHint}</p>
            )}
          </div>

          <button
            className="btn btn-primary"
            style={{ width: '100%', padding: '.78rem', marginTop: '.25rem', fontSize: '.9rem', borderRadius: 12 }}
            disabled={loading || !canSubmit}
          >
            {loading
              ? <><span className="spinner-sm" style={{ marginInlineEnd: '.5rem' }} />{tr.creating}</>
              : tr.signup}
          </button>
        </form>

        <div className="auth-modal-divider">or</div>

        <p className="auth-modal-footer">
          {tr.haveAccount}{' '}
          <button
            className="link-button"
            style={{ fontWeight: 700, color: 'var(--accent2)' }}
            onClick={() => { onClose(); window.dispatchEvent(new CustomEvent('open-login')); }}
          >
            {tr.signIn}
          </button>
        </p>
      </div>
    </div>
  );
}

import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth, TravelPersona, ThemePreference, personaToTravelMode } from '../contexts/AuthContext';
import { extractApiErrorMessage } from '../config/api';
import { BrandLogo } from '../components/BrandLogo';
import {
  LogIn,
  UserPlus,
  User,
  Users,
  Bike,
  Compass,
  ShieldCheck,
  Navigation,
  Wallet,
  CheckCircle2,
  Sun,
  Moon,
  Monitor,
  Eye,
  EyeOff,
  AlertCircle,
  KeyRound,
  X,
  ArrowRight,
  Radio,
} from 'lucide-react';

const REMEMBERED_EMAIL_KEY = 'packleader_remembered_email';

const TRAVEL_PERSONAS: {
  id: TravelPersona;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  accent: string;
  perks: string[];
}[] = [
  {
    id: 'solo',
    title: 'Solo Traveler',
    subtitle: 'Independent explorer & automated safety check-ins',
    icon: <User size={19} />,
    accent: '#3D83B9',
    perks: ['Check-in timer', 'Offline corridors', 'SmartPath routing'],
  },
  {
    id: 'friends_family',
    title: 'Friends / Family',
    subtitle: 'Comfort halts, shared itinerary & cost splitter',
    icon: <Users size={19} />,
    accent: '#25C47A',
    perks: ['Meal & rest halts', 'Shared checklist', 'Expense split'],
  },
  {
    id: 'group',
    title: 'Group / Convoy',
    subtitle: 'Captain, Sweeper & real-time expedition radar',
    icon: <Bike size={19} />,
    accent: '#FF8A00',
    perks: ['Live member pins', '1-Tap convoy alerts', 'SOS beacon'],
  },
];

function GoogleIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12S6.8 21.5 12 21.5c6.9 0 9.1-4.8 9.1-7.3 0-.5-.1-.9-.1-1.3H12z"
      />
      <path
        fill="#34A853"
        d="M3.6 7.3l3.2 2.3C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 8.1 2.5 4.8 4.7 3.6 7.3z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.5c2.5 0 4.7-.8 6.3-2.3l-2.9-2.4c-.8.6-1.9 1.1-3.4 1.1-2.5 0-4.7-1.7-5.4-4l-3.3 2.5c1.5 3 4.6 5.1 8.7 5.1z"
      />
      <path
        fill="#4285F4"
        d="M21.1 14.2c0-.5-.1-.9-.1-1.3H12v3.9h5.5c-.3 1.2-1 2.2-2.1 2.9l2.9 2.4c1.7-1.6 2.8-4 2.8-7.9z"
      />
    </svg>
  );
}

function getPasswordStrength(pw: string): { score: number; label: string; color: string } {
  if (!pw) return { score: 0, label: '', color: 'var(--border-color)' };
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { score: 1, label: 'Weak', color: '#F04444' };
  if (score === 2) return { score: 2, label: 'Fair', color: '#FF8A00' };
  if (score === 3) return { score: 3, label: 'Good', color: '#3D83B9' };
  return { score: 4, label: 'Strong', color: '#25C47A' };
}

export function AuthPage() {
  const {
    signIn,
    signUp,
    signInWithGoogle,
    savedAccounts,
    switchAccount,
    travelPersona,
    setTravelPersona,
    themePreference,
    setThemePreference,
  } = useAuth();
  const [isLogin, setIsLogin] = useState(true);

  const remembered = localStorage.getItem(REMEMBERED_EMAIL_KEY) || '';
  const [email, setEmail] = useState(remembered);
  const [rememberMe, setRememberMe] = useState(Boolean(remembered));
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [suggestCreateAccount, setSuggestCreateAccount] = useState(false);
  const [suggestSignIn, setSuggestSignIn] = useState(false);
  const [oauthNotice, setOauthNotice] = useState('');

  // Forgot password modal state
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSubmitted, setResetSubmitted] = useState(false);

  const strength = useMemo(() => getPasswordStrength(password), [password]);
  const passwordsMismatch = !isLogin && confirmPassword.length > 0 && password !== confirmPassword;

  const handleSelectPersona = (persona: TravelPersona) => {
    setTravelPersona(persona);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuggestCreateAccount(false);
    setSuggestSignIn(false);
    setOauthNotice('');

    const trimmedEmail = email.trim();
    const trimmedName = name.trim();

    if (!isLogin && password !== confirmPassword) {
      setError('Passwords do not match. Please double-check both fields.');
      return;
    }

    setLoading(true);
    try {
      if (isLogin) {
        if (rememberMe) {
          localStorage.setItem(REMEMBERED_EMAIL_KEY, trimmedEmail);
        } else {
          localStorage.removeItem(REMEMBERED_EMAIL_KEY);
        }
        await signIn({ email: trimmedEmail, password });
      } else {
        localStorage.setItem(REMEMBERED_EMAIL_KEY, trimmedEmail);
        await signUp({
          email: trimmedEmail,
          password,
          name: trimmedName,
          preferredTravelMode: personaToTravelMode(travelPersona),
        });
      }
    } catch (err: any) {
      const status = err?.response?.status;
      const msg = extractApiErrorMessage(err, 'Authentication failed. Check your credentials or backend connection.');
      setError(msg);
      if (isLogin && status === 401) {
        setSuggestCreateAccount(true);
      } else if (!isLogin && status === 409) {
        setSuggestSignIn(true);
      }
    } finally {
      setLoading(false);
    }
  };

  const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  const googleBtnRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!googleClientId) return;

    const initGoogle = () => {
      const g = (window as any).google;
      if (!g?.accounts?.id || !googleBtnRef.current) return;
      g.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (response: { credential?: string }) => {
          if (!response?.credential) return;
          setError('');
          setLoading(true);
          try {
            await signInWithGoogle(response.credential);
          } catch (err: any) {
            setError(extractApiErrorMessage(err, 'Google Sign-In failed.'));
          } finally {
            setLoading(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      g.accounts.id.renderButton(googleBtnRef.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'pill',
        width: 360,
      });
    };

    if ((window as any).google?.accounts?.id) {
      initGoogle();
    } else {
      const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
      if (existing) {
        existing.addEventListener('load', initGoogle);
        return () => existing.removeEventListener('load', initGoogle);
      }
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = initGoogle;
      script.onerror = () => setOauthNotice('Could not reach Google Sign-In. Check your internet connection.');
      document.head.appendChild(script);
    }
  }, [googleClientId, signInWithGoogle]);

  const handleGooglePlaceholder = () => {
    setError('');
    setSuggestCreateAccount(false);
    setOauthNotice('Add VITE_GOOGLE_CLIENT_ID in web/.env and GOOGLE_CLIENT_ID in backend/.env, then restart both servers to enable live Google Sign-In.');
  };

  const handleForgotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) return;
    setResetSubmitted(true);
  };

  const activePersonaObj = TRAVEL_PERSONAS.find((p) => p.id === travelPersona) || TRAVEL_PERSONAS[2];

  const themeOptions: { id: ThemePreference; label: string; icon: React.ReactNode }[] = [
    { id: 'light', label: 'Light', icon: <Sun size={13} /> },
    { id: 'system', label: 'Auto', icon: <Monitor size={13} /> },
    { id: 'dark', label: 'Dark', icon: <Moon size={13} /> },
  ];

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--bg-main)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '72px 20px 36px',
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Ambient Gradient Blur Blobs */}
      <div
        className="pl-auth-blob"
        style={{
          width: 440,
          height: 440,
          top: -120,
          left: -100,
          background: 'radial-gradient(circle, #347D65 0%, #173D32 70%)',
        }}
      />
      <div
        className="pl-auth-blob"
        style={{
          width: 390,
          height: 390,
          bottom: -110,
          right: -90,
          background: 'radial-gradient(circle, #FF8A00 0%, #FFB054 68%)',
        }}
      />
      <div
        className="pl-auth-blob"
        style={{
          width: 300,
          height: 300,
          top: '38%',
          left: '44%',
          background: 'radial-gradient(circle, #3D83B9 0%, transparent 72%)',
        }}
      />

      {/* Top Bar: Theme Switcher (Light / Auto System / Dark) */}
      <div style={{
        position: 'absolute',
        top: 18,
        right: 20,
        zIndex: 10,
        display: 'flex',
        alignItems: 'center',
        gap: 3,
        padding: 3,
        borderRadius: 999,
        background: 'rgba(255, 255, 255, 0.55)',
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        border: '1px solid var(--border-color)',
      }}>
        {themeOptions.map((opt) => {
          const active = themePreference === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setThemePreference(opt.id)}
              title={`Theme: ${opt.label}${opt.id === 'system' ? ' (matches device)' : ''}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '5px 10px',
                borderRadius: 999,
                border: 'none',
                background: active ? 'var(--primary)' : 'transparent',
                color: active ? '#FFFFFF' : 'var(--text-primary)',
                fontSize: 11.5,
                fontWeight: active ? 700 : 500,
                cursor: 'pointer',
                transition: 'all 0.16s ease',
              }}
            >
              {opt.icon}
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Split Container */}
      <div style={{
        width: '100%',
        maxWidth: 1140,
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))',
        gap: 38,
        alignItems: 'center',
        zIndex: 2,
      }}>
        {/* Left: Brand Identity & Travel Mode Selector */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <div style={{ marginBottom: 22 }}>
            <BrandLogo variant="full" size={48} subtitle="Plan. Navigate. Travel Together." />
          </div>

          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 12px',
            borderRadius: 999,
            fontSize: 11.5,
            fontWeight: 700,
            color: 'var(--primary)',
            background: 'var(--orange-tint)',
            border: '1px solid var(--orange-border)',
            marginBottom: 14,
          }}>
            <Compass size={13} />
            <span>Hybrid Trip Planner &amp; Live Group Radar</span>
          </div>

          <h1 style={{
            fontSize: 34,
            fontWeight: 800,
            color: 'var(--text-primary)',
            lineHeight: 1.18,
            marginBottom: 12,
          }}>
            One command center for every journey.
          </h1>

          <p style={{ fontSize: 14.5, color: 'var(--text-secondary)', marginBottom: 22, maxWidth: 495, lineHeight: 1.6 }}>
            Plan smart routes, track your crew in real time, stay protected with SOS &amp; check-in timers, and split expenses seamlessly.
          </p>

          {/* Travel Mode Selector Cards */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
            {TRAVEL_PERSONAS.map((mode) => {
              const selected = travelPersona === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => handleSelectPersona(mode.id)}
                  className="pl-glass-subtle"
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    fontFamily: 'inherit',
                    cursor: 'pointer',
                    padding: '13px 16px',
                    borderWidth: 1.5,
                    borderColor: selected ? mode.accent : 'var(--border-color)',
                    boxShadow: selected ? `0 8px 24px ${mode.accent}22` : undefined,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{
                        width: 40,
                        height: 40,
                        borderRadius: 11,
                        background: `${mode.accent}1f`,
                        color: mode.accent,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}>
                        {mode.icon}
                      </div>
                      <div>
                        <div style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-primary)' }}>{mode.title}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{mode.subtitle}</div>
                      </div>
                    </div>
                    {selected && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700, color: mode.accent, flexShrink: 0 }}>
                        <CheckCircle2 size={15} /> Active
                      </span>
                    )}
                  </div>

                  {selected && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border-color)' }}>
                      {mode.perks.map((perk) => (
                        <span
                          key={perk}
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            color: mode.accent,
                            background: `${mode.accent}16`,
                            padding: '3px 9px',
                            borderRadius: 999,
                          }}
                        >
                          {perk}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Quick-Action Capability Chips */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="pl-quick-chip"><Navigation size={13} color="#FF8A00" /> SmartPath Routes</span>
            <span className="pl-quick-chip"><Radio size={13} color="#3D83B9" /> Live Group Radar</span>
            <span className="pl-quick-chip"><Compass size={13} color="#347D65" /> Offline Bike Maps</span>
            <span className="pl-quick-chip"><ShieldCheck size={13} color="#25C47A" /> SOS &amp; Check-in</span>
            <span className="pl-quick-chip"><Wallet size={13} color="#FF9D24" /> Expense Split</span>
          </div>
        </motion.div>

        {/* Right: Frosted Glass Login / Register Card */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.06 }}
          className="pl-glass-card"
          style={{ padding: 28 }}
        >
          {/* Selected Mode Pill */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            borderRadius: 11,
            padding: '9px 13px',
            marginBottom: 16,
          }}>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500 }}>Configured Workspace</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: activePersonaObj.accent }}>
              {activePersonaObj.icon}
              <span>{activePersonaObj.title}</span>
            </span>
          </div>

          {/* Auth Tabs */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            background: 'var(--bg-main)',
            borderRadius: 11,
            padding: 4,
            marginBottom: 18,
            border: '1px solid var(--border-color)',
          }}>
            <button
              type="button"
              onClick={() => { setIsLogin(true); setError(''); setSuggestCreateAccount(false); setOauthNotice(''); }}
              style={{
                padding: '9px 0',
                borderRadius: 8,
                border: 'none',
                background: isLogin ? 'var(--bg-card)' : 'transparent',
                boxShadow: isLogin ? 'var(--shadow-sm)' : 'none',
                color: isLogin ? 'var(--primary)' : 'var(--text-secondary)',
                fontWeight: 700,
                fontSize: 13,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                transition: 'all 0.16s ease',
              }}
            >
              <LogIn size={15} /> Sign In
            </button>
            <button
              type="button"
              onClick={() => { setIsLogin(false); setError(''); setSuggestCreateAccount(false); setOauthNotice(''); }}
              style={{
                padding: '9px 0',
                borderRadius: 8,
                border: 'none',
                background: !isLogin ? 'var(--bg-card)' : 'transparent',
                boxShadow: !isLogin ? 'var(--shadow-sm)' : 'none',
                color: !isLogin ? 'var(--primary)' : 'var(--text-secondary)',
                fontWeight: 700,
                fontSize: 13,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                transition: 'all 0.16s ease',
              }}
            >
              <UserPlus size={15} /> Create Account
            </button>
          </div>

          {/* Saved Accounts Quick Switch (shows when adding another account) */}
          {savedAccounts.length > 0 && (
            <div style={{ marginBottom: 14, paddingBottom: 12, borderBottom: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.07em', marginBottom: 7 }}>
                CONTINUE WITH SAVED ACCOUNT
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {savedAccounts.map((acc) => (
                  <button
                    key={acc.user.id}
                    type="button"
                    onClick={() => switchAccount(acc.user.id)}
                    className="pl-glass-subtle"
                    style={{
                      width: '100%',
                      padding: '8px 11px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <span style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {acc.user.name}
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {acc.user.email}
                      </div>
                    </span>
                    <ArrowRight size={13} color="var(--primary)" style={{ flexShrink: 0 }} />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Continue with Google (Official GIS button when configured, clean fallback otherwise) */}
          {googleClientId ? (
            <div ref={googleBtnRef} style={{ width: '100%', display: 'flex', justifyContent: 'center', minHeight: 42 }} />
          ) : (
            <button
              type="button"
              onClick={handleGooglePlaceholder}
              className="btn btn-secondary"
              style={{
                width: '100%',
                padding: '10px 14px',
                fontSize: 13,
                fontWeight: 600,
                justifyContent: 'center',
                gap: 9,
                borderRadius: 10,
              }}
            >
              <GoogleIcon />
              <span>Continue with Google</span>
            </button>
          )}

          <AnimatePresence>
            {oauthNotice && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                style={{
                  marginTop: 10,
                  padding: '9px 12px',
                  borderRadius: 9,
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                  background: 'var(--nav-blue-tint)',
                  border: '1px solid var(--border-color)',
                }}
              >
                {oauthNotice}
              </motion.div>
            )}
          </AnimatePresence>

          <div className="pl-divider-text">or with email</div>

          {/* Error Banner */}
          <AnimatePresence>
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                style={{
                  background: 'var(--danger-tint)',
                  border: '1px solid rgba(240, 68, 68, 0.4)',
                  color: 'var(--danger)',
                  fontWeight: 600,
                  padding: '10px 13px',
                  borderRadius: 9,
                  fontSize: 12.5,
                  marginBottom: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <AlertCircle size={15} style={{ flexShrink: 0 }} />
                  <span>{error}</span>
                </div>
                {suggestCreateAccount && (
                  <button
                    type="button"
                    onClick={() => { setIsLogin(false); setError(''); setSuggestCreateAccount(false); }}
                    style={{
                      alignSelf: 'flex-start',
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      color: 'var(--primary)',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    New here? Create an account with this email <ArrowRight size={13} />
                  </button>
                )}
                {suggestSignIn && (
                  <button
                    type="button"
                    onClick={() => { setIsLogin(true); setError(''); setSuggestSignIn(false); }}
                    style={{
                      alignSelf: 'flex-start',
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      color: 'var(--primary)',
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    Already registered? Sign In with this email <ArrowRight size={13} />
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
            {!isLogin && (
              <div>
                <label htmlFor="auth-name" style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 5 }}>
                  Full Name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  autoComplete="name"
                  className="input"
                  placeholder="e.g. Sudip Saha"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 5 }}>
                Email Address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                className="input"
                placeholder="you@packleader.app"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                <label htmlFor="auth-password" style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Password
                </label>
                {isLogin && (
                  <button
                    type="button"
                    onClick={() => { setResetEmail(email); setResetSubmitted(false); setShowForgotModal(true); }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      fontSize: 11.5,
                      fontWeight: 600,
                      color: 'var(--primary)',
                      cursor: 'pointer',
                    }}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div style={{ position: 'relative' }}>
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  className="input"
                  style={{ paddingRight: 42 }}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    padding: 4,
                  }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              {/* Password Strength Meter (Signup) */}
              {!isLogin && password.length > 0 && (
                <div style={{ marginTop: 7 }}>
                  <div style={{ display: 'flex', gap: 4, height: 4, marginBottom: 4 }}>
                    {[1, 2, 3, 4].map((level) => (
                      <div
                        key={level}
                        style={{
                          flex: 1,
                          borderRadius: 99,
                          background: level <= strength.score ? strength.color : 'var(--border-color)',
                          transition: 'background 0.2s ease',
                        }}
                      />
                    ))}
                  </div>
                  <div style={{ fontSize: 11, color: strength.color, fontWeight: 600 }}>
                    Strength: {strength.label}
                  </div>
                </div>
              )}
            </div>

            {!isLogin && (
              <div>
                <label htmlFor="auth-confirm-password" style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 5 }}>
                  Confirm Password
                </label>
                <input
                  id="auth-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  className="input"
                  style={{
                    borderColor: passwordsMismatch ? 'var(--danger)' : undefined,
                  }}
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
                {passwordsMismatch && (
                  <div style={{ fontSize: 11, color: 'var(--danger)', marginTop: 4, fontWeight: 600 }}>
                    Passwords do not match
                  </div>
                )}
              </div>
            )}

            {isLogin && (
              <label style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 12.5,
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                userSelect: 'none',
              }}>
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  style={{ accentColor: 'var(--primary)', width: 15, height: 15 }}
                />
                <span>Remember my email on this device</span>
              </label>
            )}

            {!isLogin && (
              <p style={{ fontSize: 11.5, color: 'var(--text-muted)', textAlign: 'center', marginTop: 2 }}>
                Choose travel mode, vehicle &amp; emergency contacts per trip after signing in.
              </p>
            )}

            <button
              type="submit"
              disabled={loading || passwordsMismatch}
              className="btn btn-primary"
              style={{ width: '100%', padding: '12px', marginTop: 4, fontSize: 14, borderRadius: 11 }}
            >
              {loading
                ? 'Authenticating...'
                : isLogin
                  ? `Enter ${activePersonaObj.title} Dashboard`
                  : 'Create Account & Start Planning'}
            </button>
          </form>
        </motion.div>
      </div>

      {/* Forgot Password Modal */}
      <AnimatePresence>
        {showForgotModal && (
          <div className="modal-overlay" onClick={() => setShowForgotModal(false)}>
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="pl-glass-card"
              style={{ width: '100%', maxWidth: 420, padding: 24, position: 'relative' }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                aria-label="Close reset dialog"
                style={{
                  position: 'absolute',
                  top: 14,
                  right: 14,
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  padding: 4,
                }}
              >
                <X size={18} />
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <div style={{
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  background: 'var(--orange-tint)',
                  color: 'var(--primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <KeyRound size={18} />
                </div>
                <h2 style={{ fontSize: 18, fontWeight: 800 }}>Reset Password</h2>
              </div>

              {resetSubmitted ? (
                <div>
                  <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.55, marginBottom: 16 }}>
                    Password reset email flow is queued for <strong style={{ color: 'var(--text-primary)' }}>{resetEmail}</strong>. Once email SMTP / OAuth is connected, a reset link will be sent automatically.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ width: '100%' }}
                    onClick={() => setShowForgotModal(false)}
                  >
                    Back to Sign In
                  </button>
                </div>
              ) : (
                <form onSubmit={handleForgotSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    Enter your registered email address to request a password reset link.
                  </p>
                  <input
                    type="email"
                    required
                    className="input"
                    placeholder="you@packleader.app"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                    <button type="button" className="btn btn-secondary" onClick={() => setShowForgotModal(false)}>
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary">
                      Send Reset Link
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

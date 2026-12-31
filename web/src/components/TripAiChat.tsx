import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  X,
  Send,
  Copy,
  Check,
  ArrowRight,
  Compass,
  Loader2,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Trash2,
  MessageSquare,
  Navigation,
  Wallet,
  ShieldAlert,
  LayoutDashboard,
} from 'lucide-react';
import { apiClient, extractApiErrorMessage } from '../config/api';
import { useAuth } from '../contexts/AuthContext';
import { NavTab } from './Navbar';

export interface AiDestinationSuggestion {
  name: string;
  state: string;
  tagline: string;
  estimatedDays: string;
  estimatedBudgetInr: number;
  climateTip: string;
  caption: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  suggestions?: AiDestinationSuggestion[];
}

interface ChatThread {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
}

interface TripAiChatProps {
  onNavigate?: (tab: NavTab) => void;
  onPlanDestination: (destinationName: string, stateName: string) => void;
}

const MOODS = ['Adventure', 'Relaxing', 'Scenic', 'Spiritual', 'Road Trip'];
const SEASONS = ['Winter', 'Summer', 'Monsoon', 'Spring'];
const DAYS_OPTIONS = ['2-3', '4-6', '7+'];

const QUICK_PROMPTS = [
  { label: 'Mountain escape in winter', mood: 'Adventure', season: 'Winter', days: '4-6', text: 'Plan a scenic mountain escape in winter for 4-6 days with captions.' },
  { label: 'Relaxed coastal getaway', mood: 'Relaxing', season: 'Winter', days: '2-3', text: 'Suggest a relaxing coastal getaway with chill sunsets and travel captions.' },
  { label: 'Spiritual weekend under ₹8k', mood: 'Spiritual', season: 'Spring', days: '2-3', text: 'Best peaceful spiritual weekend destination in India under ₹8,000.' },
  { label: 'Epic 7-day bike road trip', mood: 'Road Trip', season: 'Summer', days: '7+', text: 'Suggest an epic 7+ day motorcycle road trip in India with climate tips.' },
];

function createEmptyThread(): ChatThread {
  return {
    id: `thread-${Date.now()}`,
    title: 'New trip chat',
    updatedAt: new Date().toISOString(),
    messages: [],
  };
}

function loadThreads(storageKey: string): ChatThread[] {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function TripAiChat({ onNavigate, onPlanDestination }: TripAiChatProps) {
  const { user, travelPersona } = useAuth();
  const storageKey = `packleader_ai_history_${user?.id || 'guest'}`;

  const [viewMode, setViewMode] = useState<'closed' | 'mini' | 'fullscreen'>('closed');
  const [threads, setThreads] = useState<ChatThread[]>(() => loadThreads(storageKey));
  const [activeThreadId, setActiveThreadId] = useState<string>(() => {
    const initial = loadThreads(storageKey);
    return initial[0]?.id || '';
  });

  const [mood, setMood] = useState('Scenic');
  const [season, setSeason] = useState('Winter');
  const [days, setDays] = useState('4-6');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Reload chat history whenever the signed-in account changes
  useEffect(() => {
    const loaded = loadThreads(storageKey);
    setThreads(loaded);
    setActiveThreadId(loaded[0]?.id || '');
  }, [storageKey]);

  const persistThreads = (next: ChatThread[]) => {
    setThreads(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next.slice(0, 25)));
    } catch {
      // ignore quota
    }
  };

  const activeThread = threads.find((t) => t.id === activeThreadId) || null;
  const messages = activeThread?.messages || [];

  const handleNewChat = () => {
    const fresh = createEmptyThread();
    persistThreads([fresh, ...threads]);
    setActiveThreadId(fresh.id);
    setInput('');
  };

  const handleDeleteThread = (threadId: string) => {
    const next = threads.filter((t) => t.id !== threadId);
    persistThreads(next);
    if (activeThreadId === threadId) {
      setActiveThreadId(next[0]?.id || '');
    }
  };

  const handleCopyCaption = (id: string, caption: string) => {
    navigator.clipboard.writeText(caption).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const handleJumpPage = (tab: NavTab) => {
    onNavigate?.(tab);
    if (viewMode === 'fullscreen') {
      setViewMode('mini');
    }
  };

  const sendPrompt = async (
    textOverride?: string,
    moodOverride?: string,
    seasonOverride?: string,
    daysOverride?: string
  ) => {
    if (loading) return;
    const chosenMood = moodOverride || mood;
    const chosenSeason = seasonOverride || season;
    const chosenDays = daysOverride || days;
    const userText =
      (textOverride !== undefined ? textOverride : input).trim() ||
      `Suggest a ${chosenMood.toLowerCase()} trip for ${chosenDays} days in ${chosenSeason.toLowerCase()}.`;

    if (moodOverride) setMood(moodOverride);
    if (seasonOverride) setSeason(seasonOverride);
    if (daysOverride) setDays(daysOverride);

    let currentId = activeThreadId;
    let workingThreads = [...threads];

    if (!currentId || !workingThreads.some((t) => t.id === currentId)) {
      const created = createEmptyThread();
      created.title = userText.slice(0, 34) + (userText.length > 34 ? '…' : '');
      workingThreads = [created, ...workingThreads];
      currentId = created.id;
      setActiveThreadId(currentId);
    }

    const existingThread = workingThreads.find((t) => t.id === currentId);
    const excludeNames = Array.from(
      new Set(
        (existingThread?.messages || [])
          .flatMap((m) => (m.suggestions || []).map((s) => s.name))
          .filter(Boolean)
      )
    );
    const historyPayload = (existingThread?.messages || []).slice(-6).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: userText };
    workingThreads = workingThreads.map((t) =>
      t.id === currentId
        ? {
            ...t,
            title: t.messages.length === 0 ? userText.slice(0, 34) + (userText.length > 34 ? '…' : '') : t.title,
            updatedAt: new Date().toISOString(),
            messages: [...t.messages, userMsg],
          }
        : t
    );
    persistThreads(workingThreads);
    setInput('');
    setLoading(true);

    try {
      const res = await apiClient.post('/ai/suggest', {
        message: userText,
        mood: chosenMood,
        season: chosenSeason,
        days: chosenDays,
        travelMode: travelPersona,
        history: historyPayload,
        excludeNames,
      });

      const payload = res.data?.data;
      const aiMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: payload?.reply || 'Here are my top picks for your trip!',
        suggestions: Array.isArray(payload?.suggestions) ? payload.suggestions : [],
      };

      persistThreads(
        workingThreads.map((t) =>
          t.id === currentId
            ? { ...t, updatedAt: new Date().toISOString(), messages: [...t.messages, aiMsg] }
            : t
        )
      );
    } catch (err) {
      const errMsg: ChatMessage = {
        id: `e-${Date.now()}`,
        role: 'assistant',
        text: extractApiErrorMessage(err, 'Could not fetch suggestions right now. Please try again.'),
      };
      persistThreads(
        workingThreads.map((t) =>
          t.id === currentId
            ? { ...t, updatedAt: new Date().toISOString(), messages: [...t.messages, errMsg] }
            : t
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const isFullscreen = viewMode === 'fullscreen';

  return (
    <>
      {/* Floating Launch / Restore Pill */}
      {viewMode === 'closed' && (
        <button
          type="button"
          onClick={() => setViewMode('mini')}
          aria-label="Open Destina AI"
          style={{
            position: 'fixed',
            right: 22,
            bottom: 22,
            zIndex: 950,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '12px 18px',
            borderRadius: 999,
            border: '1px solid rgba(255,255,255,0.28)',
            background: 'linear-gradient(135deg, #173D32 0%, #347D65 55%, #3D83B9 100%)',
            color: '#FFFFFF',
            fontWeight: 700,
            fontSize: 13.5,
            cursor: 'pointer',
            boxShadow: '0 14px 36px rgba(23, 61, 50, 0.38)',
          }}
        >
          <Sparkles size={16} />
          <span>Ask Destina</span>
        </button>
      )}

      {/* Main Gemini-Style Window (Mini or Fullscreen) */}
      <AnimatePresence>
        {viewMode !== 'closed' && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            className="pl-glass-card"
            style={
              isFullscreen
                ? {
                    position: 'fixed',
                    inset: 14,
                    zIndex: 1150,
                    display: 'flex',
                    flexDirection: 'row',
                    overflow: 'hidden',
                    borderRadius: 24,
                    background: 'var(--bg-card)',
                    boxShadow: '0 32px 90px rgba(0, 0, 0, 0.45)',
                  }
                : {
                    position: 'fixed',
                    right: 20,
                    bottom: 20,
                    width: 'min(425px, calc(100vw - 26px))',
                    height: 'min(610px, calc(100vh - 90px))',
                    zIndex: 1100,
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                    borderRadius: 22,
                  }
            }
          >
            {/* Fullscreen Left Sidebar: Chat History + Quick Page Nav */}
            {isFullscreen && (
              <aside
                style={{
                  width: 264,
                  flexShrink: 0,
                  background: 'var(--bg-secondary)',
                  borderRight: '1px solid var(--border-color)',
                  display: 'flex',
                  flexDirection: 'column',
                  padding: '14px 12px',
                  gap: 12,
                }}
                className="pl-hide-mobile"
              >
                <button
                  type="button"
                  onClick={handleNewChat}
                  className="btn btn-primary"
                  style={{ width: '100%', borderRadius: 999, padding: '10px 14px', fontSize: 13 }}
                >
                  <Plus size={15} /> New Chat
                </button>

                {/* Saved Account Chat History */}
                <div style={{ flex: 1, overflowY: 'auto' }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.07em', padding: '4px 6px 8px' }}>
                    RECENT CHATS ({threads.length})
                  </div>
                  {threads.length === 0 ? (
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: '4px 8px' }}>
                      Your saved conversations will appear here.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      {threads.map((t) => {
                        const isActive = t.id === activeThreadId;
                        return (
                          <div
                            key={t.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 4,
                              padding: '7px 9px',
                              borderRadius: 10,
                              cursor: 'pointer',
                              background: isActive ? 'var(--orange-tint)' : 'transparent',
                            }}
                            onClick={() => setActiveThreadId(t.id)}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, flex: 1 }}>
                              <MessageSquare size={13} color={isActive ? 'var(--primary)' : 'var(--text-muted)'} style={{ flexShrink: 0 }} />
                              <span style={{ fontSize: 12.5, fontWeight: isActive ? 700 : 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: isActive ? 'var(--primary)' : 'var(--text-primary)' }}>
                                {t.title}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); handleDeleteThread(t.id); }}
                              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 2, display: 'flex' }}
                              title="Delete chat"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Quick Jump to Website Pages */}
                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.07em', padding: '0 6px 4px' }}>
                    JUMP TO PAGE
                  </div>
                  {[
                    { label: 'Dashboard', tab: 'dashboard' as NavTab, icon: <LayoutDashboard size={13} /> },
                    { label: 'Plan New Ride', tab: 'plan_ride' as NavTab, icon: <Compass size={13} /> },
                    { label: 'Live Map', tab: 'map' as NavTab, icon: <Navigation size={13} /> },
                    { label: 'Expenses', tab: 'expenses' as NavTab, icon: <Wallet size={13} /> },
                    { label: 'Safety & SOS', tab: 'safety' as NavTab, icon: <ShieldAlert size={13} /> },
                  ].map((nav) => (
                    <button
                      key={nav.tab}
                      type="button"
                      onClick={() => handleJumpPage(nav.tab)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '6px 8px',
                        borderRadius: 8,
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--text-secondary)',
                        fontSize: 12.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-elevated)'; e.currentTarget.style.color = 'var(--primary)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-secondary)'; }}
                    >
                      {nav.icon} {nav.label}
                    </button>
                  ))}
                </div>
              </aside>
            )}

            {/* Main Chat Column */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, height: '100%' }}>
              {/* Top Header */}
              <div
                style={{
                  padding: '12px 16px',
                  borderBottom: '1px solid var(--border-color)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: 'var(--bg-secondary)',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <div
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 9,
                      background: 'linear-gradient(135deg, #173D32, #3D83B9)',
                      color: '#FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Sparkles size={15} />
                  </div>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800 }}>Destina</div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                      Destination • Destiny • {threads.length} saved chats
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  {!isFullscreen && (
                    <button type="button" onClick={handleNewChat} title="New chat" style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: 6, borderRadius: 7 }}>
                      <Plus size={16} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setViewMode(isFullscreen ? 'mini' : 'fullscreen')}
                    title={isFullscreen ? 'Exit fullscreen' : 'Open fullscreen'}
                    style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: 6, borderRadius: 7 }}
                  >
                    {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('closed')}
                    title="Minimize"
                    style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: 6, borderRadius: 7 }}
                  >
                    <Minus size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('closed')}
                    title="Close"
                    style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: 6, borderRadius: 7 }}
                  >
                    <X size={17} />
                  </button>
                </div>
              </div>

              {/* Compact Quick-Navigate Pills in Mini Mode */}
              {!isFullscreen && onNavigate && (
                <div style={{ display: 'flex', gap: 5, padding: '7px 12px', borderBottom: '1px solid var(--border-color)', overflowX: 'auto', background: 'var(--bg-card)' }}>
                  {[
                    { label: 'Home', tab: 'dashboard' as NavTab },
                    { label: 'Plan', tab: 'plan_ride' as NavTab },
                    { label: 'Map', tab: 'map' as NavTab },
                    { label: 'Trips', tab: 'trips' as NavTab },
                    { label: 'Costs', tab: 'expenses' as NavTab },
                    { label: 'Safety', tab: 'safety' as NavTab },
                  ].map((p) => (
                    <button
                      key={p.tab}
                      type="button"
                      onClick={() => handleJumpPage(p.tab)}
                      style={{
                        padding: '3px 9px',
                        borderRadius: 999,
                        border: '1px solid var(--border-color)',
                        background: 'var(--bg-secondary)',
                        color: 'var(--text-secondary)',
                        fontSize: 10.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}

              {/* Messages Stream / Gemini Welcome Screen */}
              <div style={{ flex: 1, overflowY: 'auto', padding: isFullscreen ? '24px 28px' : '12px 14px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ width: '100%', maxWidth: isFullscreen ? 800 : '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {messages.length === 0 ? (
                    <div style={{ padding: isFullscreen ? '28px 0 10px' : '10px 0', textAlign: isFullscreen ? 'left' : 'center' }}>
                      <h2
                        style={{
                          fontSize: isFullscreen ? 34 : 22,
                          fontWeight: 800,
                          background: 'linear-gradient(90deg, #173D32, #3D83B9, #FF8A00)',
                          WebkitBackgroundClip: 'text',
                          WebkitTextFillColor: 'transparent',
                          marginBottom: 6,
                        }}
                      >
                        Hello, {user?.name?.split(' ')[0] || 'Explorer'}
                      </h2>
                      <p style={{ fontSize: isFullscreen ? 17 : 13, color: 'var(--text-secondary)', marginBottom: 18 }}>
                        Where should we travel next? Pick a quick prompt or set your mood below.
                      </p>

                      {/* Quick Prompt Suggestion Cards */}
                      <div style={{ display: 'grid', gridTemplateColumns: isFullscreen ? 'repeat(2, 1fr)' : '1fr', gap: 9 }}>
                        {QUICK_PROMPTS.map((qp) => (
                          <button
                            key={qp.label}
                            type="button"
                            onClick={() => sendPrompt(qp.text, qp.mood, qp.season, qp.days)}
                            style={{
                              padding: '11px 13px',
                              borderRadius: 13,
                              border: '1px solid var(--border-color)',
                              background: 'var(--bg-secondary)',
                              color: 'var(--text-primary)',
                              textAlign: 'left',
                              cursor: 'pointer',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 8,
                            }}
                          >
                            <div>
                              <div style={{ fontSize: 12.5, fontWeight: 700 }}>{qp.label}</div>
                              <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                                {qp.mood} • {qp.season} • {qp.days} days
                              </div>
                            </div>
                            <Sparkles size={14} color="var(--primary)" style={{ flexShrink: 0 }} />
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    messages.map((msg) => (
                      <div
                        key={msg.id}
                        style={{
                          alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                          maxWidth: msg.role === 'user' ? '78%' : '100%',
                          width: msg.suggestions?.length ? '100%' : undefined,
                        }}
                      >
                        <div
                          style={{
                            padding: '10px 14px',
                            borderRadius: msg.role === 'user' ? '18px 18px 4px 18px' : '16px',
                            fontSize: 13,
                            lineHeight: 1.5,
                            background: msg.role === 'user' ? 'var(--primary)' : 'var(--bg-secondary)',
                            color: msg.role === 'user' ? '#FFFFFF' : 'var(--text-primary)',
                            border: msg.role === 'user' ? 'none' : '1px solid var(--border-color)',
                          }}
                        >
                          {msg.text.replace(/\*\*/g, '')}
                        </div>

                        {msg.suggestions && msg.suggestions.length > 0 && (
                          <div style={{ display: 'grid', gridTemplateColumns: isFullscreen ? 'repeat(3, 1fr)' : '1fr', gap: 10, marginTop: 10 }}>
                            {msg.suggestions.map((sug, idx) => {
                              const capId = `${msg.id}-${idx}`;
                              return (
                                <div
                                  key={capId}
                                  style={{
                                    padding: '12px',
                                    borderRadius: 13,
                                    background: 'var(--bg-card)',
                                    border: '1px solid var(--border-color)',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                    gap: 7,
                                  }}
                                >
                                  <div>
                                    <div style={{ fontSize: 14, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 5 }}>
                                      <Compass size={13} color="var(--primary)" /> {sug.name}
                                    </div>
                                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                                      {sug.state} • {sug.estimatedDays} • ~₹{Number(sug.estimatedBudgetInr || 0).toLocaleString('en-IN')}
                                    </div>
                                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 5 }}>{sug.tagline}</div>
                                    <div
                                      style={{
                                        marginTop: 7,
                                        padding: '6px 9px',
                                        borderRadius: 8,
                                        background: 'var(--bg-secondary)',
                                        fontSize: 11.5,
                                        fontStyle: 'italic',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        gap: 7,
                                      }}
                                    >
                                      <span>&ldquo;{sug.caption}&rdquo;</span>
                                      <button
                                        type="button"
                                        onClick={() => handleCopyCaption(capId, sug.caption)}
                                        style={{ background: 'none', border: 'none', color: 'var(--primary)', cursor: 'pointer', display: 'flex', flexShrink: 0 }}
                                        title="Copy caption"
                                      >
                                        {copiedId === capId ? <Check size={14} /> : <Copy size={14} />}
                                      </button>
                                    </div>
                                    <div style={{ fontSize: 11, color: 'var(--success)', marginTop: 6 }}>
                                      Tip: {sug.climateTip}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onPlanDestination(sug.name, sug.state);
                                      setViewMode('closed');
                                    }}
                                    className="btn btn-primary"
                                    style={{ width: '100%', padding: '7px 10px', fontSize: 12 }}
                                  >
                                    Plan This Trip <ArrowRight size={13} />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ))
                  )}

                  {loading && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      <Loader2 size={14} className="spin" /> Thinking of the best places...
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Gemini Composer + Quick Preference Selectors */}
              <div style={{ padding: '10px 14px 12px', borderTop: '1px solid var(--border-color)', background: 'var(--bg-card)' }}>
                <div style={{ maxWidth: isFullscreen ? 800 : '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {/* Quick Options */}
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                    {MOODS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMood(m)}
                        style={{
                          padding: '2px 8px',
                          borderRadius: 999,
                          fontSize: 10.5,
                          fontWeight: 600,
                          cursor: 'pointer',
                          border: `1px solid ${mood === m ? 'var(--primary)' : 'var(--border-color)'}`,
                          background: mood === m ? 'var(--orange-tint)' : 'var(--bg-secondary)',
                          color: mood === m ? 'var(--primary)' : 'var(--text-secondary)',
                        }}
                      >
                        {m}
                      </button>
                    ))}
                    <select className="input" value={season} onChange={(e) => setSeason(e.target.value)} aria-label="Season" style={{ width: 'auto', padding: '2px 7px', fontSize: 10.5, borderRadius: 999 }}>
                      {SEASONS.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <select className="input" value={days} onChange={(e) => setDays(e.target.value)} aria-label="Vacation days" style={{ width: 'auto', padding: '2px 7px', fontSize: 10.5, borderRadius: 999 }}>
                      {DAYS_OPTIONS.map((d) => <option key={d} value={d}>{d} days</option>)}
                    </select>
                  </div>

                  {/* Prompt Input */}
                  <form
                    onSubmit={(e) => { e.preventDefault(); sendPrompt(); }}
                    style={{ display: 'flex', gap: 8, alignItems: 'center' }}
                  >
                    <input
                      type="text"
                      className="input"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder="Ask Destina about your next destination..."
                      style={{ fontSize: 13, padding: '10px 15px', borderRadius: 999 }}
                    />
                    <button
                      type="submit"
                      disabled={loading}
                      className="btn btn-primary"
                      aria-label="Send prompt"
                      style={{ padding: '10px 13px', borderRadius: '50%' }}
                    >
                      <Send size={15} />
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

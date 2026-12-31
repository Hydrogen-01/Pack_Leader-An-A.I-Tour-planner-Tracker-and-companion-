import React, { useState, useRef, useEffect } from 'react';
import {
  LayoutDashboard,
  PlusCircle,
  Map as MapIcon,
  Compass,
  Wallet,
  ShieldAlert,
  User,
  GraduationCap,
  Zap,
  LogOut,
  Radio,
  Sun,
  Moon,
  Monitor,
  UserPlus,
  ChevronDown,
} from 'lucide-react';
import { useAuth, TravelPersona, ThemePreference } from '../contexts/AuthContext';
import { BrandLogo } from './BrandLogo';
import { Footer } from './Footer';

export type NavTab =
  | 'dashboard'
  | 'plan_ride'
  | 'trip_room'
  | 'trips'
  | 'map'
  | 'expenses'
  | 'safety'
  | 'profile';

interface ShellNavProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  onOpenSos: () => void;
  onOpenQuickAlert: () => void;
  onOpenGuideModal: () => void;
  socketConnected: boolean;
  children: React.ReactNode;
}

const PAGE_TITLES: Record<NavTab, { title: string; subtitle: string }> = {
  dashboard: { title: 'Command Center', subtitle: 'Overview, active expeditions & route readiness' },
  plan_ride: { title: 'SmartPath Ride Planner', subtitle: 'Build a ride room, compare routes & set halts' },
  trip_room: { title: 'Expedition Room', subtitle: 'Invite crew, launch tracking & coordinate live' },
  trips: { title: 'Trips & Ride Groups', subtitle: 'Manage planned, active & completed journeys' },
  map: { title: 'Live Map & Pack Radar', subtitle: 'Real-time participant pins & formation telemetry' },
  expenses: { title: 'Travel Finance & Cost Split', subtitle: 'Participant spending, categories & settlements' },
  safety: { title: 'Safety & Emergency Hub', subtitle: 'SOS beacon, emergency contacts & convoy alerts' },
  profile: { title: 'Profile & Settings', subtitle: 'Traveler identity, map API & diagnostics' },
};

export function AppShell({
  activeTab,
  setActiveTab,
  onOpenSos,
  onOpenQuickAlert,
  onOpenGuideModal,
  socketConnected,
  children,
}: ShellNavProps) {
  const {
    user,
    savedAccounts,
    switchAccount,
    beginAddAccount,
    logout,
    logoutAll,
    travelPersona,
    setTravelPersona,
    themePreference,
    setThemePreference,
  } = useAuth();

  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const otherAccounts = savedAccounts.filter((a) => a.user.id !== user?.id);
  const userInitials = (user?.name || 'E')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const cycleThemePreference = () => {
    const order: ThemePreference[] = ['light', 'system', 'dark'];
    const next = order[(order.indexOf(themePreference) + 1) % order.length];
    setThemePreference(next);
  };

  const navItems: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    {
      id: 'dashboard',
      label: travelPersona === 'solo' ? 'Solo Hub' : travelPersona === 'friends_family' ? 'Family Hub' : 'Command Center',
      icon: <LayoutDashboard size={18} />,
    },
    {
      id: 'plan_ride',
      label: travelPersona === 'solo' ? 'Plan Solo Trip' : travelPersona === 'friends_family' ? 'Plan Family Trip' : 'Plan New Ride',
      icon: <PlusCircle size={18} />,
    },
    {
      id: 'map',
      label: travelPersona === 'group' ? 'Live Radar & Map' : 'SmartPath & Map',
      icon: <MapIcon size={18} />,
    },
    {
      id: 'trips',
      label: travelPersona === 'solo' ? 'My Solo Trips' : travelPersona === 'friends_family' ? 'Family Trips' : 'Trips & Groups',
      icon: <Compass size={18} />,
    },
    {
      id: 'expenses',
      label: travelPersona === 'solo' ? 'Trip Budget' : travelPersona === 'friends_family' ? 'Shared Costs' : 'Cost Breakdown',
      icon: <Wallet size={18} />,
    },
    {
      id: 'safety',
      label: travelPersona === 'solo' ? 'Solo Check-in & SOS' : travelPersona === 'friends_family' ? 'Family Safety' : 'Safety & Alerts',
      icon: <ShieldAlert size={18} />,
    },
  ];

  const mobileNavItems: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: 'Home', icon: <LayoutDashboard size={19} /> },
    { id: 'plan_ride', label: 'Plan', icon: <PlusCircle size={19} /> },
    { id: 'map', label: 'Map', icon: <MapIcon size={19} /> },
    { id: 'expenses', label: 'Costs', icon: <Wallet size={19} /> },
    { id: 'safety', label: 'Safety', icon: <ShieldAlert size={19} /> },
  ];

  const pageMeta = PAGE_TITLES[activeTab] || PAGE_TITLES.dashboard;

  return (
    <div className="pl-shell">
      {/* Desktop Left Sidebar */}
      <aside className="pl-sidebar">
        <div style={{ padding: '18px 18px 16px', borderBottom: '1px solid var(--border-color)' }}>
          <div onClick={() => setActiveTab('dashboard')} style={{ cursor: 'pointer' }}>
            <BrandLogo variant="sidebar" size={38} subtitle="Plan. Navigate. Travel." />
          </div>

          {/* Mode Selector Pill */}
          <div style={{
            marginTop: 14,
            background: 'var(--bg-main)',
            border: '1px solid var(--border-color)',
            borderRadius: 10,
            padding: 3,
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 2,
          }}>
            {([
              { id: 'solo', label: 'Solo' },
              { id: 'friends_family', label: 'Family' },
              { id: 'group', label: 'Group' },
            ] as { id: TravelPersona; label: string }[]).map((m) => {
              const active = travelPersona === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => setTravelPersona(m.id)}
                  style={{
                    padding: '5px 4px',
                    borderRadius: 7,
                    border: 'none',
                    fontSize: 11,
                    fontWeight: active ? 700 : 500,
                    cursor: 'pointer',
                    background: active ? 'var(--bg-elevated)' : 'transparent',
                    color: active ? 'var(--primary)' : 'var(--text-secondary)',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Primary Links */}
        <nav style={{ flex: 1, padding: '14px 12px', display: 'flex', flexDirection: 'column', gap: 4, overflowY: 'auto' }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.08em', padding: '4px 10px 6px' }}>
            NAVIGATION
          </div>

          {navItems.map((item) => {
            const isActive =
              activeTab === item.id ||
              (item.id === 'trips' && activeTab === 'trip_room');
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 11,
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: 'none',
                  borderLeft: isActive ? '3px solid var(--primary)' : '3px solid transparent',
                  background: isActive ? 'var(--bg-secondary)' : 'transparent',
                  color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                  fontWeight: isActive ? 700 : 500,
                  fontSize: 13.5,
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'all 0.15s ease',
                }}
              >
                <span style={{ color: isActive ? 'var(--primary)' : 'var(--text-secondary)', display: 'flex' }}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div style={{ padding: '12px', borderTop: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <button
            onClick={onOpenGuideModal}
            className="btn btn-secondary"
            style={{ width: '100%', justifyContent: 'flex-start', padding: '9px 12px', fontSize: 12.5 }}
          >
            <GraduationCap size={16} color="var(--primary)" />
            <span>Platform Architecture</span>
          </button>

          <button
            onClick={() => setActiveTab('profile')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '9px 12px',
              borderRadius: 10,
              border: '1px solid var(--border-color)',
              background: activeTab === 'profile' ? 'var(--bg-elevated)' : 'var(--bg-main)',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              fontSize: 12.5,
              fontWeight: 600,
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <User size={15} color="var(--primary)" />
              <span>{user?.name?.split(' ')[0] || 'Profile'}</span>
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10, color: socketConnected ? 'var(--success)' : 'var(--text-secondary)' }}>
              <span className={socketConnected ? 'pulsing-dot' : ''} style={{ width: 7, height: 7, borderRadius: '50%', background: socketConnected ? 'var(--success)' : 'var(--border-color)' }} />
              {socketConnected ? 'Live' : 'Sync'}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="pl-main-column" style={{ position: 'relative' }}>
        {/* Global Ambient Gradient Blur Backdrop (every page, dynamically synced with hero) */}
        <div className="pl-global-ambient" aria-hidden="true">
          <div
            className="pl-ambient-orb"
            style={{
              width: 520,
              height: 520,
              top: -130,
              right: -110,
              background: 'radial-gradient(circle, var(--ambient-1) 0%, transparent 70%)',
            }}
          />
          <div
            className="pl-ambient-orb"
            style={{
              width: 560,
              height: 560,
              bottom: -170,
              left: -130,
              background: 'radial-gradient(circle, var(--ambient-2) 0%, transparent 70%)',
            }}
          />
          <div
            className="pl-ambient-orb"
            style={{
              width: 400,
              height: 400,
              top: '42%',
              left: '48%',
              background: 'radial-gradient(circle, var(--ambient-3) 0%, transparent 72%)',
            }}
          />
        </div>

        {/* Top Utility Header */}
        <header className="pl-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {/* Mobile Compact Brand */}
            <div className="pl-mobile-only" onClick={() => setActiveTab('dashboard')} style={{ display: 'none', cursor: 'pointer' }}>
              <BrandLogo variant="icon" size={34} />
            </div>

            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.2 }}>
                {pageMeta.title}
              </div>
              <div className="pl-hide-mobile" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                {pageMeta.subtitle}
              </div>
            </div>
          </div>

          {/* Right Header Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className="pl-hide-mobile" style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '5px 10px', borderRadius: 999,
              background: 'var(--bg-card)', border: '1px solid var(--border-color)',
              fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)'
            }}>
              <Radio size={13} color={socketConnected ? '#25C47A' : '#FF8A00'} />
              <span>{socketConnected ? 'Telemetry Ready' : 'Connecting...'}</span>
            </div>

            <button
              onClick={cycleThemePreference}
              className="btn btn-secondary"
              style={{ padding: '7px 11px', fontSize: 12.5 }}
              title={`Theme: ${themePreference === 'system' ? 'Auto (System)' : themePreference} — click to cycle`}
              aria-label="Cycle theme preference (Light, Auto, Dark)"
            >
              {themePreference === 'dark' ? (
                <Moon size={14} color="var(--primary)" />
              ) : themePreference === 'light' ? (
                <Sun size={14} color="var(--primary)" />
              ) : (
                <Monitor size={14} color="var(--primary)" />
              )}
              <span className="pl-hide-mobile">
                {themePreference === 'system' ? 'Auto' : themePreference === 'dark' ? 'Dark' : 'Light'}
              </span>
            </button>

            <button
              onClick={onOpenQuickAlert}
              className="btn btn-secondary"
              style={{ padding: '7px 12px', fontSize: 12.5 }}
              title="Send Convoy Quick Alert"
            >
              <Zap size={14} color="#FF8A00" />
              <span className="pl-hide-mobile">Quick Alert</span>
            </button>

            <button
              onClick={onOpenSos}
              className="btn btn-danger"
              style={{ padding: '7px 13px', fontSize: 12.5 }}
              title="Emergency SOS Beacon"
            >
              <ShieldAlert size={14} />
              <span>SOS</span>
            </button>

            {/* Google-Style Top-Right Account Switcher */}
            <div ref={accountMenuRef} style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                className="btn btn-secondary"
                style={{ padding: '4px 10px 4px 5px', borderRadius: 999, fontSize: 12.5, gap: 7 }}
                title="Switch account or manage profile"
                aria-expanded={accountMenuOpen}
              >
                <span
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: '50%',
                    overflow: 'hidden',
                    background: 'linear-gradient(135deg, #173D32, #347D65)',
                    color: '#FFFFFF',
                    fontSize: 10.5,
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {user?.profileImage ? (
                    <img src={user.profileImage} alt={user.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    userInitials
                  )}
                </span>
                <span className="pl-hide-mobile">{user?.name?.split(' ')[0] || 'Account'}</span>
                <ChevronDown size={13} color="var(--text-muted)" className="pl-hide-mobile" />
              </button>

              {accountMenuOpen && (
                <div
                  className="pl-glass-card"
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 8px)',
                    right: 0,
                    width: 286,
                    padding: 12,
                    borderRadius: 16,
                    zIndex: 800,
                  }}
                >
                  {/* Active Account */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '6px 6px 12px', borderBottom: '1px solid var(--border-color)' }}>
                    <div
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: '50%',
                        overflow: 'hidden',
                        background: 'linear-gradient(135deg, #173D32, #347D65)',
                        color: '#FFFFFF',
                        fontSize: 14,
                        fontWeight: 800,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {user?.profileImage ? (
                        <img src={user.profileImage} alt={user.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        userInitials
                      )}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {user?.name}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {user?.email}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => { setAccountMenuOpen(false); setActiveTab('profile'); }}
                    className="btn btn-secondary"
                    style={{ width: '100%', marginTop: 10, padding: '7px 12px', fontSize: 12, justifyContent: 'center' }}
                  >
                    <User size={13} /> Manage your Profile
                  </button>

                  {/* Other Saved Accounts */}
                  {otherAccounts.length > 0 && (
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border-color)' }}>
                      <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.07em', padding: '0 4px 6px' }}>
                        SWITCH ACCOUNT
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {otherAccounts.map((acc) => {
                          const accInitials = acc.user.name
                            .split(' ')
                            .map((p) => p[0])
                            .join('')
                            .slice(0, 2)
                            .toUpperCase();
                          return (
                            <button
                              key={acc.user.id}
                              type="button"
                              onClick={() => { setAccountMenuOpen(false); switchAccount(acc.user.id); }}
                              style={{
                                width: '100%',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 9,
                                padding: '7px 8px',
                                borderRadius: 10,
                                border: 'none',
                                background: 'transparent',
                                cursor: 'pointer',
                                textAlign: 'left',
                              }}
                              onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-elevated)'; }}
                              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                            >
                              <span
                                style={{
                                  width: 28,
                                  height: 28,
                                  borderRadius: '50%',
                                  overflow: 'hidden',
                                  background: 'var(--bg-elevated)',
                                  border: '1px solid var(--border-color)',
                                  color: 'var(--primary)',
                                  fontSize: 10.5,
                                  fontWeight: 800,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  flexShrink: 0,
                                }}
                              >
                                {acc.user.profileImage ? (
                                  <img src={acc.user.profileImage} alt={acc.user.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                ) : (
                                  accInitials
                                )}
                              </span>
                              <span style={{ minWidth: 0 }}>
                                <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {acc.user.name}
                                </div>
                                <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {acc.user.email}
                                </div>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Add Account & Sign Out Actions */}
                  <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <button
                      type="button"
                      onClick={() => { setAccountMenuOpen(false); beginAddAccount(); }}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '8px 10px',
                        borderRadius: 9,
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--text-primary)',
                        fontSize: 12.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-elevated)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                    >
                      <UserPlus size={14} color="var(--primary)" /> Add another account
                    </button>

                    <button
                      type="button"
                      onClick={() => { setAccountMenuOpen(false); logout(); }}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '8px 10px',
                        borderRadius: 9,
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--danger)',
                        fontSize: 12.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--danger-tint)'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                    >
                      <LogOut size={14} /> Sign out of this account
                    </button>

                    {otherAccounts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => { setAccountMenuOpen(false); logoutAll(); }}
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '7px 10px',
                          borderRadius: 9,
                          border: 'none',
                          background: 'transparent',
                          color: 'var(--text-secondary)',
                          fontSize: 11.5,
                          fontWeight: 600,
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--bg-elevated)'; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                      >
                        <LogOut size={13} /> Sign out of all accounts
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="pl-content">{children}</main>

        {/* Global Footer (shown on scrollable pages, skipped on full-bleed map views) */}
        {activeTab !== 'map' && activeTab !== 'trip_room' && (
          <Footer
            setActiveTab={setActiveTab}
            onOpenSos={onOpenSos}
            onOpenGuideModal={onOpenGuideModal}
          />
        )}
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="pl-mobile-bottom-nav" aria-label="Mobile Navigation">
        {mobileNavItems.map((item) => {
          const isActive =
            activeTab === item.id ||
            (item.id === 'dashboard' && activeTab === 'trip_room');
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              style={{
                flex: 1,
                height: '100%',
                border: 'none',
                background: 'transparent',
                color: isActive ? 'var(--primary)' : 'var(--text-secondary)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 3,
                fontSize: 10.5,
                fontWeight: isActive ? 700 : 500,
                cursor: 'pointer',
              }}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

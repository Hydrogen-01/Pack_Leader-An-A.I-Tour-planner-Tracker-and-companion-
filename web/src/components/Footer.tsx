import React from 'react';
import { BrandLogo } from './BrandLogo';
import { NavTab } from './Navbar';
import { ShieldCheck, Compass, Map as MapIcon, Wallet, ShieldAlert, User } from 'lucide-react';

interface FooterProps {
  setActiveTab: (tab: NavTab) => void;
  onOpenSos: () => void;
  onOpenGuideModal: () => void;
}

export function Footer({ setActiveTab, onOpenSos, onOpenGuideModal }: FooterProps) {
  const year = new Date().getFullYear();

  return (
    <footer
      style={{
        marginTop: 24,
        borderTop: '1px solid var(--border-color)',
        background: 'var(--bg-secondary)',
        padding: '28px 28px 22px',
      }}
    >
      <div
        style={{
          maxWidth: 1320,
          margin: '0 auto',
          display: 'grid',
          gridTemplateColumns: 'minmax(240px, 1.4fr) repeat(2, minmax(150px, 1fr)) minmax(190px, 1.1fr)',
          gap: 24,
        }}
        className="pl-footer-grid"
      >
        {/* About / Brand */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div onClick={() => setActiveTab('dashboard')} style={{ cursor: 'pointer', width: 'fit-content' }}>
            <BrandLogo variant="sidebar" size={32} subtitle="Plan. Navigate. Travel." />
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55, maxWidth: 320 }}>
            Pack Leader is a hybrid trip planning and real-time group tracking platform built for motorcycle tours, hiking expeditions, family road trips, and solo explorers.
          </p>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 600, color: 'var(--success)' }}>
            <ShieldCheck size={14} /> Safety-first real-time coordination
          </div>
        </div>

        {/* Explore */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.07em', marginBottom: 10 }}>
            EXPLORE
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {[
              { label: 'Command Center', tab: 'dashboard' as NavTab, icon: <Compass size={13} /> },
              { label: 'Plan New Ride', tab: 'plan_ride' as NavTab, icon: <Compass size={13} /> },
              { label: 'SmartPath & Live Map', tab: 'map' as NavTab, icon: <MapIcon size={13} /> },
              { label: 'Trips & Ride Groups', tab: 'trips' as NavTab, icon: <Compass size={13} /> },
            ].map((item) => (
              <button
                key={item.tab}
                type="button"
                onClick={() => setActiveTab(item.tab)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  textAlign: 'left',
                  fontSize: 12.5,
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
                onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--primary)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-secondary)'; }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tools & Safety */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.07em', marginBottom: 10 }}>
            TOOLS &amp; SAFETY
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {[
              { label: 'Cost Breakdown', tab: 'expenses' as NavTab, icon: <Wallet size={13} /> },
              { label: 'Safety & Alerts Hub', tab: 'safety' as NavTab, icon: <ShieldAlert size={13} /> },
              { label: 'Profile & Settings', tab: 'profile' as NavTab, icon: <User size={13} /> },
            ].map((item) => (
              <button
                key={item.tab}
                type="button"
                onClick={() => setActiveTab(item.tab)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  textAlign: 'left',
                  fontSize: 12.5,
                  color: 'var(--text-secondary)',
                  cursor: 'pointer',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--primary)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-secondary)'; }}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={onOpenGuideModal}
              style={{
                background: 'transparent',
                border: 'none',
                padding: 0,
                textAlign: 'left',
                fontSize: 12.5,
                color: 'var(--text-secondary)',
                cursor: 'pointer',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--primary)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-secondary)'; }}
            >
              Platform Architecture
            </button>
          </div>
        </div>

        {/* Emergency & Support */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.07em', marginBottom: 10 }}>
            EMERGENCY
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5, marginBottom: 10 }}>
            Need immediate help during a trip? Broadcast your live GPS coordinates to your crew.
          </p>
          <button
            type="button"
            onClick={onOpenSos}
            className="btn btn-danger"
            style={{ padding: '7px 14px', fontSize: 12 }}
          >
            <ShieldAlert size={14} /> Open SOS Beacon
          </button>
        </div>
      </div>

      {/* Bottom Copyright Bar */}
      <div
        style={{
          maxWidth: 1320,
          margin: '20px auto 0',
          paddingTop: 14,
          borderTop: '1px solid var(--border-color)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
          fontSize: 11.5,
          color: 'var(--text-muted)',
        }}
      >
        <span>© {year} Pack Leader — Brainware University B.Tech Project</span>
        <span>Built with React, TypeScript, Node.js, MongoDB &amp; Socket.IO</span>
      </div>
    </footer>
  );
}

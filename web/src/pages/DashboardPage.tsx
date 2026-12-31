import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { motion } from 'framer-motion';
import { ITrip, TripStatus } from '@packleader/shared';
import { fetchMyTrips, joinTripByCode } from '../services/trip.api';
import { extractApiErrorMessage } from '../config/api';
import { useAuth, TravelPersona } from '../contexts/AuthContext';
import { NavTab } from '../components/Navbar';
import {
  OFFLINE_BIKE_MAP_PACKS,
  getDownloadedOfflineMaps,
} from '../data/indianRoutes';
import {
  getGeoapifyTileUrl,
  getGeoapifyTileLayerOptions,
} from '../services/geoapify.service';
import {
  Compass,
  Wallet,
  ShieldAlert,
  ArrowRight,
  Users,
  Navigation,
  Plus,
  KeyRound,
  Bike,
  Car,
  MapPin,
  Clock,
  Timer,
  Search,
  X,
  User,
  Download,
  Map as MapIcon,
  ArrowUpRight,
  ArrowUp,
  Sparkles,
  Mic,
  MicOff,
} from 'lucide-react';

interface DashboardPageProps {
  setActiveTab: (tab: NavTab) => void;
  onOpenPlanRide: () => void;
  onOpenTripRoom: (tripId: string) => void;
  onOpenSos: () => void;
  onOpenQuickAlert: () => void;
}

const SOLO_CHECKIN_KEY = 'packleader_solo_checkin_deadline';

const HERO_SLIDES = [
  {
    id: 'mist-ridge',
    title: 'Misty Mountain Ridge',
    subtitle: 'Himachal • Sikkim • Ladakh',
    image: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1800&q=85',
    fallback: 'linear-gradient(135deg, #2C424E 0%, #5E7D8B 50%, #162229 100%)',
    palette: ['#5E8FA4', '#2C5A68', '#8EB8C9'],
  },
  {
    id: 'valley-overlook',
    title: 'Misty Valley Trails',
    subtitle: 'Hiking • Darjeeling • Meghalaya',
    image: 'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1800&q=85',
    fallback: 'linear-gradient(135deg, #1E3A46 0%, #3E6B6B 55%, #122026 100%)',
    palette: ['#25C47A', '#173D32', '#3D8F82'],
  },
  {
    id: 'open-highway',
    title: 'Open Road Convoy',
    subtitle: 'Grand Trunk • NH19 • Group Ride',
    image: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1800&q=85',
    fallback: 'linear-gradient(135deg, #2E3D48 0%, #6A7D85 55%, #1B242B 100%)',
    palette: ['#FF8A00', '#B45309', '#64748B'],
  },
  {
    id: 'ladakh-pass',
    title: 'Himalayan Passes',
    subtitle: 'Manali • Leh • Khardung La',
    image: 'https://images.unsplash.com/photo-1581793745862-99fde7fa73d2?auto=format&fit=crop&w=1800&q=85',
    fallback: 'linear-gradient(135deg, #1F3947 0%, #4E788E 55%, #121D24 100%)',
    palette: ['#3D83B9', '#1E3A5F', '#67B7D1'],
  },
];

interface SearchItem {
  id: string;
  title: string;
  subtitle: string;
  category: 'Page' | 'Trip' | 'Route' | 'Action';
  action: () => void;
}

const PERSONA_INFO: Record<TravelPersona, { label: string; color: string; badge: string }> = {
  solo: { label: 'Solo Explorer', color: '#3D83B9', badge: 'SOLO MODE' },
  friends_family: { label: 'Friends & Family', color: '#25C47A', badge: 'FAMILY MODE' },
  group: { label: 'Group / Convoy', color: '#FF8A00', badge: 'CONVOY MODE' },
};

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function computeTripProgress(trip: ITrip): { percent: number; label: string } {
  const now = Date.now();
  const startRaw = trip.actualStart || trip.scheduledStart;
  const endRaw = trip.scheduledEnd;
  if (startRaw && endRaw) {
    const start = new Date(startRaw).getTime();
    const end = new Date(endRaw).getTime();
    if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
      const pct = Math.max(5, Math.min(99, Math.round(((now - start) / (end - start)) * 100)));
      return { percent: pct, label: `Schedule ${pct}%` };
    }
  }
  const memberCount = trip.members?.length || 1;
  const planned = Math.max(memberCount, trip.plannedMemberCount || memberCount);
  const readiness = Math.min(100, Math.round((memberCount / planned) * 100));
  return { percent: readiness, label: `Crew ${memberCount}/${planned} (${readiness}%)` };
}

export function DashboardPage({
  setActiveTab,
  onOpenPlanRide,
  onOpenTripRoom,
  onOpenSos,
  onOpenQuickAlert,
}: DashboardPageProps) {
  const { user, travelPersona, theme } = useAuth();
  const [trips, setTrips] = useState<ITrip[]>([]);
  const [loading, setLoading] = useState(true);

  // Hero cinematic slideshow index & swipe tracking
  const [heroIndex, setHeroIndex] = useState(0);
  const swipeStartXRef = useRef<number | null>(null);
  const wheelLockRef = useRef<number>(0);
  const heroSectionRef = useRef<HTMLElement>(null);

  // Global Hero Search & Voice Recognition
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState('');
  const recognitionRef = useRef<any>(null);

  // Join Group Modal
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

  // Offline packs count (read-only overview; full manager lives in Map / Profile)
  const cachedPacksCount = useMemo(() => Object.keys(getDownloadedOfflineMaps()).length, []);

  // Solo Check-in Timer (persisted deadline)
  const [checkInMinutes, setCheckInMinutes] = useState<number>(30);
  const [checkInDeadline, setCheckInDeadline] = useState<number | null>(() => {
    const saved = localStorage.getItem(SOLO_CHECKIN_KEY);
    const parsed = saved ? Number(saved) : NaN;
    return Number.isFinite(parsed) && parsed > Date.now() ? parsed : null;
  });
  const [nowTs, setNowTs] = useState<number>(() => Date.now());

  // Mini Map Overview refs
  const miniMapRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    loadTrips();
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => window.clearInterval(id);
  }, [heroIndex]);

  // Dynamically shift global ambient gradient blur palette to match active hero slide
  useEffect(() => {
    const slide = HERO_SLIDES[heroIndex] || HERO_SLIDES[0];
    const root = document.documentElement;
    root.style.setProperty('--ambient-1', slide.palette[0]);
    root.style.setProperty('--ambient-2', slide.palette[1]);
    root.style.setProperty('--ambient-3', slide.palette[2]);

    return () => {
      root.style.setProperty('--ambient-1', '#FF8A00');
      root.style.setProperty('--ambient-2', '#347D65');
      root.style.setProperty('--ambient-3', '#3D83B9');
    };
  }, [heroIndex]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const goPrevSlide = () => {
    setHeroIndex((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  };

  const goNextSlide = () => {
    setHeroIndex((prev) => (prev + 1) % HERO_SLIDES.length);
  };

  const handleHeroPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, input, form, a')) return;
    swipeStartXRef.current = e.clientX;
  };

  const handleHeroPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if (swipeStartXRef.current === null) return;
    const deltaX = e.clientX - swipeStartXRef.current;
    swipeStartXRef.current = null;
    if (Math.abs(deltaX) > 45) {
      if (deltaX < 0) goNextSlide();
      else goPrevSlide();
    }
  };

  const handleHeroPointerCancel = () => {
    swipeStartXRef.current = null;
  };

  // Intercept horizontal trackpad/wheel swipes so Safari never navigates Back/Forward
  useEffect(() => {
    const el = heroSectionRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 12) {
        e.preventDefault();
        const now = Date.now();
        if (now - wheelLockRef.current < 550) return;
        wheelLockRef.current = now;
        if (e.deltaX > 0) {
          setHeroIndex((prev) => (prev + 1) % HERO_SLIDES.length);
        } else {
          setHeroIndex((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
        }
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const toggleVoiceSearch = () => {
    setVoiceStatus('');
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceStatus('Voice search is not supported in this browser.');
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = 'en-IN';
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        setSearchFocused(true);
      };

      recognition.onresult = (event: any) => {
        const transcript = Array.from(event.results)
          .map((res: any) => res[0]?.transcript || '')
          .join('');
        setSearchQuery(transcript.trim());
      };

      recognition.onerror = () => {
        setIsListening(false);
        setVoiceStatus('Microphone access denied or unavailable.');
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceStatus('Could not start voice search.');
    }
  };

  useEffect(() => {
    if (!checkInDeadline) return;
    const id = window.setInterval(() => setNowTs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [checkInDeadline]);

  const loadTrips = async () => {
    try {
      const data = await fetchMyTrips();
      setTrips(data);
    } catch (e) {
      console.warn('Failed to load trips:', e);
    } finally {
      setLoading(false);
    }
  };

  const activeTrip = useMemo(
    () => trips.find((t) => t.status === TripStatus.ACTIVE) || trips[0] || null,
    [trips]
  );

  const liveActiveTrip = useMemo(
    () => trips.find((t) => t.status === TripStatus.ACTIVE) || null,
    [trips]
  );

  // Initialize compact Leaflet overview map
  useEffect(() => {
    if (!miniMapRef.current || leafletMapRef.current) return;
    const container = miniMapRef.current;
    const map = L.map(container, {
      center: [23.6, 84.5],
      zoom: 5,
      zoomControl: false,
      attributionControl: false,
      scrollWheelZoom: false,
    });
    const style = theme === 'dark' ? 'dark' : 'google';
    tileLayerRef.current = L.tileLayer(getGeoapifyTileUrl(style), getGeoapifyTileLayerOptions(style)).addTo(map);
    overlayGroupRef.current = L.layerGroup().addTo(map);
    leafletMapRef.current = map;

    const ro = new ResizeObserver(() => {
      map.invalidateSize();
    });
    ro.observe(container);
    const t = window.setTimeout(() => map.invalidateSize(), 150);

    return () => {
      window.clearTimeout(t);
      ro.disconnect();
      map.remove();
      leafletMapRef.current = null;
      tileLayerRef.current = null;
      overlayGroupRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync map tiles with Light/Dark theme
  useEffect(() => {
    const map = leafletMapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const style = theme === 'dark' ? 'dark' : 'google';
    tileLayerRef.current = L.tileLayer(getGeoapifyTileUrl(style), getGeoapifyTileLayerOptions(style)).addTo(map);
    tileLayerRef.current.bringToBack();
  }, [theme]);

  // Draw active trip route preview on mini map
  useEffect(() => {
    const map = leafletMapRef.current;
    const group = overlayGroupRef.current;
    if (!map || !group) return;
    group.clearLayers();

    const coords = activeTrip?.routeSummary?.coordinates;
    if (coords && coords.length >= 2) {
      const latlngs: L.LatLngExpression[] = coords.map((c) => [c.latitude, c.longitude]);
      L.polyline(latlngs, {
        color: '#FF8A00',
        weight: 4,
        opacity: 0.9,
      }).addTo(group);

      const start = latlngs[0];
      const end = latlngs[latlngs.length - 1];
      L.circleMarker(start, {
        radius: 6,
        color: '#FFFFFF',
        weight: 2,
        fillColor: '#25C47A',
        fillOpacity: 1,
      }).bindTooltip(activeTrip?.origin?.name || 'Origin').addTo(group);

      L.circleMarker(end, {
        radius: 6,
        color: '#FFFFFF',
        weight: 2,
        fillColor: '#FF8A00',
        fillOpacity: 1,
      }).bindTooltip(activeTrip?.destination?.name || 'Destination').addTo(group);

      map.fitBounds(L.latLngBounds(latlngs), { padding: [24, 24] });
      window.setTimeout(() => map.invalidateSize(), 100);
    } else if (activeTrip?.origin?.coordinates) {
      const p: L.LatLngExpression = [
        activeTrip.origin.coordinates.latitude,
        activeTrip.origin.coordinates.longitude,
      ];
      L.circleMarker(p, {
        radius: 7,
        color: '#FFFFFF',
        weight: 2,
        fillColor: '#FF8A00',
        fillOpacity: 1,
      }).addTo(group);
      map.setView(p, 7);
    }
  }, [activeTrip]);

  const startSoloCheckIn = () => {
    const deadline = Date.now() + checkInMinutes * 60 * 1000;
    localStorage.setItem(SOLO_CHECKIN_KEY, String(deadline));
    setNowTs(Date.now());
    setCheckInDeadline(deadline);
  };

  const confirmSoloArrival = () => {
    localStorage.removeItem(SOLO_CHECKIN_KEY);
    setCheckInDeadline(null);
  };

  const handleJoinGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError('');
    setJoining(true);
    try {
      const joined = await joinTripByCode(inviteCodeInput.trim());
      setShowJoinModal(false);
      setInviteCodeInput('');
      await loadTrips();
      onOpenTripRoom(joined.id);
    } catch (err: any) {
      setJoinError(extractApiErrorMessage(err, 'Invalid invite code'));
    } finally {
      setJoining(false);
    }
  };

  // Global searchable index (pages, actions, user trips, preset corridors)
  const searchItems = useMemo<SearchItem[]>(() => {
    const staticItems: SearchItem[] = [
      { id: 'pg-plan', title: 'Plan New Ride', subtitle: 'SmartPath route planner & halts', category: 'Page', action: onOpenPlanRide },
      { id: 'pg-map', title: 'SmartPath & Live Map', subtitle: 'Real-time pins, pack radar & routing', category: 'Page', action: () => setActiveTab('map') },
      { id: 'pg-trips', title: 'Trips & Ride Groups', subtitle: 'Manage planned, active & past journeys', category: 'Page', action: () => setActiveTab('trips') },
      { id: 'pg-expenses', title: 'Cost Breakdown & Settlements', subtitle: 'Split fuel, food, tolls & stays', category: 'Page', action: () => setActiveTab('expenses') },
      { id: 'pg-safety', title: 'Safety & Emergency Hub', subtitle: 'SOS beacon, emergency contacts & alerts', category: 'Page', action: () => setActiveTab('safety') },
      { id: 'pg-profile', title: 'Profile & Settings', subtitle: 'Account, API keys & diagnostics', category: 'Page', action: () => setActiveTab('profile') },
      { id: 'act-join', title: 'Join a Ride Group', subtitle: 'Enter a 6-character invite code', category: 'Action', action: () => setShowJoinModal(true) },
      { id: 'act-sos', title: 'Trigger Emergency SOS', subtitle: 'Open SOS distress beacon modal', category: 'Action', action: onOpenSos },
      { id: 'act-alert', title: 'Send Convoy Quick Alert', subtitle: 'Low fuel, obstacle, weather or police', category: 'Action', action: onOpenQuickAlert },
    ];

    const tripItems: SearchItem[] = trips.map((t) => ({
      id: `trip-${t.id}`,
      title: t.name,
      subtitle: `${t.origin?.name || ''} → ${t.destination?.name || ''} • Code ${t.inviteCode}`,
      category: 'Trip',
      action: () => onOpenTripRoom(t.id),
    }));

    const routeItems: SearchItem[] = OFFLINE_BIKE_MAP_PACKS.map((p) => ({
      id: `route-${p.id}`,
      title: p.title,
      subtitle: `${p.highways} • ${p.distanceKm} km`,
      category: 'Route',
      action: () => setActiveTab('map'),
    }));

    return [...staticItems, ...tripItems, ...routeItems];
  }, [trips, onOpenPlanRide, onOpenTripRoom, onOpenSos, onOpenQuickAlert, setActiveTab]);

  const filteredResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return searchItems.slice(0, 6);
    return searchItems
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [searchItems, searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (filteredResults.length > 0) {
      filteredResults[0].action();
      setSearchFocused(false);
      setSearchQuery('');
    }
  };

  const pInfo = PERSONA_INFO[travelPersona];
  const activeTripProgress = liveActiveTrip ? computeTripProgress(liveActiveTrip) : null;
  const plannedCount = trips.filter((t) => t.status === TripStatus.PLANNED).length;
  const activeCount = trips.filter((t) => t.status === TripStatus.ACTIVE).length;
  const checkInRemainingMs = checkInDeadline ? checkInDeadline - nowTs : 0;
  const checkInExpired = checkInDeadline !== null && checkInRemainingMs <= 0;
  const activeHeroSlide = HERO_SLIDES[heroIndex] || HERO_SLIDES[0];

  return (
    <div className="pl-page-wrap" style={{ paddingTop: 18, paddingBottom: 24 }}>
      {/* 1. CINEMATIC FROSTED HERO WITH AMBIENT BLUR ECHO */}
      <div style={{ position: 'relative', marginBottom: 24 }}>
        <div
          className="pl-hero-ambient-echo"
          aria-hidden="true"
          style={{
            backgroundImage: `url("${activeHeroSlide.image}")`,
          }}
        />
        <motion.section
          ref={heroSectionRef}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42 }}
          className="pl-hero-carousel"
          style={{ zIndex: 1, cursor: 'grab', userSelect: 'none', touchAction: 'pan-y' }}
          onPointerDown={handleHeroPointerDown}
          onPointerUp={handleHeroPointerUp}
          onPointerCancel={handleHeroPointerCancel}
          onPointerLeave={handleHeroPointerCancel}
        >
          {/* Full-bleed Seamless Crossfade Background (zero vertical seams!) */}
          <div className="pl-hero-media" aria-hidden="true" style={{ background: activeHeroSlide.fallback }}>
            {HERO_SLIDES.map((slide, idx) => {
              const isActive = idx === heroIndex;
              return (
                <img
                  key={slide.id}
                  src={slide.image}
                  alt={slide.title}
                  className="pl-hero-crossfade-img"
                  style={{
                    opacity: isActive ? 1 : 0,
                    transform: isActive ? 'scale(1.04)' : 'scale(1)',
                  }}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
              );
            })}
            <div className="pl-hero-scrim-mist" />
          </div>

        {/* Middle Hero Row: Left Editorial Headline + Right Floating Glass Card */}
        <div
          style={{
            position: 'relative',
            zIndex: 3,
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 28,
            padding: '44px 42px 24px',
            flexWrap: 'wrap',
          }}
        >
          {/* Left Headline Block */}
          <div style={{ maxWidth: 560 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '5px 13px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 600,
                color: 'rgba(255, 255, 255, 0.94)',
                background: 'rgba(255, 255, 255, 0.16)',
                backdropFilter: 'blur(12px)',
                WebkitBackdropFilter: 'blur(12px)',
                border: '1px solid rgba(255, 255, 255, 0.28)',
                marginBottom: 18,
              }}
            >
              <Sparkles size={13} />
              <span>
                {travelPersona === 'solo'
                  ? `Solo Mode • Check-ins & Offline Ready`
                  : travelPersona === 'friends_family'
                    ? `Family Mode • Comfort Halts & Shared Costs`
                    : `Group Convoy • Live Radar & Alerts`}
              </span>
            </div>

            <h1
              style={{
                fontSize: 'clamp(34px, 4.5vw, 54px)',
                fontWeight: 700,
                color: '#FFFFFF',
                lineHeight: 1.08,
                letterSpacing: '-0.025em',
                textShadow: '0 6px 28px rgba(0, 0, 0, 0.28)',
                marginBottom: 24,
              }}
            >
              {travelPersona === 'solo' ? (
                <>Go at your<br />own pace, safely</>
              ) : travelPersona === 'friends_family' ? (
                <>Comfort stops,<br />shared memories</>
              ) : (
                <>Pack your bags,<br />let&rsquo;s ride together</>
              )}
            </h1>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={onOpenPlanRide}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '13px 24px',
                  borderRadius: 999,
                  border: 'none',
                  background: '#FFFFFF',
                  color: '#173D32',
                  fontSize: 14.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 10px 28px rgba(0, 0, 0, 0.22)',
                  transition: 'transform 0.16s ease, box-shadow 0.16s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-1px)';
                  e.currentTarget.style.boxShadow = '0 14px 34px rgba(0, 0, 0, 0.3)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.boxShadow = '0 10px 28px rgba(0, 0, 0, 0.22)';
                }}
              >
                <span>Plan Your Trip</span>
                <ArrowUpRight size={17} />
              </button>
            </div>
          </div>

          {/* Right Floating Frosted Preview Card */}
          <div className="pl-hero-float-card">
            <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', height: 112, marginBottom: 11 }}>
              <img
                src={HERO_SLIDES[3].image}
                alt="Featured expedition"
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
              <span
                style={{
                  position: 'absolute',
                  top: 8,
                  left: 8,
                  fontSize: 10,
                  fontWeight: 700,
                  color: '#173D32',
                  background: 'rgba(255, 255, 255, 0.92)',
                  padding: '3px 9px',
                  borderRadius: 999,
                }}
              >
                {liveActiveTrip ? 'Live Expedition' : `${trips.length} Trips Planned`}
              </span>
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.25, marginBottom: 4 }}>
              {liveActiveTrip ? liveActiveTrip.name : 'Your trip in minutes, not weeks.'}
            </div>
            <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.78)', lineHeight: 1.4, marginBottom: 11 }}>
              {liveActiveTrip
                ? `${liveActiveTrip.origin?.name} → ${liveActiveTrip.destination?.name} • ${liveActiveTrip.routeSummary?.distanceKm || 0} km`
                : 'SmartPath routes, live crew tracking & shared costs.'}
            </div>
            <div style={{ display: 'flex', gap: 7, alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => (liveActiveTrip ? onOpenTripRoom(liveActiveTrip.id) : onOpenPlanRide())}
                className="pl-hero-pill-btn"
                style={{ flex: 1, justifyContent: 'center' }}
              >
                <Navigation size={12} />
                <span>{liveActiveTrip ? 'Open Room' : 'Plan my trip'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowJoinModal(true)}
                className="pl-hero-pill-btn"
                title="Join group by code"
                style={{ padding: '6px 9px' }}
              >
                <KeyRound size={13} />
              </button>
            </div>
          </div>
        </div>

        {/* Bottom-Centered Frosted Search & Quick Actions Dock */}
        <div style={{ position: 'relative', zIndex: 25, padding: '0 24px 26px' }}>
          <div className="pl-hero-dock" style={{ position: 'relative' }}>
            <form
              onSubmit={handleSearchSubmit}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: 'rgba(255, 255, 255, 0.14)',
                border: '1px solid rgba(255, 255, 255, 0.28)',
                borderRadius: 999,
                padding: '6px 7px 6px 16px',
                marginBottom: 11,
              }}
            >
              <Search size={17} color="rgba(255,255,255,0.88)" style={{ flexShrink: 0 }} />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isListening ? 'Listening... speak your destination or query' : 'Search trips, routes, invite codes, or plan a weekend getaway...'}
                aria-label="Search Pack Leader"
                style={{
                  flex: 1,
                  border: 'none',
                  outline: 'none',
                  background: 'transparent',
                  color: '#FFFFFF',
                  fontSize: 13.5,
                  fontFamily: 'inherit',
                  padding: '6px 0',
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'rgba(255,255,255,0.8)',
                    cursor: 'pointer',
                    display: 'flex',
                    padding: 4,
                  }}
                >
                  <X size={15} />
                </button>
              )}
              <button
                type="button"
                onClick={toggleVoiceSearch}
                className={`pl-mic-btn ${isListening ? 'is-listening' : ''}`}
                aria-label={isListening ? 'Stop voice search' : 'Start voice search'}
                title={isListening ? 'Listening... click to stop' : 'Search by voice'}
              >
                {isListening ? <MicOff size={15} /> : <Mic size={15} />}
              </button>
              <button
                type="submit"
                aria-label="Search"
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  border: '1px solid rgba(255,255,255,0.34)',
                  background: 'rgba(255,255,255,0.22)',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                <ArrowUp size={16} />
              </button>
            </form>

            {voiceStatus && (
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.85)', textAlign: 'center', marginBottom: 8 }}>
                {voiceStatus}
              </div>
            )}

            {/* Quick-Action Glass Pills */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' }}>
              <button type="button" onClick={onOpenPlanRide} className="pl-hero-pill-btn">
                <Sparkles size={11} /> Create a new trip
              </button>
              <button type="button" onClick={() => setShowJoinModal(true)} className="pl-hero-pill-btn">
                <Sparkles size={11} /> Join with code
              </button>
              <button type="button" onClick={() => setActiveTab('map')} className="pl-hero-pill-btn">
                <Sparkles size={11} /> Open live map
              </button>
              <button type="button" onClick={() => setActiveTab('expenses')} className="pl-hero-pill-btn">
                <Sparkles size={11} /> Split trip costs
              </button>
            </div>

            {/* Downward-Opening Search Suggestions Panel (never covers the hero!) */}
            {searchFocused && (
              <div
                className="pl-glass-card"
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 12px)',
                  left: 0,
                  right: 0,
                  padding: 8,
                  textAlign: 'left',
                  maxHeight: 270,
                  overflowY: 'auto',
                  zIndex: 600,
                  borderRadius: 16,
                }}
              >
                {filteredResults.length === 0 ? (
                  <div style={{ padding: '12px 14px', fontSize: 13, color: 'var(--text-secondary)' }}>
                    No matches for &ldquo;{searchQuery}&rdquo;.
                  </div>
                ) : (
                  filteredResults.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        item.action();
                        setSearchFocused(false);
                        setSearchQuery('');
                      }}
                      style={{
                        width: '100%',
                        border: 'none',
                        background: 'transparent',
                        borderRadius: 10,
                        padding: '9px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = 'var(--bg-elevated)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = 'transparent';
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
                          {item.title}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                          {item.subtitle}
                        </div>
                      </div>
                      <ArrowRight size={14} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Subtle Destination Label & Dots */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: 14,
            padding: '0 6px',
            fontSize: 11,
            color: 'rgba(255,255,255,0.72)',
          }}>
            <span>{activeHeroSlide.title} • {activeHeroSlide.subtitle}</span>
            <div style={{ display: 'flex', gap: 6 }}>
              {HERO_SLIDES.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setHeroIndex(idx)}
                  aria-label={`Show ${s.title}`}
                  style={{
                    width: idx === heroIndex ? 18 : 6,
                    height: 6,
                    borderRadius: 99,
                    border: 'none',
                    padding: 0,
                    cursor: 'pointer',
                    background: idx === heroIndex ? '#FFFFFF' : 'rgba(255,255,255,0.42)',
                    transition: 'all 0.25s ease',
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </motion.section>
      </div>

      {/* 2. TIGHT TWO-COLUMN COCKPIT — Zero Blank Space */}
      <div className="pl-dashboard-grid">
        {/* LEFT COLUMN: Quick Action Cards + Live Corridor Map Overview */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
          {/* 4 Compact Quick Actions */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 12 }}>
            <div onClick={onOpenPlanRide} className="card card-interactive" style={{ cursor: 'pointer', padding: '14px' }}>
              <div style={{
                width: 34, height: 34, borderRadius: 9, background: 'var(--orange-tint)',
                color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 8,
              }}>
                <Compass size={17} />
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>Plan Ride</div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>Routes &amp; halts</div>
            </div>

            <div onClick={() => setActiveTab('map')} className="card card-interactive" style={{ cursor: 'pointer', padding: '14px' }}>
              <div style={{
                width: 34, height: 34, borderRadius: 9, background: 'var(--nav-blue-tint)',
                color: 'var(--secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 8,
              }}>
                <Navigation size={17} />
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>Live Map</div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>Pins &amp; radar</div>
            </div>

            <div onClick={() => setActiveTab('expenses')} className="card card-interactive" style={{ cursor: 'pointer', padding: '14px' }}>
              <div style={{
                width: 34, height: 34, borderRadius: 9, background: 'var(--success-tint)',
                color: 'var(--success)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 8,
              }}>
                <Wallet size={17} />
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>Expenses</div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>Cost split</div>
            </div>

            <div onClick={() => setActiveTab('safety')} className="card card-interactive" style={{ cursor: 'pointer', padding: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                <div style={{
                  width: 34, height: 34, borderRadius: 9, background: 'var(--danger-tint)',
                  color: 'var(--danger)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <ShieldAlert size={17} />
                </div>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onOpenSos(); }}
                  className="btn btn-danger"
                  style={{ padding: '3px 7px', fontSize: 10, borderRadius: 6 }}
                >
                  SOS
                </button>
              </div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>Safety Hub</div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>Alerts &amp; beacon</div>
            </div>
          </div>

          {/* Interactive Corridor Mini Map */}
          <div className="card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 280 }}>
            <div style={{
              padding: '11px 15px',
              borderBottom: '1px solid var(--border-color)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <MapIcon size={15} color="var(--primary)" style={{ flexShrink: 0 }} />
                <span style={{ fontSize: 13.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {activeTrip ? `${activeTrip.origin?.name} → ${activeTrip.destination?.name}` : 'Corridor Map Overview'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('map')}
                className="btn btn-secondary"
                style={{ padding: '5px 10px', fontSize: 11.5, flexShrink: 0 }}
              >
                Full Map <ArrowRight size={12} />
              </button>
            </div>
            <div ref={miniMapRef} style={{ flex: 1, height: '100%', minHeight: 260, width: '100%', zIndex: 1 }} />
          </div>
        </div>

        {/* RIGHT PANEL: Quick Page Navigator + Active Expedition + Stats */}
        <aside style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
          {/* Active Expedition Snapshot */}
          <div className="card" style={{ padding: '15px 16px' }}>
            {loading ? (
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Loading expedition...</div>
            ) : liveActiveTrip ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span className="badge badge-active">
                    <span className="pulsing-dot" style={{ width: 6, height: 6 }} /> Live Now
                  </span>
                  <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
                    CODE: <strong style={{ color: 'var(--primary)' }}>{liveActiveTrip.inviteCode}</strong>
                  </span>
                </div>
                <h3 style={{ fontSize: 15.5, fontWeight: 800, marginTop: 8 }}>{liveActiveTrip.name}</h3>
                <div style={{ display: 'flex', gap: 11, flexWrap: 'wrap', marginTop: 5, fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    {liveActiveTrip.vehicleType === 'car' ? <Car size={12} /> : <Bike size={12} />}
                    {liveActiveTrip.routeSummary?.distanceKm || 0} km
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={12} color="#FF8A00" />
                    {(liveActiveTrip.halts || []).length} halts
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Users size={12} />
                    {Math.max(liveActiveTrip.members?.length || 1, liveActiveTrip.plannedMemberCount || 1)} crew
                  </span>
                </div>
                {activeTripProgress && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
                      <span>Journey Status</span>
                      <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--success)', fontWeight: 700 }}>{activeTripProgress.label}</span>
                    </div>
                    <div style={{ height: 5, borderRadius: 999, background: 'var(--bg-main)', overflow: 'hidden' }}>
                      <div style={{ width: `${activeTripProgress.percent}%`, height: '100%', background: 'linear-gradient(90deg, #FF8A00 0%, #25C47A 100%)', borderRadius: 999 }} />
                    </div>
                  </div>
                )}
                <button
                  onClick={() => onOpenTripRoom(liveActiveTrip.id)}
                  className="btn btn-primary"
                  style={{ width: '100%', marginTop: 12, padding: '8px 12px', fontSize: 12.5 }}
                >
                  Open Live Trip Room <ArrowRight size={13} />
                </button>
              </>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 14.5, fontWeight: 700 }}>No active trip yet</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Start planning or join a group with a code.</div>
                <button onClick={onOpenPlanRide} className="btn btn-primary" style={{ padding: '8px 12px', fontSize: 12.5 }}>
                  <Plus size={14} /> Plan Ride
                </button>
              </div>
            )}
          </div>

          {/* 4-Tile Compact Stats Strip */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
            <div onClick={() => setActiveTab('trips')} className="card card-interactive" style={{ padding: '10px 8px', textAlign: 'center', cursor: 'pointer' }}>
              <div style={{ fontSize: 18, fontWeight: 800, fontFamily: 'var(--font-mono)' }}>{trips.length}</div>
              <div style={{ fontSize: 10, color: 'var(--text-secondary)', fontWeight: 600 }}>Trips</div>
            </div>
            <div onClick={() => setActiveTab('trips')} className="card card-interactive" style={{ padding: '10px 8px', textAlign: 'center', cursor: 'pointer' }}>
              <div style={{ fontSize: 18, fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--success)' }}>{activeCount}</div>
              <div style={{ fontSize: 10, color: 'var(--text-secondary)', fontWeight: 600 }}>Active</div>
            </div>
            <div onClick={() => setActiveTab('trips')} className="card card-interactive" style={{ padding: '10px 8px', textAlign: 'center', cursor: 'pointer' }}>
              <div style={{ fontSize: 18, fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#3D83B9' }}>{plannedCount}</div>
              <div style={{ fontSize: 10, color: 'var(--text-secondary)', fontWeight: 600 }}>Planned</div>
            </div>
            <div onClick={() => setActiveTab('profile')} className="card card-interactive" style={{ padding: '10px 8px', textAlign: 'center', cursor: 'pointer' }}>
              <div style={{ fontSize: 18, fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#FF8A00' }}>
                {cachedPacksCount}/{OFFLINE_BIKE_MAP_PACKS.length}
              </div>
              <div style={{ fontSize: 10, color: 'var(--text-secondary)', fontWeight: 600 }}>Offline</div>
            </div>
          </div>

          {/* Right Panel: Navigate Everywhere */}
          <div className="card" style={{ padding: '13px 14px', flex: 1 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.07em', marginBottom: 8 }}>
              EXPLORE &amp; NAVIGATE
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {[
                { label: 'Plan New Ride', desc: 'SmartPath routes & stops', icon: <Compass size={15} color="#FF8A00" />, action: onOpenPlanRide },
                { label: 'Live Map & Radar', desc: 'Track crew & ETAs', icon: <Navigation size={15} color="#3D83B9" />, action: () => setActiveTab('map') },
                { label: 'Trips & Ride Groups', desc: 'Manage all expeditions', icon: <Clock size={15} color="#347D65" />, action: () => setActiveTab('trips') },
                { label: 'Cost Breakdown', desc: 'Shared ledger & splits', icon: <Wallet size={15} color="#25C47A" />, action: () => setActiveTab('expenses') },
                { label: 'Safety & Alerts', desc: 'SOS, contacts & pings', icon: <ShieldAlert size={15} color="#F04444" />, action: () => setActiveTab('safety') },
                { label: 'Offline & Settings', desc: 'API keys & cached maps', icon: <Download size={15} color="#6B8F86" />, action: () => setActiveTab('profile') },
              ].map((nav) => (
                <button
                  key={nav.label}
                  type="button"
                  onClick={nav.action}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '7px 9px',
                    borderRadius: 9,
                    border: '1px solid transparent',
                    background: 'transparent',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.14s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'var(--bg-elevated)';
                    e.currentTarget.style.borderColor = 'var(--border-color)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'transparent';
                    e.currentTarget.style.borderColor = 'transparent';
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                    <span style={{ display: 'flex', flexShrink: 0 }}>{nav.icon}</span>
                    <span style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.2 }}>{nav.label}</div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', lineHeight: 1.2 }}>{nav.desc}</div>
                    </span>
                  </span>
                  <ArrowRight size={13} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                </button>
              ))}
            </div>
          </div>

          {/* Compact Solo Check-in Strip */}
          {travelPersona === 'solo' && (
            <div className="card" style={{ padding: '11px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: checkInExpired ? 'var(--danger)' : '#3D83B9', display: 'flex', alignItems: 'center', gap: 6 }}>
                {checkInDeadline ? <Timer size={14} /> : <User size={14} />}
                {checkInExpired
                  ? 'Check-in Overdue!'
                  : checkInDeadline
                    ? `Check-in: ${formatCountdown(checkInRemainingMs)}`
                    : 'Solo Check-in'}
              </div>
              {checkInDeadline ? (
                <button onClick={confirmSoloArrival} className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 11 }}>
                  Safe ✓
                </button>
              ) : (
                <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                  <select
                    className="input"
                    value={checkInMinutes}
                    onChange={(e) => setCheckInMinutes(Number(e.target.value))}
                    aria-label="Check-in timer duration"
                    style={{ padding: '4px 6px', fontSize: 11, width: 'auto' }}
                  >
                    <option value={15}>15m</option>
                    <option value={30}>30m</option>
                    <option value={60}>1h</option>
                    <option value={120}>2h</option>
                  </select>
                  <button onClick={startSoloCheckIn} className="btn btn-secondary" style={{ padding: '4px 9px', fontSize: 11 }}>
                    Start
                  </button>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* 3. WEBSITE OVERVIEW — Feature Cards with Instant Quick Actions */}
      <section style={{ marginTop: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 800 }}>Everything You Need For The Road</h2>
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              Jump straight into any tool below or use the fixed navigation panel on the left.
            </p>
          </div>
        </div>

        <div className="pl-three-col">
          {/* SmartPath Route Planner */}
          <div className="card card-interactive" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
            <div>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: 'var(--orange-tint)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                <Compass size={19} />
              </div>
              <h3 style={{ fontSize: 15, fontWeight: 700 }}>SmartPath Route Planner</h3>
              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.5 }}>
                Compare fastest, safest &amp; scenic routes, pick your travel mode, and add fuel, food or night halts.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button onClick={onOpenPlanRide} className="btn btn-primary" style={{ padding: '7px 12px', fontSize: 12 }}>
                <Plus size={13} /> Plan a Ride
              </button>
              <button onClick={() => setActiveTab('map')} className="btn btn-secondary" style={{ padding: '7px 12px', fontSize: 12 }}>
                View Routes
              </button>
            </div>
          </div>

          {/* Live Pack Radar */}
          <div className="card card-interactive" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
            <div>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: 'var(--nav-blue-tint)', color: 'var(--secondary)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                <Navigation size={19} />
              </div>
              <h3 style={{ fontSize: 15, fontWeight: 700 }}>Live Tracking &amp; Pack Radar</h3>
              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.5 }}>
                Watch live member pins, dynamic ETAs, and separation alerts synced over WebSockets.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button onClick={() => setActiveTab('map')} className="btn btn-primary" style={{ padding: '7px 12px', fontSize: 12 }}>
                Open Live Map
              </button>
              {liveActiveTrip && (
                <button onClick={() => onOpenTripRoom(liveActiveTrip.id)} className="btn btn-secondary" style={{ padding: '7px 12px', fontSize: 12 }}>
                  Trip Room
                </button>
              )}
            </div>
          </div>

          {/* Trips & Crew Management */}
          <div className="card card-interactive" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
            <div>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: 'rgba(52, 125, 101, 0.14)', color: '#347D65', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                <Users size={19} />
              </div>
              <h3 style={{ fontSize: 15, fontWeight: 700 }}>Trips &amp; Ride Groups</h3>
              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.5 }}>
                Organize planned and completed journeys, assign Captain &amp; Sweeper roles, and share 6-digit codes.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button onClick={() => setActiveTab('trips')} className="btn btn-primary" style={{ padding: '7px 12px', fontSize: 12 }}>
                Manage Trips
              </button>
              <button onClick={() => setShowJoinModal(true)} className="btn btn-secondary" style={{ padding: '7px 12px', fontSize: 12 }}>
                <KeyRound size={13} /> Join Code
              </button>
            </div>
          </div>

          {/* Cost Breakdown */}
          <div className="card card-interactive" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
            <div>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: 'var(--success-tint)', color: 'var(--success)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                <Wallet size={19} />
              </div>
              <h3 style={{ fontSize: 15, fontWeight: 700 }}>Cost Breakdown &amp; Splits</h3>
              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.5 }}>
                Log fuel, food, tolls, and stays with automatic splitting and simplified final balances.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button onClick={() => setActiveTab('expenses')} className="btn btn-primary" style={{ padding: '7px 12px', fontSize: 12 }}>
                Open Ledger <ArrowRight size={13} />
              </button>
            </div>
          </div>

          {/* Safety, SOS & Check-in */}
          <div className="card card-interactive" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
            <div>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: 'var(--danger-tint)', color: 'var(--danger)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                <ShieldAlert size={19} />
              </div>
              <h3 style={{ fontSize: 15, fontWeight: 700 }}>Safety, SOS &amp; Alerts</h3>
              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.5 }}>
                Broadcast emergency SOS distress beacons, arm solo check-in timers, and send 1-tap convoy alerts.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button onClick={() => setActiveTab('safety')} className="btn btn-secondary" style={{ padding: '7px 12px', fontSize: 12 }}>
                Safety Hub
              </button>
              <button onClick={onOpenQuickAlert} className="btn btn-secondary" style={{ padding: '7px 11px', fontSize: 12 }}>
                Quick Alert
              </button>
              <button onClick={onOpenSos} className="btn btn-danger" style={{ padding: '7px 12px', fontSize: 12 }}>
                SOS
              </button>
            </div>
          </div>

          {/* Offline Maps & Settings */}
          <div className="card card-interactive" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
            <div>
              <div style={{ width: 38, height: 38, borderRadius: 10, background: 'rgba(107, 143, 134, 0.16)', color: 'var(--tertiary)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                <Download size={19} />
              </div>
              <h3 style={{ fontSize: 15, fontWeight: 700 }}>Offline Maps &amp; Settings</h3>
              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.5 }}>
                Manage {cachedPacksCount}/{OFFLINE_BIKE_MAP_PACKS.length} cached corridors, emergency contacts, theme &amp; map API keys.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button onClick={() => setActiveTab('profile')} className="btn btn-primary" style={{ padding: '7px 12px', fontSize: 12 }}>
                Open Settings <ArrowRight size={13} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Join a Ride Group Modal */}
      {showJoinModal && (
        <div className="modal-overlay" onClick={() => setShowJoinModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ fontSize: 19, fontWeight: 800, marginBottom: 6 }}>Join a Ride Group</h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 18 }}>
              Enter the 6-character invite code shared by your Captain (e.g. <strong>KOL101</strong> or <strong>HIM202</strong>).
            </p>
            {joinError && (
              <div style={{ background: 'var(--danger-tint)', border: '1px solid rgba(240, 68, 68, 0.35)', color: 'var(--danger)', fontWeight: 600, padding: '10px 13px', borderRadius: 8, fontSize: 13, marginBottom: 14 }}>
                {joinError}
              </div>
            )}
            <form onSubmit={handleJoinGroup} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <input
                type="text"
                required
                maxLength={6}
                className="input"
                placeholder="KOL101"
                value={inviteCodeInput}
                onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                style={{ fontFamily: 'var(--font-mono)', fontSize: 22, textAlign: 'center', letterSpacing: '6px', color: 'var(--primary)' }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" onClick={() => setShowJoinModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={joining} className="btn btn-primary">
                  {joining ? 'Joining...' : 'Join Trip Room'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

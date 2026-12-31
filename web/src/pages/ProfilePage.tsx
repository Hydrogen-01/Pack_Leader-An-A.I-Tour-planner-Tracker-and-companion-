import React, { useEffect, useMemo, useState } from 'react';
import { useAuth, TravelPersona, ThemePreference } from '../contexts/AuthContext';
import { IEmergencyContact, ITrip, TravelMode, TRAVEL_MODE_LABELS, TripStatus } from '@packleader/shared';
import { fetchMyTrips } from '../services/trip.api';
import { precacheCorridorTiles } from '../services/geoapify.service';
import {
  OFFLINE_BIKE_MAP_PACKS,
  getDownloadedOfflineMaps,
  saveDownloadedOfflineMap,
  removeDownloadedOfflineMap,
  OfflineBikeMapPack,
} from '../data/indianRoutes';
import { apiClient, extractApiErrorMessage } from '../config/api';
import {
  LogOut,
  Phone,
  Compass,
  Sun,
  Moon,
  Monitor,
  Download,
  CheckCircle2,
  Trash2,
  ShieldCheck,
  Search,
  Edit3,
  Plus,
  Clock,
  MapPin,
  Bike,
  Car,
  User as UserIcon,
  Save,
  X,
  ArrowRight,
  Camera,
} from 'lucide-react';

interface ProfilePageProps {
  onOpenTripRoom?: (tripId: string) => void;
}

type ProfileTab = 'history' | 'downloads' | 'emergency' | 'settings' | 'about';

export function ProfilePage({ onOpenTripRoom }: ProfilePageProps) {
  const {
    user,
    updateUser,
    logout,
    travelPersona,
    setTravelPersona,
    themePreference,
    setThemePreference,
    theme,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<ProfileTab>('history');
  const [searchQuery, setSearchQuery] = useState('');

  // Trip history
  const [trips, setTrips] = useState<ITrip[]>([]);
  const [loadingTrips, setLoadingTrips] = useState(true);

  // Offline Map Packs
  const [downloadedMaps, setDownloadedMaps] = useState<Record<string, OfflineBikeMapPack>>(() =>
    getDownloadedOfflineMaps()
  );
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number>(0);
  const [cachedTileCount, setCachedTileCount] = useState<number>(0);
  const [backendStatus, setBackendStatus] = useState<'checking' | 'online' | 'offline'>('checking');

  // Self-service Profile Edit state
  const [editName, setEditName] = useState(user?.name || '');
  const [editPhoto, setEditPhoto] = useState(user?.profileImage || '');
  const [editMode, setEditMode] = useState<TravelMode>(user?.preferredTravelMode || TravelMode.MOTORCYCLE);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState('');

  // Emergency Contacts CRUD state
  const [contacts, setContacts] = useState<IEmergencyContact[]>(user?.emergencyContacts || []);
  const [newContactName, setNewContactName] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newContactRel, setNewContactRel] = useState('Family');
  const [savingContacts, setSavingContacts] = useState(false);

  useEffect(() => {
    setEditName(user?.name || '');
    setEditPhoto(user?.profileImage || '');
    setEditMode(user?.preferredTravelMode || TravelMode.MOTORCYCLE);
    setContacts(user?.emergencyContacts || []);
  }, [user]);

  const refreshTileCacheCount = async () => {
    if (!('caches' in window)) return;
    try {
      const cache = await caches.open('packleader-map-tiles-v1');
      const keys = await cache.keys();
      setCachedTileCount(keys.length);
    } catch {
      setCachedTileCount(0);
    }
  };

  useEffect(() => {
    refreshTileCacheCount();
    fetchMyTrips()
      .then((list) => setTrips(list))
      .catch(() => setTrips([]))
      .finally(() => setLoadingTrips(false));

    apiClient
      .get('/health')
      .then(() => setBackendStatus('online'))
      .catch(() => setBackendStatus('offline'));
  }, []);

  const totalKm = useMemo(
    () => trips.reduce((acc, t) => acc + (t.routeSummary?.distanceKm || 0), 0),
    [trips]
  );

  const filteredTrips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return trips;
    return trips.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        (t.origin?.name || '').toLowerCase().includes(q) ||
        (t.destination?.name || '').toLowerCase().includes(q) ||
        (t.inviteCode || '').toLowerCase().includes(q)
    );
  }, [trips, searchQuery]);

  const filteredPacks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return OFFLINE_BIKE_MAP_PACKS;
    return OFFLINE_BIKE_MAP_PACKS.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.highways.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 400 * 1024) {
      setProfileError('Please choose an image smaller than 400 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditPhoto(reader.result);
        setProfileError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    setProfileMessage('');
    if (editName.trim().length < 2) {
      setProfileError('Name must be at least 2 characters long.');
      return;
    }
    setSavingProfile(true);
    try {
      const res = await apiClient.put('/users/me', {
        name: editName.trim(),
        preferredTravelMode: editMode,
        profileImage: editPhoto,
      });
      if (res.data?.data) {
        updateUser(res.data.data);
      }
      setProfileMessage('Profile saved successfully!');
      setTimeout(() => setProfileMessage(''), 3000);
    } catch (err) {
      setProfileError(extractApiErrorMessage(err, 'Could not update profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const persistContacts = async (nextContacts: IEmergencyContact[]) => {
    setProfileError('');
    setProfileMessage('');
    setSavingContacts(true);
    try {
      const res = await apiClient.put('/users/me', { emergencyContacts: nextContacts });
      if (res.data?.data) {
        updateUser(res.data.data);
        setContacts(res.data.data.emergencyContacts || nextContacts);
      } else {
        setContacts(nextContacts);
      }
      setProfileMessage('Emergency contacts updated!');
      setTimeout(() => setProfileMessage(''), 3000);
    } catch (err) {
      setProfileError(extractApiErrorMessage(err, 'Failed to update emergency contacts.'));
    } finally {
      setSavingContacts(false);
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContactName.trim() || !newContactPhone.trim()) return;
    const next = [
      ...contacts,
      {
        name: newContactName.trim(),
        phone: newContactPhone.trim(),
        relationship: newContactRel.trim() || 'Emergency Contact',
      },
    ].slice(0, 5);
    await persistContacts(next);
    setNewContactName('');
    setNewContactPhone('');
    setNewContactRel('Family');
  };

  const handleRemoveContact = async (index: number) => {
    const next = contacts.filter((_, idx) => idx !== index);
    await persistContacts(next);
  };

  const handleDownloadPack = async (pack: OfflineBikeMapPack) => {
    if (downloadingId) return;
    setDownloadingId(pack.id);
    setDownloadProgress(5);
    const sampleCoords =
      pack.id.includes('himachal') || pack.id.includes('hp')
        ? [
            { latitude: 22.5726, longitude: 88.3639 },
            { latitude: 25.3176, longitude: 82.9739 },
            { latitude: 28.6139, longitude: 77.209 },
            { latitude: 32.2432, longitude: 77.1892 },
          ]
        : [
            { latitude: 22.5726, longitude: 88.3639 },
            { latitude: 23.6889, longitude: 86.9661 },
            { latitude: 25.3176, longitude: 82.9739 },
          ];
    try {
      await precacheCorridorTiles(sampleCoords, theme === 'dark' ? 'dark' : 'google', (pct) =>
        setDownloadProgress(pct)
      );
      setDownloadedMaps(saveDownloadedOfflineMap(pack));
      await refreshTileCacheCount();
    } finally {
      setDownloadingId(null);
    }
  };

  const handleRemovePack = (packId: string) => {
    setDownloadedMaps(removeDownloadedOfflineMap(packId));
  };

  const handleClearAllTiles = async () => {
    if ('caches' in window) {
      await caches.delete('packleader-map-tiles-v1');
      await refreshTileCacheCount();
    }
  };

  const initials = (user?.name || 'E')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const themeOptions: { id: ThemePreference; label: string; icon: React.ReactNode }[] = [
    { id: 'light', label: 'Light', icon: <Sun size={14} /> },
    { id: 'system', label: 'Auto', icon: <Monitor size={14} /> },
    { id: 'dark', label: 'Dark', icon: <Moon size={14} /> },
  ];

  const tabs: { id: ProfileTab; label: string }[] = [
    { id: 'history', label: `History (${trips.length})` },
    { id: 'downloads', label: `Downloads (${Object.keys(downloadedMaps).length})` },
    { id: 'emergency', label: `Emergency (${contacts.length})` },
    { id: 'settings', label: 'Edit Profile & Settings' },
    { id: 'about', label: 'About' },
  ];

  return (
    <div className="pl-page-wrap" style={{ maxWidth: 1120 }}>
      {/* YouTube-Style Channel Banner */}
      <div
        style={{
          height: 150,
          borderRadius: 20,
          background:
            'linear-gradient(120deg, #173D32 0%, #347D65 42%, #3D83B9 78%, #FF8A00 100%)',
          position: 'relative',
          overflow: 'hidden',
          boxShadow: 'var(--shadow-md)',
          marginBottom: 18,
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'radial-gradient(circle at 20% 80%, rgba(255,255,255,0.16) 0%, transparent 50%), radial-gradient(circle at 82% 20%, rgba(0,0,0,0.22) 0%, transparent 50%)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            right: 18,
            bottom: 14,
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: '0.08em',
            color: 'rgba(255,255,255,0.86)',
            background: 'rgba(0,0,0,0.28)',
            backdropFilter: 'blur(8px)',
            padding: '5px 12px',
            borderRadius: 999,
          }}
        >
          PACK LEADER TRAVELER PROFILE
        </div>
      </div>

      {/* YouTube-Style Profile Identity Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 20,
          flexWrap: 'wrap',
          marginBottom: 20,
          padding: '0 6px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
          {/* Circular Avatar */}
          <div
            style={{
              width: 88,
              height: 88,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #173D32, #347D65)',
              border: '3px solid var(--bg-card)',
              boxShadow: 'var(--shadow-md)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              color: '#FFFFFF',
              fontSize: 28,
              fontWeight: 800,
              flexShrink: 0,
            }}
          >
            {user?.profileImage ? (
              <img src={user.profileImage} alt={user.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              initials
            )}
          </div>

          <div>
            <h1 style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.15 }}>
              {user?.name || 'Explorer'}
            </h1>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
              @{user?.email?.split('@')[0] || 'traveler'} • {trips.length} trips •{' '}
              <span style={{ fontFamily: 'var(--font-mono)' }}>{totalKm.toLocaleString('en-IN')} km</span> traveled •{' '}
              {Object.keys(downloadedMaps).length} offline maps
            </div>
            <div style={{ display: 'flex', gap: 7, marginTop: 9, flexWrap: 'wrap' }}>
              <span className="badge badge-planned">
                {user?.preferredTravelMode ? TRAVEL_MODE_LABELS[user.preferredTravelMode] : 'Motorcycle Touring'}
              </span>
              <span className="badge badge-active" style={{ fontSize: 10 }}>
                {travelPersona === 'solo' ? 'Solo Mode' : travelPersona === 'friends_family' ? 'Family Mode' : 'Group Convoy'}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="btn btn-primary"
            style={{ borderRadius: 999, padding: '9px 16px', fontSize: 13 }}
          >
            <Edit3 size={14} /> Edit Profile
          </button>
          <button
            type="button"
            onClick={logout}
            className="btn btn-secondary"
            style={{ borderRadius: 999, padding: '9px 14px', fontSize: 13, color: 'var(--danger)' }}
          >
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </div>

      {/* Feedback Banners */}
      {profileError && (
        <div style={{ background: 'var(--danger-tint)', border: '1px solid rgba(240,68,68,0.38)', color: 'var(--danger)', fontWeight: 600, padding: '10px 14px', borderRadius: 10, fontSize: 13, marginBottom: 14 }}>
          {profileError}
        </div>
      )}
      {profileMessage && (
        <div style={{ background: 'var(--success-tint)', border: '1px solid rgba(37,196,122,0.38)', color: 'var(--success)', fontWeight: 600, padding: '10px 14px', borderRadius: 10, fontSize: 13, marginBottom: 14 }}>
          {profileMessage}
        </div>
      )}

      {/* YouTube-Style Underline Tabs + Inline Search */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 14,
          flexWrap: 'wrap',
          borderBottom: '1px solid var(--border-color)',
          marginBottom: 20,
        }}
      >
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: '10px 14px',
                  border: 'none',
                  borderBottom: active ? '2.5px solid var(--primary)' : '2.5px solid transparent',
                  background: 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  fontWeight: active ? 700 : 500,
                  fontSize: 13.5,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {(activeTab === 'history' || activeTab === 'downloads') && (
          <div style={{ position: 'relative', minWidth: 210, marginBottom: 6 }}>
            <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
            <input
              type="text"
              className="input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={activeTab === 'history' ? 'Search trip history...' : 'Search downloaded maps...'}
              style={{ paddingLeft: 32, paddingTop: 6, paddingBottom: 6, fontSize: 12.5, borderRadius: 999 }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}
              >
                <X size={13} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: Trip History (YouTube video-grid shelf style) */}
      {activeTab === 'history' && (
        loadingTrips ? (
          <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Loading trip history...</p>
        ) : filteredTrips.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: 36, color: 'var(--text-secondary)' }}>
            No matching trips found.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 16 }}>
            {filteredTrips.map((trip) => (
              <div
                key={trip.id}
                onClick={() => onOpenTripRoom?.(trip.id)}
                className="card card-interactive"
                style={{ padding: 0, overflow: 'hidden', cursor: 'pointer' }}
              >
                <div
                  style={{
                    height: 112,
                    background:
                      trip.status === TripStatus.ACTIVE
                        ? 'linear-gradient(135deg, #173D32, #25C47A)'
                        : trip.status === TripStatus.PLANNED
                          ? 'linear-gradient(135deg, #1E3A5F, #3D83B9)'
                          : 'linear-gradient(135deg, #374151, #6B7280)',
                    position: 'relative',
                    padding: 12,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    color: '#FFFFFF',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 999, background: 'rgba(0,0,0,0.32)' }}>
                      {trip.status}
                    </span>
                    <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                      {trip.inviteCode}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600 }}>
                      {trip.vehicleType === 'car' ? <Car size={14} /> : <Bike size={14} />}
                      {trip.origin?.name} → {trip.destination?.name}
                    </span>
                    <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', fontWeight: 700, background: 'rgba(0,0,0,0.36)', padding: '2px 7px', borderRadius: 6 }}>
                      {trip.routeSummary?.distanceKm || 0} km
                    </span>
                  </div>
                </div>
                <div style={{ padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {trip.name}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <MapPin size={11} /> {(trip.halts || []).length} halts
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={11} /> {trip.members?.length || 1} members
                      </span>
                    </div>
                  </div>
                  <ArrowRight size={15} color="var(--primary)" style={{ flexShrink: 0 }} />
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* TAB 2: Downloaded Maps */}
      {activeTab === 'downloads' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7 }}>
                <Download size={16} color="var(--primary)" /> Downloaded Offline Maps
              </h3>
              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                {cachedTileCount} map tiles currently cached in your browser for offline use.
              </p>
            </div>
            <button
              type="button"
              onClick={handleClearAllTiles}
              disabled={cachedTileCount === 0}
              className="btn btn-secondary"
              style={{ padding: '6px 12px', fontSize: 12 }}
            >
              <Trash2 size={13} /> Clear All Tiles
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {filteredPacks.map((pack) => {
              const isCached = Boolean(downloadedMaps[pack.id]);
              const isDownloading = downloadingId === pack.id;
              return (
                <div
                  key={pack.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 10,
                    background: 'var(--bg-secondary)',
                    border: `1px solid ${isCached ? 'rgba(37,196,122,0.35)' : 'var(--border-color)'}`,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 700 }}>{pack.title}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {pack.highways} • {pack.distanceKm} km ({pack.sizeMb} MB est.)
                    </div>
                    {isDownloading && (
                      <div style={{ marginTop: 6, width: 190, height: 4, background: 'var(--bg-main)', borderRadius: 4, overflow: 'hidden' }}>
                        <div style={{ width: `${downloadProgress}%`, height: '100%', background: 'var(--primary)' }} />
                      </div>
                    )}
                  </div>
                  {isCached ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 700, color: 'var(--success)' }}>
                        <CheckCircle2 size={14} /> Downloaded
                      </span>
                      <button type="button" onClick={() => handleRemovePack(pack.id)} className="btn btn-secondary" style={{ padding: '5px 10px', fontSize: 11.5 }}>
                        Clear
                      </button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => handleDownloadPack(pack)} className="btn btn-primary" style={{ padding: '6px 12px', fontSize: 12 }}>
                      <Download size={13} /> {isDownloading ? `${downloadProgress}%` : 'Download'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Emergency Contacts Manager */}
      {activeTab === 'emergency' && (
        <div className="pl-two-col" style={{ alignItems: 'start' }}>
          <div className="card">
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 7 }}>
              <Phone size={15} color="#3D83B9" /> Saved Emergency Contacts ({contacts.length}/5)
            </h3>
            {contacts.length === 0 ? (
              <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                No emergency contacts saved yet. Add someone who should be notified during an SOS or missed check-in.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {contacts.map((ec, idx) => (
                  <div
                    key={`${ec.name}-${idx}`}
                    style={{
                      padding: '11px 13px',
                      borderRadius: 10,
                      background: 'var(--bg-secondary)',
                      border: '1px solid var(--border-color)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 700 }}>{ec.name}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        {ec.relationship} • <span style={{ fontFamily: 'var(--font-mono)' }}>{ec.phone}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={savingContacts}
                      onClick={() => handleRemoveContact(idx)}
                      style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: 6 }}
                      title="Remove contact"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12 }}>Add Emergency Contact</h3>
            <form onSubmit={handleAddContact} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              <input type="text" required className="input" placeholder="Contact full name" value={newContactName} onChange={(e) => setNewContactName(e.target.value)} />
              <input type="tel" required className="input" placeholder="Phone number" value={newContactPhone} onChange={(e) => setNewContactPhone(e.target.value)} />
              <input type="text" className="input" placeholder="Relationship (e.g. Family, Friend)" value={newContactRel} onChange={(e) => setNewContactRel(e.target.value)} />
              <button type="submit" disabled={savingContacts || contacts.length >= 5} className="btn btn-primary">
                <Plus size={15} /> {savingContacts ? 'Saving...' : 'Save Contact'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 4: Edit Profile & Preferences */}
      {activeTab === 'settings' && (
        <div className="pl-two-col" style={{ alignItems: 'start' }}>
          <form onSubmit={handleSaveProfile} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7 }}>
              <UserIcon size={16} color="var(--primary)" /> Personal Details
            </h3>

            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ width: 64, height: 64, borderRadius: '50%', overflow: 'hidden', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 20 }}>
                {editPhoto ? <img src={editPhoto} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : initials}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: 12, cursor: 'pointer' }}>
                  <Camera size={13} /> Upload Photo
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} style={{ display: 'none' }} />
                </label>
                {editPhoto && (
                  <button type="button" onClick={() => setEditPhoto('')} style={{ background: 'none', border: 'none', color: 'var(--danger)', fontSize: 11.5, cursor: 'pointer', textAlign: 'left' }}>
                    Remove photo
                  </button>
                )}
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 5 }}>
                Display Name
              </label>
              <input type="text" required className="input" value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 5 }}>
                Preferred Travel Mode
              </label>
              <select className="input" value={editMode} onChange={(e) => setEditMode(e.target.value as TravelMode)}>
                <option value={TravelMode.MOTORCYCLE}>Motorcycle Touring</option>
                <option value={TravelMode.HIKING}>Hiking &amp; Trail Trekking</option>
                <option value={TravelMode.ROAD_TRIP}>Road Trip</option>
                <option value={TravelMode.FAMILY}>Family Travel</option>
                <option value={TravelMode.SOLO}>Solo Travel</option>
              </select>
            </div>

            <button type="submit" disabled={savingProfile} className="btn btn-primary" style={{ marginTop: 4 }}>
              <Save size={15} /> {savingProfile ? 'Saving...' : 'Save Changes'}
            </button>
          </form>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card">
              <h3 style={{ fontSize: 15.5, fontWeight: 700, marginBottom: 10 }}>Appearance</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {themeOptions.map((opt) => {
                  const active = themePreference === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setThemePreference(opt.id)}
                      style={{
                        padding: '10px 8px',
                        borderRadius: 10,
                        cursor: 'pointer',
                        border: `1.5px solid ${active ? 'var(--primary)' : 'var(--border-color)'}`,
                        background: active ? 'var(--orange-tint)' : 'var(--bg-secondary)',
                        color: active ? 'var(--primary)' : 'var(--text-primary)',
                        fontWeight: 700,
                        fontSize: 12.5,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                      }}
                    >
                      {opt.icon} {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="card">
              <h3 style={{ fontSize: 15.5, fontWeight: 700, marginBottom: 10 }}>Default Workspace Mode</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {([
                  { id: 'solo', label: 'Solo Traveler', desc: 'Check-in timer & offline routes' },
                  { id: 'friends_family', label: 'Friends / Family', desc: 'Comfort stops & shared costs' },
                  { id: 'group', label: 'Group / Convoy', desc: 'Live radar & crew alerts' },
                ] as { id: TravelPersona; label: string; desc: string }[]).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setTravelPersona(m.id)}
                    style={{
                      padding: '9px 12px',
                      borderRadius: 10,
                      textAlign: 'left',
                      cursor: 'pointer',
                      border: `1px solid ${travelPersona === m.id ? 'var(--primary)' : 'var(--border-color)'}`,
                      background: travelPersona === m.id ? 'var(--orange-tint)' : 'var(--bg-secondary)',
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 700, color: travelPersona === m.id ? 'var(--primary)' : 'var(--text-primary)' }}>
                      {m.label}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{m.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: About & Status */}
      {activeTab === 'about' && (
        <div className="pl-two-col">
          <div className="card">
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 7 }}>
              <Compass size={16} color="var(--primary)" /> Traveler Overview
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Email</span>
                <strong>{user?.email}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Member Since</span>
                <strong>{user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : 'Recently'}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Total Distance</span>
                <strong style={{ fontFamily: 'var(--font-mono)' }}>{totalKm.toLocaleString('en-IN')} km</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Emergency Contacts</span>
                <strong>{contacts.length} configured</strong>
              </div>
            </div>
          </div>

          <div className="card">
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 7 }}>
              <ShieldCheck size={16} color="var(--success)" /> Connection &amp; Readiness
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9, fontSize: 12.5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 12px', background: 'var(--bg-secondary)', borderRadius: 8 }}>
                <span style={{ color: 'var(--text-secondary)' }}>Trip Sync Service</span>
                <span style={{ color: backendStatus === 'online' ? 'var(--success)' : 'var(--danger)', fontWeight: 700 }}>
                  {backendStatus === 'online' ? '● Connected' : backendStatus === 'offline' ? '● Offline Mode' : 'Checking...'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 12px', background: 'var(--bg-secondary)', borderRadius: 8 }}>
                <span style={{ color: 'var(--text-secondary)' }}>All-India Place Search</span>
                <span style={{ color: 'var(--success)', fontWeight: 700 }}>● Ready</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 12px', background: 'var(--bg-secondary)', borderRadius: 8 }}>
                <span style={{ color: 'var(--text-secondary)' }}>Cached Map Tiles</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>{cachedTileCount} saved</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 12px', background: 'var(--bg-secondary)', borderRadius: 8 }}>
                <span style={{ color: 'var(--text-secondary)' }}>Device GPS</span>
                <span style={{ color: 'geolocation' in navigator ? 'var(--success)' : 'var(--text-muted)', fontWeight: 700 }}>
                  {'geolocation' in navigator ? '● Supported' : 'Unavailable'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

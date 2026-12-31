import React, { useState, useEffect } from 'react';
import { ISOSAlert, QuickAlertType, ITrip, IExpense, ExpenseCategory } from '@packleader/shared';
import { fetchActiveSosAlerts, resolveSosBeacon } from '../services/safety.api';
import { quickAlertService } from '../services/quick-alert.service';
import { fetchMyTrips } from '../services/trip.api';
import { fetchTripExpenses } from '../services/expense.api';
import { extractApiErrorMessage } from '../config/api';
import { useAuth } from '../contexts/AuthContext';
import {
  ShieldAlert,
  AlertTriangle,
  Radio,
  Fuel,
  OctagonAlert,
  RotateCcw,
  CloudRain,
  ShieldCheck,
  CheckCircle,
  Phone,
  Timer,
  ThermometerSnowflake,
  Stethoscope,
  CheckSquare,
  Square,
  Wallet,
  Mountain,
} from 'lucide-react';

const SOLO_CHECKIN_KEY = 'packleader_solo_checkin_deadline';

interface TripAdvisory {
  id: string;
  risk: string;
  precaution: string;
  cure: string;
  severity: 'high' | 'medium';
}

interface SafetyProfile {
  regionLabel: string;
  climateNote: string;
  roadNote: string;
  advisories: TripAdvisory[];
  checklist: string[];
}

function buildTripSafetyProfile(trip: ITrip | null): SafetyProfile {
  const text = `${trip?.name || ''} ${trip?.destination?.name || ''} ${trip?.routeSummary?.highways || ''}`.toLowerCase();
  const isMountain = /himachal|manali|leh|ladakh|spiti|sikkim|darjeeling|uttarakhand|kedarnath|nainital|mussoorie|shimla/.test(text);
  const isCoastal = /goa|konkan|puri|digha|vizag|kochi|mumbai|chennai|coastal|beach/.test(text);
  const isBike = trip?.vehicleType !== 'car';

  if (isMountain) {
    return {
      regionLabel: 'High-Altitude Mountain & Ghat Corridor',
      climateNote: 'Rapid temperature drops, thin air, sudden fog & wind chill after sunset.',
      roadNote: 'Hairpin bends, loose gravel, landslide zones & limited fuel stations.',
      advisories: [
        {
          id: 'ams',
          risk: 'Altitude Sickness (AMS)',
          precaution: 'Ascend gradually, avoid alcohol, drink 3–4 L water/day.',
          cure: 'Rest immediately, warm fluids, descend 300–500 m if headache/nausea worsens; consult doctor.',
          severity: 'high',
        },
        {
          id: 'cold',
          risk: 'Cold & Hypothermia Risk',
          precaution: 'Layer thermal innerwear + windproof shell + waterproof gloves.',
          cure: 'Move indoors, change wet clothes, sip warm ginger/ORS drink, insulate core.',
          severity: 'high',
        },
        {
          id: 'ghat',
          risk: 'Slippery Curves & Blind Turns',
          precaution: 'Honk lightly at blind bends, maintain 3-second convoy spacing, engine-brake downhill.',
          cure: 'Stop on safe wide shoulder if visibility drops; never overtake on blind curves.',
          severity: 'medium',
        },
      ],
      checklist: [
        'Thermal layers, balaclava & waterproof gloves',
        'First-aid kit (bandages, antiseptic, pain relief, ORS)',
        'Extra drinking water + dry energy snacks',
        'Offline maps downloaded + headlamp/torch',
        isBike ? 'Puncture repair kit, air pump & chain lube' : 'Tow rope, jumper cables & spare fuse kit',
        'Power bank (cold drains batteries fast)',
        'Government ID, RC, Insurance & mountain permits',
        'Emergency whistle & reflective rain jacket',
      ],
    };
  }

  if (isCoastal) {
    return {
      regionLabel: 'Coastal Highway & Humid Belt',
      climateNote: 'High humidity, sudden coastal showers & glare near sea stretches.',
      roadNote: 'Wet tarmac, sand patches near beaches & mixed local scooter traffic.',
      advisories: [
        {
          id: 'rain',
          risk: 'Wet Roads & Hydroplaning',
          precaution: 'Reduce speed by 20% in rain; keep extra braking distance & visor anti-fog ready.',
          cure: 'Pull under safe shelter during heavy downpours; dry brakes gently before resuming.',
          severity: 'high',
        },
        {
          id: 'heat',
          risk: 'Humidity & Dehydration',
          precaution: 'Take shade breaks every 60–90 mins; wear breathable UV-protective gear.',
          cure: 'Rest in shade, sip ORS/coconut water, cool neck & wrists with wet cloth.',
          severity: 'medium',
        },
      ],
      checklist: [
        'Rain liner / waterproof poncho & dry bags',
        'ORS sachets, sunscreen & sunglasses',
        'First-aid kit & anti-fungal / blister care',
        'Offline maps + waterproof phone pouch',
        isBike ? 'Puncture kit & chain lube (salt air rusts fast)' : 'Microfiber cloth & wiper fluid check',
        'Torch / reflective vest for dusk rides',
        'IDs, vehicle documents & emergency cash',
      ],
    };
  }

  return {
    regionLabel: 'National Highway & Plains Corridor',
    climateNote: 'Daytime heat, highway dust, crosswinds & possible early-morning fog.',
    roadNote: 'Heavy truck traffic, sudden speed-breakers, unmarked diversions & stray crossings.',
    advisories: [
      {
        id: 'fatigue',
        risk: 'Highway Fatigue & Drowsiness',
        precaution: 'Take a 15-min stretch/tea break every 90–120 mins; avoid riding late night if tired.',
        cure: 'Park safely off the lane, wash face, hydrate, and rotate lead/driver if needed.',
        severity: 'high',
      },
      {
        id: 'heat-dust',
        risk: 'Heatstroke & Dust Exposure',
        precaution: 'Keep visor closed with dust mask/buff; hydrate before feeling thirsty.',
        cure: 'Move to AC/shaded dhaba, loosen gear, sip ORS, seek help if dizzy or faint.',
        severity: 'medium',
      },
      {
        id: 'breakdown',
        risk: 'Tyre Puncture / Night Breakdown',
        precaution: 'Check tyre pressure & fuel before leaving each city; keep pack contact list saved offline.',
        cure: 'Move completely off tarmac, turn on hazard lights, place warning triangle & trigger Convoy Alert.',
        severity: 'medium',
      },
    ],
    checklist: [
      'First-aid kit (antiseptic, gauze, band-aids, ORS)',
      'Refillable water bottles (2 L per person)',
      isBike ? 'Tubeless puncture kit, inflator & chain lube' : 'Spare tyre check, jack & jumper cables',
      'Sunglasses, dust mask / buff & sunscreen',
      'Offline highway maps & power bank',
      'Reflective vest & pocket torch',
      'RC, Driving License, Insurance & PUC copies',
      'Emergency cash (₹2,000+ for low-network tolls/fuel)',
    ],
  };
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface SafetyPageProps {
  selectedTripId?: string | null;
  onSelectTrip?: (tripId: string) => void;
  onOpenSos: () => void;
  onOpenQuickAlert: () => void;
}

export function SafetyPage({ selectedTripId, onSelectTrip, onOpenSos }: SafetyPageProps) {
  const { user } = useAuth();
  const [trips, setTrips] = useState<ITrip[]>([]);
  const [activeTrip, setActiveTrip] = useState<ITrip | null>(null);
  const [activeAlerts, setActiveAlerts] = useState<ISOSAlert[]>([]);
  const [tripExpenses, setTripExpenses] = useState<IExpense[]>([]);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [recentBroadcasts, setRecentBroadcasts] = useState<{ id: string; msg: string; time: string; type: string }[]>([]);
  const [safetyError, setSafetyError] = useState('');
  const [safetyNotice, setSafetyNotice] = useState('');

  // Solo Check-in Timer (synced with DashboardPage)
  const [checkInMinutes, setCheckInMinutes] = useState<number>(30);
  const [checkInDeadline, setCheckInDeadline] = useState<number | null>(() => {
    const saved = localStorage.getItem(SOLO_CHECKIN_KEY);
    const parsed = saved ? Number(saved) : NaN;
    return Number.isFinite(parsed) && parsed > Date.now() ? parsed : null;
  });
  const [nowTs, setNowTs] = useState<number>(() => Date.now());

  // Shift ambient background orbs to a radiant safety palette
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--ambient-1', '#F04444');
    root.style.setProperty('--ambient-2', '#173D32');
    root.style.setProperty('--ambient-3', '#3D83B9');
    return () => {
      root.style.setProperty('--ambient-1', '#FF8A00');
      root.style.setProperty('--ambient-2', '#347D65');
      root.style.setProperty('--ambient-3', '#3D83B9');
    };
  }, []);

  useEffect(() => {
    if (!checkInDeadline) return;
    const id = window.setInterval(() => setNowTs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [checkInDeadline]);

  const startCheckIn = () => {
    const deadline = Date.now() + checkInMinutes * 60 * 1000;
    localStorage.setItem(SOLO_CHECKIN_KEY, String(deadline));
    setNowTs(Date.now());
    setCheckInDeadline(deadline);
    setSafetyNotice(`Solo check-in timer armed for ${checkInMinutes} minutes.`);
    window.setTimeout(() => setSafetyNotice(''), 4000);
  };

  const confirmSafeArrival = () => {
    localStorage.removeItem(SOLO_CHECKIN_KEY);
    setCheckInDeadline(null);
    setSafetyNotice('Safe arrival confirmed — check-in timer cleared.');
    window.setTimeout(() => setSafetyNotice(''), 4000);
  };

  const checkInRemainingMs = checkInDeadline ? checkInDeadline - nowTs : 0;
  const checkInExpired = checkInDeadline !== null && checkInRemainingMs <= 0;

  useEffect(() => {
    fetchMyTrips().then((list) => {
      setTrips(list);
      if (selectedTripId) {
        const matched = list.find((t) => t.id === selectedTripId);
        if (matched) {
          setActiveTrip(matched);
          return;
        }
      }
      if (list.length > 0) {
        setActiveTrip(list[0]);
      }
    });
  }, [selectedTripId]);

  useEffect(() => {
    if (!activeTrip) return;
    loadAlerts();
    fetchTripExpenses(activeTrip.id)
      .then((list) => setTripExpenses(list))
      .catch(() => setTripExpenses([]));
    try {
      const saved = localStorage.getItem(`packleader_safety_checklist_${activeTrip.id}`);
      setCheckedItems(saved ? JSON.parse(saved) : {});
    } catch {
      setCheckedItems({});
    }
  }, [activeTrip]);

  const toggleChecklistItem = (item: string) => {
    if (!activeTrip) return;
    setCheckedItems((prev) => {
      const next = { ...prev, [item]: !prev[item] };
      localStorage.setItem(`packleader_safety_checklist_${activeTrip.id}`, JSON.stringify(next));
      return next;
    });
  };

  const safetyProfile = React.useMemo(() => {
    const base = buildTripSafetyProfile(activeTrip);
    const extras: string[] = [];
    if (activeTrip?.travelMode === 'hiking') {
      extras.push('Ankle-support trekking shoes & extra socks', 'Offline trail route & headlamp');
    }
    if (activeTrip?.travelMode === 'family') {
      extras.push('Family comfort snacks & motion-sickness meds', 'Saved hospital & safe rest-stop contacts');
    }
    if (activeTrip?.travelMode === 'solo') {
      extras.push('Solo check-in schedule shared with emergency contact');
    }
    const merged = Array.from(new Set([...base.checklist, ...extras]));
    return { ...base, checklist: merged };
  }, [activeTrip]);
  const checklistDoneCount = safetyProfile.checklist.filter((item) => checkedItems[item]).length;
  const checklistPct = Math.round((checklistDoneCount / Math.max(1, safetyProfile.checklist.length)) * 100);

  // Sync with logged trip expenses to spot overlooked safety/essential categories
  const expenseSafetyAudit = React.useMemo(() => {
    const sumCat = (cat: ExpenseCategory) =>
      tripExpenses.filter((e) => e.category === cat).reduce((acc, e) => acc + e.amount, 0);
    const fuel = sumCat(ExpenseCategory.FUEL);
    const food = sumCat(ExpenseCategory.FOOD);
    const stay = sumCat(ExpenseCategory.ACCOMMODATION);
    const gearOrMed = sumCat(ExpenseCategory.OTHER);
    return [
      { label: 'Fuel Reserve Logged', amount: fuel, ready: fuel > 0, hint: 'Plan refills every 160–200 km' },
      { label: 'Hydration & Food', amount: food, ready: food > 0, hint: 'Keep ORS & water buffer ready' },
      { label: 'Safe Night Halt / Stay', amount: stay, ready: stay > 0, hint: 'Pre-book verified shelter before dark' },
      { label: 'First-Aid & Repair Kit', amount: gearOrMed, ready: gearOrMed > 0, hint: 'Puncture kit, chain lube & meds' },
    ];
  }, [tripExpenses]);

  const loadAlerts = async () => {
    if (!activeTrip) return;
    try {
      const data = await fetchActiveSosAlerts(activeTrip.id);
      setActiveAlerts(data);
    } catch (err) {
      console.warn('Failed to fetch active alerts:', err);
    }
  };

  useEffect(() => {
    const unsub = quickAlertService.onAlert((alert) => {
      setRecentBroadcasts((prev) => [
        {
          id: String(Date.now()),
          msg: alert.message || 'Convoy Alert',
          time: new Date().toLocaleTimeString(),
          type: alert.type,
        },
        ...prev.slice(0, 10),
      ]);
    });
    return unsub;
  }, []);

  const handleResolveAlert = async (id: string) => {
    setSafetyError('');
    try {
      await resolveSosBeacon(id);
      await loadAlerts();
      setSafetyNotice('SOS alert resolved.');
      window.setTimeout(() => setSafetyNotice(''), 3500);
    } catch (err: any) {
      setSafetyError(extractApiErrorMessage(err, 'Failed to resolve alert'));
    }
  };

  const handleSendQuick = async (type: QuickAlertType, label: string) => {
    setSafetyError('');
    if (!activeTrip || !user) {
      setSafetyError('Please select an expedition to send quick alerts.');
      return;
    }

    let coords = activeTrip.origin?.coordinates || { latitude: 22.5726, longitude: 88.3639 };
    if ('geolocation' in navigator) {
      const gps = await new Promise<{ latitude: number; longitude: number } | null>((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
          () => resolve(null),
          { enableHighAccuracy: true, timeout: 3000, maximumAge: 15000 }
        );
      });
      if (gps) coords = gps;
    }

    quickAlertService.sendAlert(
      activeTrip.id,
      type,
      { id: user.id, name: user.name },
      coords
    );
    setRecentBroadcasts((prev) => [
      {
        id: String(Date.now()),
        msg: `${user.name}: ${label}`,
        time: new Date().toLocaleTimeString(),
        type,
      },
      ...prev.slice(0, 10),
    ]);
  };

  return (
    <div className="pl-page-wrap">
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22, flexWrap: 'wrap', gap: 14 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800 }}>Safety, SOS & Convoy Alerts</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13.5, marginTop: 3 }}>
            Emergency distress beacon, emergency contact registry, and 1-tap tactical convoy advisories.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <select
            className="input"
            style={{ width: 240, background: 'var(--bg-card)' }}
            value={activeTrip?.id || ''}
            onChange={(e) => {
              const t = trips.find((item) => item.id === e.target.value);
              if (t) {
                setActiveTrip(t);
                onSelectTrip?.(t.id);
              }
            }}
          >
            {trips.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>

          <button onClick={onOpenSos} className="btn btn-danger" style={{ padding: '10px 18px' }}>
            <ShieldAlert size={16} /> Activate SOS Beacon
          </button>
        </div>
      </div>

      {safetyError && (
        <div style={{ background: 'var(--danger-tint)', border: '1px solid rgba(240,68,68,0.38)', color: 'var(--danger)', fontWeight: 600, padding: '10px 14px', borderRadius: 10, fontSize: 13, marginBottom: 16 }}>
          {safetyError}
        </div>
      )}
      {safetyNotice && (
        <div style={{ background: 'var(--success-tint)', border: '1px solid rgba(37,196,122,0.38)', color: 'var(--success)', fontWeight: 600, padding: '10px 14px', borderRadius: 10, fontSize: 13, marginBottom: 16 }}>
          {safetyNotice}
        </div>
      )}

      {/* Status + Emergency Contact Row */}
      <div className="pl-two-col" style={{ marginBottom: 22 }}>
        {/* Safety Status Banner */}
        {activeAlerts.length > 0 ? (
          <div className="card" style={{ borderColor: 'rgba(240, 68, 68, 0.55)', background: 'var(--danger-tint)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <span className="pulsing-dot-danger" />
              <h2 style={{ fontSize: 16, fontWeight: 800, color: 'var(--danger)' }}>
                Active Distress Beacon ({activeAlerts.length})
              </h2>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {activeAlerts.map((sosItem) => {
                const resolvedId = sosItem.id || (sosItem as any)._id;
                return (
                <div
                  key={resolvedId}
                  style={{
                    background: 'var(--bg-card)', border: '1px solid var(--border-color)',
                    borderRadius: 10, padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>{sosItem.message}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3, fontFamily: 'var(--font-mono)' }}>
                      {sosItem.latitude.toFixed(4)}, {sosItem.longitude.toFixed(4)} • {new Date(sosItem.createdAt || '').toLocaleTimeString()}
                    </div>
                  </div>
                  <button
                    onClick={() => handleResolveAlert(resolvedId)}
                    className="btn btn-secondary"
                    style={{ color: 'var(--success)', borderColor: 'rgba(37,196,122,0.4)', padding: '6px 12px', fontSize: 12 }}
                  >
                    Resolve
                  </button>
                </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="card" style={{ borderColor: 'rgba(37, 196, 122, 0.35)', display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{
              width: 44, height: 44, borderRadius: 12, background: 'var(--success-tint)',
              color: 'var(--success)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}>
              <CheckCircle size={22} />
            </div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--success)' }}>Expedition Status: All Clear</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                No active emergency SOS beacons on this trip. Safety telemetry is standing by.
              </div>
            </div>
          </div>
        )}

        {/* Emergency Contacts Card */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <h2 style={{ fontSize: 15.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Phone size={15} color="#3D83B9" />
              <span>Emergency Contact Details</span>
            </h2>
            <span className="badge badge-active" style={{ fontSize: 10 }}>SOS Linked</span>
          </div>

          {user?.emergencyContacts && user.emergencyContacts.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {user.emergencyContacts.map((ec, idx) => (
                <div key={idx} style={{
                  padding: '10px 12px', borderRadius: 10, background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}>
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 700 }}>{ec.name}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{ec.relationship}</div>
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, color: 'var(--orange-secondary)', fontWeight: 600 }}>
                    {ec.phone}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              No emergency contacts added yet. Update your account profile to register an emergency contact.
            </p>
          )}
        </div>
      </div>

      {/* Solo Check-in Timer (Report Section 3.7.4 / Fig. 3.5b) */}
      <div className="card" style={{ marginBottom: 22, borderColor: checkInExpired ? 'rgba(240,68,68,0.5)' : checkInDeadline ? 'rgba(61,131,185,0.45)' : 'var(--border-color)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 42, height: 42, borderRadius: 11,
              background: checkInExpired ? 'var(--danger-tint)' : 'var(--nav-blue-tint)',
              color: checkInExpired ? 'var(--danger)' : '#3D83B9',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}>
              <Timer size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: 15.5, fontWeight: 700, color: checkInExpired ? 'var(--danger)' : 'var(--text-primary)' }}>
                {checkInExpired
                  ? 'Solo Check-in Overdue — Confirm Arrival!'
                  : checkInDeadline
                    ? `Solo Check-in Timer Active — ${formatCountdown(checkInRemainingMs)}`
                    : 'Solo Safety Check-in Timer'}
              </h2>
              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                {checkInExpired
                  ? 'Your expected arrival window expired. Confirm you are safe or trigger an SOS beacon immediately.'
                  : 'Set an expected arrival window. Confirm arrival before the timer hits 00:00.'}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {checkInDeadline ? (
              <>
                {checkInExpired && (
                  <button onClick={onOpenSos} className="btn btn-danger" style={{ padding: '8px 14px', fontSize: 12.5 }}>
                    Trigger SOS
                  </button>
                )}
                <button onClick={confirmSafeArrival} className="btn btn-primary" style={{ padding: '8px 16px', fontSize: 12.5 }}>
                  I Arrived Safely
                </button>
              </>
            ) : (
              <>
                <select
                  className="input"
                  value={checkInMinutes}
                  onChange={(e) => setCheckInMinutes(Number(e.target.value))}
                  aria-label="Check-in timer duration"
                  style={{ width: 'auto', padding: '7px 10px', fontSize: 12.5 }}
                >
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                  <option value={60}>1 hour</option>
                  <option value={120}>2 hours</option>
                </select>
                <button onClick={startCheckIn} className="btn btn-primary" style={{ padding: '8px 16px', fontSize: 12.5 }}>
                  Start Check-in Timer
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Quick Alerts Board */}
      <div className="card" style={{ marginBottom: 22 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>1-Tap Convoy Quick Alerts</h2>
        <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 16 }}>
          Broadcast instant tactical alerts across all active group participants.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
          <button
            onClick={() => handleSendQuick(QuickAlertType.LOW_FUEL, 'Low Fuel — Refuel Stop Needed')}
            className="btn btn-secondary"
            style={{ padding: '16px 12px', flexDirection: 'column', gap: 8 }}
          >
            <Fuel size={24} color="#FF8A00" />
            <span>Low Fuel</span>
          </button>

          <button
            onClick={() => handleSendQuick(QuickAlertType.OBSTACLE_AHEAD, 'Obstacle / Road Hazard Ahead')}
            className="btn btn-secondary"
            style={{ padding: '16px 12px', flexDirection: 'column', gap: 8 }}
          >
            <AlertTriangle size={24} color="#FF9D24" />
            <span>Obstacle Ahead</span>
          </button>

          <button
            onClick={() => handleSendQuick(QuickAlertType.PULL_OVER, 'Pull Over — Immediate Shoulder Stop')}
            className="btn btn-secondary"
            style={{ padding: '16px 12px', flexDirection: 'column', gap: 8 }}
          >
            <OctagonAlert size={24} color="#F04444" />
            <span>Pull Over</span>
          </button>

          <button
            onClick={() => handleSendQuick(QuickAlertType.REGROUP, 'Regroup — Close Convoy Formation')}
            className="btn btn-secondary"
            style={{ padding: '16px 12px', flexDirection: 'column', gap: 8 }}
          >
            <RotateCcw size={24} color="#3D83B9" />
            <span>Regroup</span>
          </button>

          <button
            onClick={() => handleSendQuick(QuickAlertType.HAZARD_WEATHER, 'Weather / Visibility Hazard Ahead')}
            className="btn btn-secondary"
            style={{ padding: '16px 12px', flexDirection: 'column', gap: 8 }}
          >
            <CloudRain size={24} color="#6DB3E8" />
            <span>Weather Alert</span>
          </button>

          <button
            onClick={() => handleSendQuick(QuickAlertType.POLICE_TRAP, 'Checkpoint / Police Ahead')}
            className="btn btn-secondary"
            style={{ padding: '16px 12px', flexDirection: 'column', gap: 8 }}
          >
            <ShieldCheck size={24} color="#A0AAB8" />
            <span>Police Alert</span>
          </button>
        </div>
      </div>

      {/* Trip-Aware Safety Intelligence: Climate, Terrain, Precautions & Cure */}
      <div className="pl-two-col" style={{ marginBottom: 22, alignItems: 'start' }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 12 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--primary)', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: 5 }}>
                <Mountain size={13} /> TRIP-SYNCED SAFETY BRIEF
              </div>
              <h2 style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>{safetyProfile.regionLabel}</h2>
            </div>
            <span className="badge badge-planned" style={{ fontSize: 10 }}>
              {activeTrip?.vehicleType === 'car' ? 'CAR' : 'BIKE'}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
            <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: '#3D83B9', display: 'flex', alignItems: 'center', gap: 5 }}>
                <ThermometerSnowflake size={12} /> CLIMATE
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3, lineHeight: 1.45 }}>
                {safetyProfile.climateNote}
              </div>
            </div>
            <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: '#FF8A00', display: 'flex', alignItems: 'center', gap: 5 }}>
                <AlertTriangle size={12} /> ROAD CONDITIONS
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3, lineHeight: 1.45 }}>
                {safetyProfile.roadNote}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {safetyProfile.advisories.map((adv) => (
              <div
                key={adv.id}
                style={{
                  padding: '11px 13px',
                  borderRadius: 10,
                  background: 'var(--bg-secondary)',
                  borderLeft: `3px solid ${adv.severity === 'high' ? 'var(--danger)' : '#FF8A00'}`,
                  borderTop: '1px solid var(--border-color)',
                  borderRight: '1px solid var(--border-color)',
                  borderBottom: '1px solid var(--border-color)',
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Stethoscope size={13} color={adv.severity === 'high' ? '#F04444' : '#FF8A00'} />
                  {adv.risk}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4, lineHeight: 1.45 }}>
                  <strong style={{ color: 'var(--text-primary)' }}>Precaution:</strong> {adv.precaution}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3, lineHeight: 1.45 }}>
                  <strong style={{ color: 'var(--success)' }}>Cure / Action:</strong> {adv.cure}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Stack: Packing Checklist + Expense-Synced Readiness */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h2 style={{ fontSize: 15.5, fontWeight: 700 }}>Essential Safety Packing Checklist</h2>
              <span style={{ fontSize: 12, fontWeight: 700, fontFamily: 'var(--font-mono)', color: checklistPct === 100 ? 'var(--success)' : 'var(--primary)' }}>
                {checklistDoneCount}/{safetyProfile.checklist.length} ({checklistPct}%)
              </span>
            </div>
            <div style={{ height: 6, borderRadius: 999, background: 'var(--bg-main)', overflow: 'hidden', marginBottom: 12 }}>
              <div style={{ width: `${checklistPct}%`, height: '100%', background: 'linear-gradient(90deg, #FF8A00 0%, #25C47A 100%)', transition: 'width 0.3s ease' }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {safetyProfile.checklist.map((item) => {
                const done = Boolean(checkedItems[item]);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleChecklistItem(item)}
                    style={{
                      width: '100%',
                      border: '1px solid var(--border-color)',
                      background: done ? 'var(--success-tint)' : 'var(--bg-secondary)',
                      borderRadius: 9,
                      padding: '8px 11px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 9,
                      cursor: 'pointer',
                      textAlign: 'left',
                      color: done ? 'var(--success)' : 'var(--text-primary)',
                      fontSize: 12.5,
                      fontWeight: done ? 600 : 500,
                    }}
                  >
                    {done ? <CheckSquare size={15} /> : <Square size={15} color="var(--text-muted)" />}
                    <span style={{ textDecoration: done ? 'line-through' : 'none' }}>{item}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 10 }}>
              <Wallet size={15} color="var(--success)" />
              <h2 style={{ fontSize: 15.5, fontWeight: 700 }}>Expense-Synced Safety Readiness</h2>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9 }}>
              {expenseSafetyAudit.map((row) => (
                <div
                  key={row.label}
                  style={{
                    padding: '10px 11px',
                    borderRadius: 9,
                    background: row.ready ? 'var(--success-tint)' : 'var(--danger-tint)',
                    border: `1px solid ${row.ready ? 'rgba(37,196,122,0.3)' : 'rgba(240,68,68,0.28)'}`,
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 700, color: row.ready ? 'var(--success)' : 'var(--danger)' }}>
                    {row.ready ? '✓ ' : '! '}{row.label}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2, fontFamily: 'var(--font-mono)' }}>
                    {row.ready ? `₹${row.amount.toLocaleString('en-IN')} logged` : row.hint}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Live Alert History */}
      <div className="card">
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Radio size={16} color="#FF8A00" />
          <span>Live Alert History</span>
        </h2>

        {recentBroadcasts.length === 0 ? (
          <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 13 }}>
            Channel clear. Live alerts and SOS events will appear here.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {recentBroadcasts.map((b) => (
              <div
                key={b.id}
                style={{
                  background: 'var(--bg-secondary)', border: '1px solid var(--border-color)',
                  borderRadius: 8, padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}
              >
                <span style={{ fontWeight: 600, fontSize: 13 }}>{b.msg}</span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{b.time}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

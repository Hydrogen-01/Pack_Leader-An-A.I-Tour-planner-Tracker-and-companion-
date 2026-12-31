import React, { useState, useEffect, useCallback } from 'react';
import {
  ITrip,
  IExpense,
  IExpenseSummary,
  ExpenseCategory,
  EXPENSE_CATEGORY_LABELS,
} from '@packleader/shared';
import { fetchMyTrips } from '../services/trip.api';
import {
  fetchTripExpenses,
  fetchTripExpenseSummary,
  createExpense,
  deleteExpense,
} from '../services/expense.api';
import { extractApiErrorMessage } from '../config/api';
import { useAuth } from '../contexts/AuthContext';
import {
  Plus,
  Trash2,
  Receipt,
  Users,
  Fuel,
  Utensils,
  Bed,
  Car,
  Ticket,
  BarChart3,
  PieChart,
  Download,
  Search,
} from 'lucide-react';

interface ExpensesPageProps {
  selectedTripId: string | null;
  onSelectTrip?: (tripId: string) => void;
}

const CATEGORY_ICONS: Record<ExpenseCategory, React.ReactNode> = {
  [ExpenseCategory.FUEL]: <Fuel size={14} color="#FF8A00" />,
  [ExpenseCategory.FOOD]: <Utensils size={14} color="#25C47A" />,
  [ExpenseCategory.ACCOMMODATION]: <Bed size={14} color="#3D83B9" />,
  [ExpenseCategory.TOLL]: <Car size={14} color="#FF9D24" />,
  [ExpenseCategory.PARKING]: <Car size={14} color="#6DB3E8" />,
  [ExpenseCategory.TICKETS]: <Ticket size={14} color="#A0AAB8" />,
  [ExpenseCategory.OTHER]: <Receipt size={14} color="#A0AAB8" />,
};

const CATEGORY_COLORS: Record<string, string> = {
  [ExpenseCategory.FUEL]: '#FF8A00',
  [ExpenseCategory.FOOD]: '#25C47A',
  [ExpenseCategory.ACCOMMODATION]: '#3D83B9',
  [ExpenseCategory.TOLL]: '#FF9D24',
  [ExpenseCategory.PARKING]: '#6DB3E8',
  [ExpenseCategory.TICKETS]: '#A0AAB8',
  [ExpenseCategory.OTHER]: '#707D8F',
};

export function ExpensesPage({ selectedTripId, onSelectTrip }: ExpensesPageProps) {
  const { user } = useAuth();
  const [trips, setTrips] = useState<ITrip[]>([]);
  const [activeTrip, setActiveTrip] = useState<ITrip | null>(null);
  const [expenses, setExpenses] = useState<IExpense[]>([]);
  const [summary, setSummary] = useState<IExpenseSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const [showAddModal, setShowAddModal] = useState(false);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>(ExpenseCategory.FUEL);
  const [selectedSplits, setSelectedSplits] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [ledgerCategory, setLedgerCategory] = useState<'ALL' | ExpenseCategory>('ALL');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [tripBudget, setTripBudget] = useState<number>(20000);

  // Load persisted per-trip budget (smart default from distance & crew size)
  useEffect(() => {
    if (!activeTrip) return;
    const key = `packleader_trip_budget_${activeTrip.id}`;
    const saved = localStorage.getItem(key);
    if (saved && Number(saved) > 0) {
      setTripBudget(Number(saved));
    } else {
      const distKm = activeTrip.routeSummary?.distanceKm || 600;
      const crew = Math.max(activeTrip.members?.length || 1, activeTrip.plannedMemberCount || 1);
      const days = Math.max(1, Math.ceil(distKm / 450));
      const est = Math.round((distKm / (activeTrip.vehicleType === 'car' ? 14 : 35)) * 105 + crew * days * 1200 + 2000);
      setTripBudget(Math.ceil(est / 500) * 500);
    }
  }, [activeTrip?.id]);

  const handleBudgetChange = (val: string) => {
    const num = Math.max(0, Number(val) || 0);
    setTripBudget(num);
    if (activeTrip) {
      localStorage.setItem(`packleader_trip_budget_${activeTrip.id}`, String(num));
    }
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCopyShareSummary = () => {
    const lines = [
      `Pack Leader Expense Summary — ${activeTrip?.name || 'Trip'}`,
      `Total: ${currSymbol}${totalCost.toLocaleString('en-IN')}`,
      `Fair Share / Person: ${currSymbol}${perPersonShare.toLocaleString('en-IN')}`,
      ...(summary?.settlements || []).map(
        (s) => `${s.fromName || s.from} pays ${s.toName || s.to}: ${currSymbol}${s.amount.toFixed(0)}`
      ),
    ];
    navigator.clipboard.writeText(lines.join('\n')).catch(() => {});
    setCopiedSummary(true);
    window.setTimeout(() => setCopiedSummary(false), 2000);
  };

  // Shift ambient background orbs to a radiant finance/ledger palette while on Expenses
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--ambient-1', '#25C47A');
    root.style.setProperty('--ambient-2', '#173D32');
    root.style.setProperty('--ambient-3', '#F59E0B');
    return () => {
      root.style.setProperty('--ambient-1', '#FF8A00');
      root.style.setProperty('--ambient-2', '#347D65');
      root.style.setProperty('--ambient-3', '#3D83B9');
    };
  }, []);

  useEffect(() => {
    fetchMyTrips()
      .then((list) => {
        setTrips(list);
        if (selectedTripId) {
          const found = list.find((t) => t.id === selectedTripId);
          if (found) {
            setActiveTrip(found);
            return;
          }
        }
        if (list.length > 0) {
          setActiveTrip(list[0]);
        } else {
          setActiveTrip(null);
          setLoading(false);
        }
      })
      .catch(() => {
        setActiveTrip(null);
        setLoading(false);
      });
  }, [selectedTripId]);

  const loadExpenses = useCallback(async () => {
    if (!activeTrip) {
      setExpenses([]);
      setSummary(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [expList, expSummary] = await Promise.all([
        fetchTripExpenses(activeTrip.id),
        fetchTripExpenseSummary(activeTrip.id),
      ]);
      setExpenses(expList);
      setSummary(expSummary);
    } catch (err) {
      console.warn('Failed to load expenses:', err);
    } finally {
      setLoading(false);
    }
  }, [activeTrip]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const currSymbol = summary?.currency === 'USD' && expenses[0]?.currency === 'USD' ? '$' : '₹';

  const memberCategoryMatrix = React.useMemo(() => {
    const map = new Map<string, { name: string; byCat: Record<string, number>; totalPaid: number }>();

    (activeTrip?.members || []).forEach((m) => {
      map.set(m.userId, { name: m.name, byCat: {}, totalPaid: 0 });
    });

    expenses.forEach((exp) => {
      const existing = map.get(exp.paidBy) || {
        name: exp.paidByName || 'Member',
        byCat: {},
        totalPaid: 0,
      };
      existing.byCat[exp.category] = (existing.byCat[exp.category] || 0) + exp.amount;
      existing.totalPaid += exp.amount;
      map.set(exp.paidBy, existing);
    });

    return Array.from(map.entries()).map(([userId, data]) => ({ userId, ...data }));
  }, [expenses, activeTrip]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrip || !user) return;

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setError('Please provide a valid expense amount');
      return;
    }

    const participants = selectedSplits.length > 0 ? selectedSplits : [user.id];
    setError('');
    setSaving(true);
    try {
      await createExpense({
        tripId: activeTrip.id,
        description: description.trim(),
        amount: parsedAmount,
        currency: 'INR',
        category,
        date: new Date().toISOString(),
        participantIds: participants,
      });

      setShowAddModal(false);
      setDescription('');
      setAmount('');
      setSelectedSplits([]);
      await loadExpenses();
    } catch (err: any) {
      setError(extractApiErrorMessage(err, 'Failed to record expense'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExpense = async (expenseId: string) => {
    if (!confirm('Delete this expense from the ledger?')) return;
    setActionError('');
    try {
      await deleteExpense(expenseId);
      await loadExpenses();
    } catch (err: any) {
      setActionError(extractApiErrorMessage(err, 'Failed to delete expense'));
    }
  };

  const handleExportCsv = () => {
    if (!expenses.length) return;
    const header = ['Date', 'Description', 'Category', 'Paid By', 'Amount', 'Currency'];
    const rows = expenses.map((e) => [
      new Date(e.createdAt || e.date || '').toLocaleDateString(),
      `"${(e.description || '').replace(/"/g, '""')}"`,
      EXPENSE_CATEGORY_LABELS[e.category] || e.category,
      `"${(e.paidByName || '').replace(/"/g, '""')}"`,
      String(e.amount),
      e.currency || 'INR',
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(activeTrip?.name || 'packleader-ledger').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredExpenses = React.useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return expenses.filter((item) => {
      const catOk = ledgerCategory === 'ALL' || item.category === ledgerCategory;
      const qOk =
        !q ||
        (item.description || '').toLowerCase().includes(q) ||
        (item.paidByName || '').toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [expenses, ledgerCategory, ledgerSearch]);

  const openModalWithAllMembers = () => {
    if (activeTrip && activeTrip.members) {
      setSelectedSplits(activeTrip.members.map((m) => m.userId));
    }
    setShowAddModal(true);
  };

  const toggleSplitMember = (id: string) => {
    if (selectedSplits.includes(id)) {
      if (selectedSplits.length > 1) {
        setSelectedSplits(selectedSplits.filter((mId) => mId !== id));
      }
    } else {
      setSelectedSplits([...selectedSplits, id]);
    }
  };

  const totalCost = summary?.totalTripCost || 0;
  const userBalance = summary?.memberBalances?.find((b) => b.userId === user?.id)?.netBalance || 0;
  const perPersonShare = summary?.memberBalances?.length
    ? Math.round(totalCost / summary.memberBalances.length)
    : 0;
  const maxPaid = Math.max(1, ...memberCategoryMatrix.map((m) => m.totalPaid));

  const myPayables = React.useMemo(
    () => (summary?.settlements || []).filter((s) => s.from === user?.id),
    [summary, user?.id]
  );
  const myReceivables = React.useMemo(
    () => (summary?.settlements || []).filter((s) => s.to === user?.id),
    [summary, user?.id]
  );
  const totalIPay = myPayables.reduce((acc, s) => acc + s.amount, 0);
  const totalIGet = myReceivables.reduce((acc, s) => acc + s.amount, 0);

  // Expected remaining expenses forecast to finish the trip (only when a trip is selected)
  const budgetForecast = React.useMemo(() => {
    if (!activeTrip) {
      return {
        items: [],
        expectedRemaining: 0,
        moneyLeftNow: 0,
        projectedBalance: 0,
        spentPct: 0,
        remainingPct: 0,
      };
    }
    const distKm = activeTrip.routeSummary?.distanceKm || 0;
    const crew = Math.max(activeTrip.members?.length || 1, activeTrip.plannedMemberCount || 1);
    const days = distKm > 0 ? Math.max(1, Math.ceil(distKm / 450)) : 1;
    const nightHalts = Math.max(
      0,
      (activeTrip.halts || []).filter((h) => h.type === 'night_halt').length || Math.max(0, days - 1)
    );

    const spentByCat = summary?.categoryBreakdown || {};
    const spentFuel = Number(spentByCat[ExpenseCategory.FUEL] || 0);
    const spentFood = Number(spentByCat[ExpenseCategory.FOOD] || 0);
    const spentStay = Number(spentByCat[ExpenseCategory.ACCOMMODATION] || 0);
    const spentOther =
      Number(spentByCat[ExpenseCategory.TOLL] || 0) +
      Number(spentByCat[ExpenseCategory.PARKING] || 0) +
      Number(spentByCat[ExpenseCategory.TICKETS] || 0) +
      Number(spentByCat[ExpenseCategory.OTHER] || 0);

    const estFuelTotal = distKm > 0 ? Math.round((distKm / (activeTrip.vehicleType === 'car' ? 14 : 35)) * 105 * Math.max(1, activeTrip.vehicleType === 'car' ? 1 : crew)) : 0;
    const estFoodTotal = crew * days * 650;
    const estStayTotal = crew * nightHalts * 950;
    const estOtherTotal = distKm > 0 ? Math.round(distKm * 1.4 + 600) : 0;

    const items = [
      { label: 'Fuel', estimated: estFuelTotal, spent: spentFuel, remaining: Math.max(0, estFuelTotal - spentFuel), color: '#FF8A00' },
      { label: 'Food & Meals', estimated: estFoodTotal, spent: spentFood, remaining: Math.max(0, estFoodTotal - spentFood), color: '#25C47A' },
      { label: 'Night Halts / Stay', estimated: estStayTotal, spent: spentStay, remaining: Math.max(0, estStayTotal - spentStay), color: '#3D83B9' },
      { label: 'Tolls & Misc Buffer', estimated: estOtherTotal, spent: spentOther, remaining: Math.max(0, estOtherTotal - spentOther), color: '#F59E0B' },
    ];

    const expectedRemaining = items.reduce((sum, i) => sum + i.remaining, 0);
    const moneyLeftNow = tripBudget - totalCost;
    const projectedBalance = tripBudget - totalCost - expectedRemaining;
    const spentPct = tripBudget > 0 ? Math.min(100, Math.round((totalCost / tripBudget) * 100)) : 0;
    const remainingPct = tripBudget > 0 ? Math.min(100 - spentPct, Math.round((expectedRemaining / tripBudget) * 100)) : 0;

    return { items, expectedRemaining, moneyLeftNow, projectedBalance, spentPct, remainingPct };
  }, [activeTrip, summary, tripBudget, totalCost]);

  return (
    <div className="pl-page-wrap">
      {/* Frosted Radiant Ledger Header */}
      <div
        className="card"
        style={{
          marginBottom: 20,
          padding: '22px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          className="pl-auth-blob"
          style={{
            width: 280,
            height: 280,
            top: -120,
            right: -60,
            opacity: 0.25,
            background: 'radial-gradient(circle, #25C47A 0%, transparent 72%)',
          }}
        />
        <div
          className="pl-auth-blob"
          style={{
            width: 240,
            height: 240,
            bottom: -120,
            left: -40,
            opacity: 0.22,
            background: 'radial-gradient(circle, #F59E0B 0%, transparent 72%)',
          }}
        />
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--success)', letterSpacing: '0.07em', marginBottom: 4 }}>
            TRIP EXPENSE LEDGER &amp; SETTLEMENT CALCULATOR
          </div>
          <h1 style={{ fontSize: 25, fontWeight: 800 }}>Trip Cost Breakdown &amp; Settlements</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 13.5, marginTop: 3 }}>
            Member spending across categories, fair-share tracking, and minimal final settlements.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', position: 'relative', zIndex: 1 }}>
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
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <button onClick={handleExportCsv} disabled={!expenses.length} className="btn btn-secondary">
            <Download size={14} /> Export CSV
          </button>

          <button onClick={openModalWithAllMembers} disabled={!activeTrip} className="btn btn-primary">
            <Plus size={15} /> Add Expense
          </button>
        </div>
      </div>

      {actionError && (
        <div style={{ background: 'var(--danger-tint)', border: '1px solid rgba(240,68,68,0.35)', color: 'var(--danger)', fontWeight: 600, padding: '10px 14px', borderRadius: 10, fontSize: 13, marginBottom: 16 }}>
          {actionError}
        </div>
      )}

      {!activeTrip ? (
        <div className="card" style={{ padding: '48px 28px', textAlign: 'center' }}>
          <Receipt size={38} color="var(--text-muted)" style={{ margin: '0 auto 12px' }} />
          <h2 style={{ fontSize: 18, fontWeight: 800, marginBottom: 6 }}>No trip selected yet</h2>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', maxWidth: 460, margin: '0 auto' }}>
            Create a new trip or join a ride group first — once a trip is selected, your live expenditure, budget forecast, category charts, and settlements will appear here.
          </p>
        </div>
      ) : (
        <>
      {/* KPI Strip with Quick Actions */}
      <div className="pl-four-col" style={{ marginBottom: 22 }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)' }}>TOTAL EXPENDITURE</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--orange-primary)', marginTop: 6, fontFamily: 'var(--font-mono)' }}>
              {currSymbol}{totalCost.toLocaleString('en-IN')}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
              {expenses.length} recorded transactions
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button onClick={openModalWithAllMembers} disabled={!activeTrip} className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 11 }}>
              <Plus size={12} /> Add
            </button>
            <button onClick={handleExportCsv} disabled={!expenses.length} className="btn btn-secondary" style={{ padding: '5px 10px', fontSize: 11 }}>
              <Download size={12} /> CSV
            </button>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)' }}>YOUR NET BALANCE</div>
            <div style={{
              fontSize: 28, fontWeight: 800, marginTop: 6, fontFamily: 'var(--font-mono)',
              color: userBalance > 0 ? 'var(--success)' : userBalance < 0 ? 'var(--danger)' : 'var(--text-primary)',
            }}>
              {userBalance > 0 ? `+${currSymbol}${userBalance.toFixed(0)}` : userBalance < 0 ? `-${currSymbol}${Math.abs(userBalance).toFixed(0)}` : `${currSymbol}0`}
            </div>
            <div style={{ fontSize: 11.5, color: userBalance > 0 ? 'var(--success)' : userBalance < 0 ? 'var(--danger)' : 'var(--text-muted)', marginTop: 4, fontWeight: 600 }}>
              {userBalance > 0 ? 'Owed to you by group' : userBalance < 0 ? 'Outstanding balance owed' : 'Settled'}
            </div>
          </div>
          <button onClick={() => scrollToSection('pl-member-matrix')} className="btn btn-secondary" style={{ padding: '5px 10px', fontSize: 11, width: 'fit-content' }}>
            View Matrix →
          </button>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)' }}>FAIR SHARE / PERSON</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#6DB3E8', marginTop: 6, fontFamily: 'var(--font-mono)' }}>
              {currSymbol}{perPersonShare.toLocaleString('en-IN')}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
              Across {summary?.memberBalances?.length || 1} participants
            </div>
          </div>
          <button onClick={handleCopyShareSummary} className="btn btn-secondary" style={{ padding: '5px 10px', fontSize: 11, width: 'fit-content' }}>
            {copiedSummary ? 'Copied ✓' : 'Copy Summary'}
          </button>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)' }}>PENDING TRANSFERS</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--text-primary)', marginTop: 6, fontFamily: 'var(--font-mono)' }}>
              {summary?.settlements?.length || 0}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
              Minimum required settlements
            </div>
          </div>
          <button
            onClick={() => scrollToSection(summary?.settlements?.length ? 'pl-settlements' : 'pl-ledger-list')}
            className="btn btn-secondary"
            style={{ padding: '5px 10px', fontSize: 11, width: 'fit-content' }}
          >
            {summary?.settlements?.length ? 'Settle Up →' : 'View Ledger →'}
          </button>
        </div>
      </div>

      {/* Trip Budget & Expected Remaining Expenses Forecast */}
      <div className="card" style={{ marginBottom: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap', marginBottom: 14 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--primary)', letterSpacing: '0.06em' }}>
              BUDGET &amp; COMPLETION FORECAST
            </div>
            <h2 style={{ fontSize: 16.5, fontWeight: 700, marginTop: 2 }}>
              Money Left &amp; Expected Expenses to Finish Trip
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <label htmlFor="trip-budget-input" style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
              Trip Budget ({currSymbol})
            </label>
            <input
              id="trip-budget-input"
              type="number"
              min="0"
              step="500"
              className="input"
              value={tripBudget}
              onChange={(e) => handleBudgetChange(e.target.value)}
              style={{ width: 130, fontFamily: 'var(--font-mono)', fontWeight: 700, padding: '6px 10px' }}
            />
          </div>
        </div>

        {/* 3 Forecast KPIs */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 14 }}>
          <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 600 }}>MONEY LEFT NOW</div>
            <div style={{ fontSize: 22, fontWeight: 800, fontFamily: 'var(--font-mono)', color: budgetForecast.moneyLeftNow >= 0 ? 'var(--success)' : 'var(--danger)', marginTop: 3 }}>
              {budgetForecast.moneyLeftNow >= 0 ? `${currSymbol}${budgetForecast.moneyLeftNow.toLocaleString('en-IN')}` : `-${currSymbol}${Math.abs(budgetForecast.moneyLeftNow).toLocaleString('en-IN')}`}
            </div>
          </div>

          <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 600 }}>EXPECTED REMAINING</div>
            <div style={{ fontSize: 22, fontWeight: 800, fontFamily: 'var(--font-mono)', color: '#FF8A00', marginTop: 3 }}>
              {currSymbol}{budgetForecast.expectedRemaining.toLocaleString('en-IN')}
            </div>
          </div>

          <div style={{ padding: '12px 14px', borderRadius: 10, background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 600 }}>
              {budgetForecast.projectedBalance >= 0 ? 'PROJECTED SURPLUS' : 'PROJECTED SHORTFALL'}
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, fontFamily: 'var(--font-mono)', color: budgetForecast.projectedBalance >= 0 ? 'var(--success)' : 'var(--danger)', marginTop: 3 }}>
              {budgetForecast.projectedBalance >= 0 ? `+${currSymbol}${budgetForecast.projectedBalance.toLocaleString('en-IN')}` : `-${currSymbol}${Math.abs(budgetForecast.projectedBalance).toLocaleString('en-IN')}`}
            </div>
          </div>
        </div>

        {/* Stacked Budget Bar + Visual Utilization Gauge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap', marginBottom: 14 }}>
          {(() => {
            const totalPct = tripBudget > 0 ? Math.min(100, Math.round(((totalCost + budgetForecast.expectedRemaining) / tripBudget) * 100)) : 0;
            const r = 40;
            const semiCirc = Math.PI * r;
            const spentArc = (budgetForecast.spentPct / 100) * semiCirc;
            const gaugeColor = budgetForecast.projectedBalance >= 0 ? '#25C47A' : '#F04444';
            return (
              <svg width="108" height="64" viewBox="0 0 108 64" aria-label="Budget utilization gauge" style={{ flexShrink: 0 }}>
                <path d="M 14 54 A 40 40 0 0 1 94 54" fill="none" stroke="var(--bg-main)" strokeWidth="10" strokeLinecap="round" />
                <path
                  d="M 14 54 A 40 40 0 0 1 94 54"
                  fill="none"
                  stroke="rgba(255, 138, 0, 0.45)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={`${(totalPct / 100) * semiCirc} ${semiCirc}`}
                />
                <path
                  d="M 14 54 A 40 40 0 0 1 94 54"
                  fill="none"
                  stroke={gaugeColor}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={`${spentArc} ${semiCirc}`}
                />
                <text x="54" y="49" textAnchor="middle" fill="var(--text-primary)" fontSize="14" fontWeight="800" fontFamily="var(--font-mono)">
                  {budgetForecast.spentPct}%
                </text>
                <text x="54" y="61" textAnchor="middle" fill="var(--text-muted)" fontSize="8.5" fontWeight="600">
                  USED
                </text>
              </svg>
            );
          })()}

          <div style={{ flex: 1, minWidth: 200 }}>
            <div style={{ height: 9, borderRadius: 999, background: 'var(--bg-main)', overflow: 'hidden', display: 'flex', marginBottom: 6 }}>
              <div style={{ width: `${budgetForecast.spentPct}%`, background: 'var(--primary)', transition: 'width 0.35s ease' }} />
              <div style={{ width: `${budgetForecast.remainingPct}%`, background: 'rgba(255, 138, 0, 0.55)', transition: 'width 0.35s ease' }} />
            </div>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 11.5, color: 'var(--text-secondary)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: 2, background: 'var(--primary)' }} /> Spent ({budgetForecast.spentPct}%)
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: 2, background: 'rgba(255, 138, 0, 0.55)' }} /> Expected Remaining ({budgetForecast.remainingPct}%)
              </span>
            </div>
          </div>
        </div>

        {/* Expected Breakdown Pills */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
          {budgetForecast.items.map((item) => (
            <div key={item.label} style={{ padding: '10px 12px', borderRadius: 9, background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600 }}>
                <span>{item.label}</span>
                <span style={{ fontFamily: 'var(--font-mono)', color: item.color }}>
                  {currSymbol}{item.remaining.toLocaleString('en-IN')} left
                </span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3, fontFamily: 'var(--font-mono)' }}>
                Est. {currSymbol}{item.estimated.toLocaleString('en-IN')} • Spent {currSymbol}{item.spent.toLocaleString('en-IN')}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Visual Charts Row */}
      <div className="pl-two-col" style={{ marginBottom: 22 }}>
        {/* Category Distribution Donut Chart */}
        <div className="card">
          <h2 style={{ fontSize: 15.5, fontWeight: 700, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
            <PieChart size={16} color="#FF8A00" />
            <span>Spending by Category</span>
          </h2>

          {summary?.categoryBreakdown && Object.keys(summary.categoryBreakdown).length > 0 ? (
            (() => {
              const entries = Object.entries(summary.categoryBreakdown)
                .map(([cat, val]) => ({ cat, val: Number(val) }))
                .filter((e) => e.val > 0)
                .sort((a, b) => b.val - a.val);
              const radius = 56;
              const circumference = 2 * Math.PI * radius;
              let cumulativePct = 0;

              return (
                <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
                  <svg width="148" height="148" viewBox="0 0 148 148" aria-label="Category spending donut chart" style={{ flexShrink: 0 }}>
                    <circle cx="74" cy="74" r={radius} fill="none" stroke="var(--bg-main)" strokeWidth="18" />
                    {entries.map((entry) => {
                      const pct = totalCost > 0 ? entry.val / totalCost : 0;
                      const strokeLen = pct * circumference;
                      const offset = -cumulativePct * circumference;
                      cumulativePct += pct;
                      return (
                        <circle
                          key={entry.cat}
                          cx="74"
                          cy="74"
                          r={radius}
                          fill="none"
                          stroke={CATEGORY_COLORS[entry.cat] || '#FF8A00'}
                          strokeWidth="18"
                          strokeDasharray={`${strokeLen} ${circumference}`}
                          strokeDashoffset={offset}
                          transform="rotate(-90 74 74)"
                        />
                      );
                    })}
                    <text x="74" y="70" textAnchor="middle" fill="var(--text-primary)" fontSize="14" fontWeight="800" fontFamily="var(--font-mono)">
                      {currSymbol}{totalCost.toLocaleString('en-IN')}
                    </text>
                    <text x="74" y="86" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontWeight="600">
                      TOTAL
                    </text>
                  </svg>

                  <div style={{ flex: 1, minWidth: 180, display: 'flex', flexDirection: 'column', gap: 9 }}>
                    {entries.map((entry) => {
                      const pct = totalCost > 0 ? Math.round((entry.val / totalCost) * 100) : 0;
                      const color = CATEGORY_COLORS[entry.cat] || '#FF8A00';
                      return (
                        <div key={entry.cat} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 600 }}>
                            <span style={{ width: 10, height: 10, borderRadius: '50%', background: color, flexShrink: 0 }} />
                            {EXPENSE_CATEGORY_LABELS[entry.cat as ExpenseCategory] || entry.cat}
                          </span>
                          <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                            {currSymbol}{entry.val.toLocaleString('en-IN')}{' '}
                            <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>({pct}%)</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()
          ) : (
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Add expenses to visualize category breakdown.</p>
          )}
        </div>

        {/* Member Contribution Bars */}
        <div className="card">
          <h2 style={{ fontSize: 15.5, fontWeight: 700, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
            <BarChart3 size={16} color="#3D83B9" />
            <span>Member Contribution Comparison</span>
          </h2>

          {memberCategoryMatrix.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {memberCategoryMatrix.map((m) => {
                const pct = Math.round((m.totalPaid / maxPaid) * 100);
                const net = summary?.memberBalances?.find((b) => b.userId === m.userId)?.netBalance ?? 0;
                return (
                  <div key={m.userId}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 5 }}>
                      <span style={{ fontWeight: 600 }}>{m.name}</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                        {currSymbol}{m.totalPaid.toLocaleString('en-IN')}{' '}
                        <span style={{ color: net >= 0 ? 'var(--success)' : 'var(--danger)', fontSize: 11 }}>
                          ({net >= 0 ? `+${currSymbol}${net.toFixed(0)}` : `-${currSymbol}${Math.abs(net).toFixed(0)}`})
                        </span>
                      </span>
                    </div>
                    <div style={{ height: 7, borderRadius: 999, background: 'var(--bg-main)', overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: net >= 0 ? '#25C47A' : '#3D83B9', borderRadius: 999 }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>No participant contributions recorded yet.</p>
          )}
        </div>
      </div>

      {/* Member × Category Spending Matrix */}
      <div id="pl-member-matrix" className="card" style={{ marginBottom: 22 }}>
        <h2 style={{ fontSize: 16.5, fontWeight: 700, marginBottom: 4 }}>
          Member-Wise Category Matrix
        </h2>
        <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 14 }}>
          Detailed breakdown of how much each participant spent across every trip expense category.
        </p>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)', fontSize: 11.5, fontWeight: 700 }}>
                <th style={{ padding: '11px 12px' }}>MEMBER</th>
                <th style={{ padding: '11px 12px' }}>FUEL</th>
                <th style={{ padding: '11px 12px' }}>FOOD</th>
                <th style={{ padding: '11px 12px' }}>STAY / HALT</th>
                <th style={{ padding: '11px 12px' }}>TOLLS</th>
                <th style={{ padding: '11px 12px' }}>OTHER</th>
                <th style={{ padding: '11px 12px' }}>TOTAL PAID</th>
                <th style={{ padding: '11px 12px' }}>NET BALANCE</th>
              </tr>
            </thead>
            <tbody>
              {memberCategoryMatrix.map((row) => {
                const net = summary?.memberBalances?.find((b) => b.userId === row.userId)?.netBalance ?? 0;
                const otherTotal =
                  (row.byCat[ExpenseCategory.OTHER] || 0) +
                  (row.byCat[ExpenseCategory.PARKING] || 0) +
                  (row.byCat[ExpenseCategory.TICKETS] || 0);
                return (
                  <tr key={row.userId} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '12px', fontWeight: 600 }}>{row.name}</td>
                    <td style={{ padding: '12px', fontFamily: 'var(--font-mono)', color: 'var(--orange-primary)' }}>
                      {currSymbol}{(row.byCat[ExpenseCategory.FUEL] || 0).toFixed(0)}
                    </td>
                    <td style={{ padding: '12px', fontFamily: 'var(--font-mono)', color: 'var(--success)' }}>
                      {currSymbol}{(row.byCat[ExpenseCategory.FOOD] || 0).toFixed(0)}
                    </td>
                    <td style={{ padding: '12px', fontFamily: 'var(--font-mono)', color: '#6DB3E8' }}>
                      {currSymbol}{(row.byCat[ExpenseCategory.ACCOMMODATION] || 0).toFixed(0)}
                    </td>
                    <td style={{ padding: '12px', fontFamily: 'var(--font-mono)', color: 'var(--orange-secondary)' }}>
                      {currSymbol}{(row.byCat[ExpenseCategory.TOLL] || 0).toFixed(0)}
                    </td>
                    <td style={{ padding: '12px', fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
                      {currSymbol}{otherTotal.toFixed(0)}
                    </td>
                    <td style={{ padding: '12px', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                      {currSymbol}{row.totalPaid.toFixed(0)}
                    </td>
                    <td style={{
                      padding: '12px', fontFamily: 'var(--font-mono)', fontWeight: 700,
                      color: net >= 0 ? 'var(--success)' : 'var(--danger)'
                    }}>
                      {net >= 0 ? `+${currSymbol}${net.toFixed(0)}` : `-${currSymbol}${Math.abs(net).toFixed(0)}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Personal Section: My Dues (Who I Pay) vs My Receivables (Who Pays Me) */}
      <div id="pl-my-dues" className="pl-two-col" style={{ marginBottom: 22 }}>
        {/* Whom I Have To Pay */}
        <div className="card" style={{ borderColor: totalIPay > 0 ? 'rgba(240, 68, 68, 0.38)' : 'var(--border-color)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--danger)', letterSpacing: '0.05em' }}>
                MY DUE AMOUNT
              </div>
              <h2 style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>Whom I Have To Pay</h2>
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, fontFamily: 'var(--font-mono)', color: totalIPay > 0 ? 'var(--danger)' : 'var(--success)' }}>
              {currSymbol}{totalIPay.toFixed(0)}
            </div>
          </div>

          {myPayables.length === 0 ? (
            <div style={{ padding: '14px 16px', borderRadius: 10, background: 'var(--success-tint)', color: 'var(--success)', fontSize: 13, fontWeight: 600 }}>
              You owe nothing — all settled!
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {myPayables.map((s, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '11px 14px',
                    borderRadius: 10,
                    background: 'var(--danger-tint)',
                    border: '1px solid rgba(240, 68, 68, 0.25)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Pay to</div>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>{s.toName || s.to}</div>
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--danger)' }}>
                    {currSymbol}{s.amount.toFixed(0)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* From Whom I Can Get */}
        <div className="card" style={{ borderColor: totalIGet > 0 ? 'rgba(37, 196, 122, 0.42)' : 'var(--border-color)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--success)', letterSpacing: '0.05em' }}>
                MY RECEIVABLES
              </div>
              <h2 style={{ fontSize: 16, fontWeight: 700, marginTop: 2 }}>From Whom I Will Receive</h2>
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, fontFamily: 'var(--font-mono)', color: totalIGet > 0 ? 'var(--success)' : 'var(--text-secondary)' }}>
              {currSymbol}{totalIGet.toFixed(0)}
            </div>
          </div>

          {myReceivables.length === 0 ? (
            <div style={{ padding: '14px 16px', borderRadius: 10, background: 'var(--bg-secondary)', color: 'var(--text-secondary)', fontSize: 13 }}>
              No one owes you money on this trip.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {myReceivables.map((s, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: '11px 14px',
                    borderRadius: 10,
                    background: 'var(--success-tint)',
                    border: '1px solid rgba(37, 196, 122, 0.28)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Receive from</div>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>{s.fromName || s.from}</div>
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 800, fontFamily: 'var(--font-mono)', color: 'var(--success)' }}>
                    +{currSymbol}{s.amount.toFixed(0)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Separate Section: Overall Team Transaction Calculation */}
      <div id="pl-settlements" className="card" style={{ marginBottom: 22, borderColor: 'rgba(61, 131, 185, 0.35)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
          <div>
            <h2 style={{ fontSize: 16.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Users size={17} color="#3D83B9" />
              <span>Overall Team Transaction Calculation (Who Pays Whom)</span>
            </h2>
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              Simplified to the minimum number of transfers to settle every member&apos;s balance.
            </p>
          </div>
          <button onClick={handleCopyShareSummary} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: 12 }}>
            {copiedSummary ? 'Copied ✓' : 'Copy Team Summary'}
          </button>
        </div>

        {summary?.settlements && summary.settlements.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))', gap: 12 }}>
            {summary.settlements.map((s, idx) => (
              <div
                key={idx}
                style={{
                  background: 'var(--bg-secondary)', border: '1px solid var(--border-color)',
                  borderRadius: 10, padding: '14px 16px',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ fontSize: 13, color: 'var(--danger)', fontWeight: 700 }}>{s.fromName || s.from}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>pays to</div>
                  <div style={{ fontSize: 13, color: 'var(--success)', fontWeight: 700 }}>{s.toName || s.to}</div>
                </div>
                <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--orange-primary)', fontFamily: 'var(--font-mono)' }}>
                  {currSymbol}{s.amount.toFixed(0)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ padding: '16px', borderRadius: 10, background: 'var(--success-tint)', color: 'var(--success)', fontSize: 13, fontWeight: 600 }}>
            All team balances are fully settled — zero pending transfers!
          </div>
        )}
      </div>

      {/* Itemized Expenses Log */}
      <div id="pl-ledger-list" className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
          <h2 style={{ fontSize: 16.5, fontWeight: 700 }}>
            Recorded Expenses ({filteredExpenses.length})
          </h2>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', minWidth: 200 }}>
              <Search size={14} color="var(--text-muted)" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
              <input
                type="text"
                className="input"
                placeholder="Search description or payer..."
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                style={{ paddingLeft: 32, paddingTop: 6, paddingBottom: 6, fontSize: 12 }}
              />
            </div>
            <select
              className="input"
              value={ledgerCategory}
              onChange={(e) => setLedgerCategory(e.target.value as 'ALL' | ExpenseCategory)}
              style={{ width: 'auto', paddingTop: 6, paddingBottom: 6, fontSize: 12 }}
            >
              <option value="ALL">All Categories</option>
              <option value={ExpenseCategory.FUEL}>Fuel</option>
              <option value={ExpenseCategory.FOOD}>Food</option>
              <option value={ExpenseCategory.ACCOMMODATION}>Stay / Halt</option>
              <option value={ExpenseCategory.TOLL}>Tolls</option>
              <option value={ExpenseCategory.PARKING}>Parking</option>
              <option value={ExpenseCategory.TICKETS}>Tickets</option>
              <option value={ExpenseCategory.OTHER}>Other</option>
            </select>
          </div>
        </div>

        {loading ? (
          <p style={{ color: 'var(--text-secondary)' }}>Loading ledger...</p>
        ) : filteredExpenses.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--text-secondary)' }}>
            {expenses.length === 0 ? 'No expenses logged for this trip yet.' : 'No matching ledger entries.'}
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)', fontSize: 11.5, fontWeight: 700 }}>
                  <th style={{ padding: '11px 14px' }}>DESCRIPTION</th>
                  <th style={{ padding: '11px 14px' }}>CATEGORY</th>
                  <th style={{ padding: '11px 14px' }}>PAID BY</th>
                  <th style={{ padding: '11px 14px' }}>AMOUNT</th>
                  <th style={{ padding: '11px 14px' }}>DATE</th>
                  <th style={{ padding: '11px 14px', textAlign: 'right' }}>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {filteredExpenses.map((item) => (
                  <tr key={item.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '13px 14px', fontWeight: 600 }}>{item.description}</td>
                    <td style={{ padding: '13px 14px' }}>
                      <span style={{
                        display: 'inline-flex', alignItems: 'center', gap: 6,
                        padding: '3px 9px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)',
                        borderRadius: 6, color: 'var(--text-secondary)', fontSize: 12,
                      }}>
                        {CATEGORY_ICONS[item.category]} {EXPENSE_CATEGORY_LABELS[item.category] || item.category}
                      </span>
                    </td>
                    <td style={{ padding: '13px 14px', color: 'var(--text-secondary)' }}>
                      {item.paidByName || (item.paidBy === user?.id ? 'You' : 'Member')}
                    </td>
                    <td style={{ padding: '13px 14px', fontWeight: 700, color: 'var(--orange-primary)', fontFamily: 'var(--font-mono)' }}>
                      {currSymbol}{item.amount.toLocaleString('en-IN')}
                    </td>
                    <td style={{ padding: '13px 14px', color: 'var(--text-muted)', fontSize: 12 }}>
                      {new Date(item.createdAt || '').toLocaleDateString()}
                    </td>
                    <td style={{ padding: '13px 14px', textAlign: 'right' }}>
                      <button
                        onClick={() => handleDeleteExpense(item.id)}
                        style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: 4 }}
                        title="Delete expense"
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Expense Modal */}
        </>
      )}
      {showAddModal && activeTrip && (
        <div className="modal-overlay" onClick={() => setShowAddModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ fontSize: 19, fontWeight: 800, marginBottom: 4 }}>Record Trip Expense</h2>
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 18 }}>
              Log a trip cost and select participants to split equally.
            </p>

            {error && (
              <div style={{ background: 'var(--danger-tint)', border: '1px solid rgba(240,68,68,0.35)', color: 'var(--danger)', fontWeight: 600, padding: '10px 13px', borderRadius: 8, fontSize: 13, marginBottom: 14 }}>
                {error}
              </div>
            )}

            <form onSubmit={handleAddExpense} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 5 }}>
                  Description
                </label>
                <input
                  type="text" required className="input"
                  placeholder="e.g. Petrol Refill at Asansol NH19"
                  value={description} onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="pl-two-col" style={{ gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 5 }}>
                    Amount ({currSymbol})
                  </label>
                  <input
                    type="number" step="1" min="1" required className="input" placeholder="0"
                    value={amount} onChange={(e) => setAmount(e.target.value)}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 5 }}>
                    Category
                  </label>
                  <select className="input" value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)}>
                    <option value={ExpenseCategory.FUEL}>Fuel</option>
                    <option value={ExpenseCategory.FOOD}>Food & Meals</option>
                    <option value={ExpenseCategory.ACCOMMODATION}>Night Halt / Stay</option>
                    <option value={ExpenseCategory.TOLL}>Tolls</option>
                    <option value={ExpenseCategory.PARKING}>Parking</option>
                    <option value={ExpenseCategory.TICKETS}>Entry / Tickets</option>
                    <option value={ExpenseCategory.OTHER}>Other</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 7 }}>
                  Split Among ({selectedSplits.length} selected)
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                  {activeTrip.members?.map((m) => {
                    const isSelected = selectedSplits.includes(m.userId);
                    return (
                      <button
                        type="button"
                        key={m.userId}
                        onClick={() => toggleSplitMember(m.userId)}
                        style={{
                          padding: '6px 11px', borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                          border: `1px solid ${isSelected ? 'var(--orange-primary)' : 'var(--border-color)'}`,
                          background: isSelected ? 'var(--orange-tint)' : 'var(--bg-secondary)',
                          color: isSelected ? 'var(--orange-primary)' : 'var(--text-secondary)',
                        }}
                      >
                        {isSelected ? '✓ ' : '+ '} {m.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
                <button type="button" onClick={() => setShowAddModal(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn btn-primary">
                  {saving ? 'Saving...' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

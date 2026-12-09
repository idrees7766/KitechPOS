import React, { useMemo, useState } from 'react';
import { Edit3, Plus, Search, Trash2, X } from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import { useBusiness } from '../contexts/BusinessContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatDateShort, formatMoney, generateId, todayIsoDate } from '../lib/formatters';
import type { Expense, ExpenseCategory, SettlementMethod } from '../types/kitech';

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Transportation',
  'Electricity',
  'Staff Salaries',
  'Rent',
  'Maintenance',
  'Miscellaneous',
];

export function ExpensesPage() {
  const { user, profile } = useAuth();
  const { business, member, expenses, permissions } = useBusiness();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'All' | ExpenseCategory>('All');
  const [periodFilter, setPeriodFilter] = useState<'all' | 'today' | 'week' | 'month'>('all');

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Transportation');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(todayIsoDate());
  const [paymentMethod, setPaymentMethod] = useState<SettlementMethod>('Cash');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const sym = business?.currencySymbol || '₦';
  const today = todayIsoDate();
  const monthPrefix = today.slice(0, 7);

  const weekAgoIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  }, []);

  const summary = useMemo(() => {
    const daily = expenses
      .filter((e) => e.expenseDate === today)
      .reduce((s, e) => s + e.amount, 0);
    const weekly = expenses
      .filter((e) => e.expenseDate >= weekAgoIso)
      .reduce((s, e) => s + e.amount, 0);
    const monthly = expenses
      .filter((e) => (e.expenseDate || '').startsWith(monthPrefix))
      .reduce((s, e) => s + e.amount, 0);
    const total = expenses.reduce((s, e) => s + e.amount, 0);
    return { daily, weekly, monthly, total };
  }, [expenses, today, weekAgoIso, monthPrefix]);

  const categoryChartData = useMemo(
    () =>
      EXPENSE_CATEGORIES.map((cat) => ({
        category: cat,
        amount: expenses
          .filter((e) => e.category === cat)
          .reduce((s, e) => s + e.amount, 0),
      })),
    [expenses]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (catFilter !== 'All' && e.category !== catFilter) return false;
      if (periodFilter === 'today' && e.expenseDate !== today) return false;
      if (periodFilter === 'week' && e.expenseDate < weekAgoIso) return false;
      if (periodFilter === 'month' && !(e.expenseDate || '').startsWith(monthPrefix)) return false;
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        (e.description || '').toLowerCase().includes(q)
      );
    });
  }, [expenses, catFilter, periodFilter, search, today, weekAgoIso, monthPrefix]);

  const openAdd = () => {
    setEditing(null);
    setTitle('');
    setCategory('Transportation');
    setAmount('');
    setExpenseDate(todayIsoDate());
    setPaymentMethod('Cash');
    setDescription('');
    setError('');
    setShowForm(true);
  };

  const openEdit = (exp: Expense) => {
    setEditing(exp);
    setTitle(exp.title);
    setCategory(exp.category);
    setAmount(String(exp.amount));
    setExpenseDate(exp.expenseDate);
    setPaymentMethod(exp.paymentMethod);
    setDescription(exp.description || '');
    setError('');
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !user) return;
    const amt = Number(amount);
    if (!title.trim() || !Number.isFinite(amt) || amt <= 0) {
      setError('Enter an expense title and an amount greater than zero.');
      return;
    }

    setSaving(true);
    setError('');
    const now = serverTimestamp();
    const creatorName = member?.fullName || profile?.fullName || user.displayName || 'Manager';

    try {
      if (editing) {
        const path = `businesses/${business.businessId}/expenses/${editing.expenseId}`;
        await updateDoc(doc(db, path), {
          title: title.trim(),
          category,
          amount: amt,
          expenseDate,
          paymentMethod,
          description: description.trim(),
          updatedAt: now,
        });
      } else {
        const expenseId = generateId('exp');
        const path = `businesses/${business.businessId}/expenses/${expenseId}`;
        await setDoc(doc(db, path), {
          expenseId,
          businessId: business.businessId,
          title: title.trim(),
          category,
          amount: amt,
          expenseDate,
          paymentMethod,
          description: description.trim(),
          isSample: false,
          createdBy: user.uid,
          createdByName: creatorName,
          createdAt: now,
          updatedAt: now,
        });
      }
      setShowForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${business.businessId}/expenses`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (exp: Expense) => {
    if (!business) return;
    const path = `businesses/${business.businessId}/expenses/${exp.expenseId}`;
    try {
      await deleteDoc(doc(db, path));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  return (
    <div className="space-y-6">
      {/* Period Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Daily Expenses (Today)</p>
          <p className="font-mono text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {formatMoney(summary.daily, sym)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Weekly Expenses (7 Days)</p>
          <p className="font-mono text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {formatMoney(summary.weekly, sym)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Monthly Expenses</p>
          <p className="font-mono text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {formatMoney(summary.monthly, sym)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Total Recorded</p>
            <p className="font-mono text-2xl font-bold text-red-600 mt-1 tabular-nums">
              {formatMoney(summary.total, sym)}
            </p>
          </div>
          <button
            type="button"
            onClick={openAdd}
            className="mt-3 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Record Expense
          </button>
        </div>
      </div>

      {/* Category Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="font-display text-sm font-bold text-slate-900 mb-4">
          Expense Distribution by Category
        </h3>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categoryChartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={58} />
              <Tooltip
                formatter={(val: any) => formatMoney(Number(val), sym)}
                contentStyle={{ borderRadius: 8, borderColor: '#E2E8F0', fontSize: 12 }}
              />
              <Bar dataKey="amount" name="Expense" fill="#0F172A" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['all', 'All Time'],
                ['today', 'Today'],
                ['week', 'This Week'],
                ['month', 'This Month'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setPeriodFilter(k)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  periodFilter === k
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as 'All' | ExpenseCategory)}
            className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white"
          >
            <option value="All">All Categories</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search expense title or notes..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      {/* Expenses Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Expense Title</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((exp) => (
                <tr key={exp.expenseId} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 whitespace-nowrap text-slate-600 tabular-nums">
                    {formatDateShort(exp.expenseDate)}
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-900">
                    {exp.title}
                    {exp.isSample && (
                      <span className="text-[11px] font-normal text-slate-400 ml-1.5">
                        · Sample
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-slate-600">{exp.category}</td>
                  <td className="py-3 px-4 text-slate-600">{exp.paymentMethod}</td>
                  <td className="py-3 px-4 text-slate-500 max-w-[220px] truncate">
                    {exp.description || '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-red-600 tabular-nums">
                    {formatMoney(exp.amount, sym)}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(exp)}
                        className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {(permissions.canDeleteRecords || exp.isSample) && (
                        <button
                          type="button"
                          onClick={() => handleDelete(exp)}
                          className="p-1.5 text-red-600 border border-slate-200 rounded-md hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-slate-500">
                    No expenses recorded for this period.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Expense Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editing ? 'Edit Expense' : 'Record Business Expense'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Expense Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Shop Generator Fuel"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Amount ({sym}) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as SettlementMethod)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="POS Terminal">POS Terminal</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional details or vendor reference"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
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

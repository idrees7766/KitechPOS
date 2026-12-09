import React, { useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  Eye,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useBusiness } from '../contexts/BusinessContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildWhatsAppLink,
  computeEffectiveDebtStatus,
  downloadDebtStatementPdf,
  formatDateShort,
  formatDateTime,
  formatMoney,
  generateId,
} from '../lib/formatters';
import type { Customer } from '../types/kitech';

export function CustomersPage() {
  const { user } = useAuth();
  const { business, customers, sales, debts, payments, permissions } = useBusiness();

  const [search, setSearch] = useState('');
  const [balanceFilter, setBalanceFilter] = useState<'all' | 'owing' | 'cleared'>('all');

  // Add / Edit Modal
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Customer 360 View
  const [viewingCustomer, setViewingCustomer] = useState<Customer | null>(null);
  const [historyTab, setHistoryTab] = useState<'purchases' | 'debts' | 'payments'>('purchases');

  // Delete Confirm Modal
  const [confirmDelete, setConfirmDelete] = useState<Customer | null>(null);

  const sym = business?.currencySymbol || '₦';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (balanceFilter === 'owing' && c.outstandingBalance <= 0) return false;
      if (balanceFilter === 'cleared' && c.outstandingBalance > 0) return false;
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.customerCode.toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q)
      );
    });
  }, [customers, balanceFilter, search]);

  const openAdd = () => {
    setEditingCustomer(null);
    setFullName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setError('');
    setShowForm(true);
  };

  const openEdit = (c: Customer) => {
    setEditingCustomer(c);
    setFullName(c.fullName);
    setPhone(c.phone);
    setEmail(c.email || '');
    setAddress(c.address || '');
    setError('');
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !user) return;
    if (!fullName.trim() || !phone.trim()) {
      setError('Full Name and Phone Number are required.');
      return;
    }

    setSaving(true);
    setError('');
    const now = serverTimestamp();

    try {
      if (editingCustomer) {
        const path = `businesses/${business.businessId}/customers/${editingCustomer.customerId}`;
        await updateDoc(doc(db, path), {
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          address: address.trim(),
          updatedAt: now,
        });
      } else {
        const customerId = generateId('cus');
        const path = `businesses/${business.businessId}/customers/${customerId}`;
        await setDoc(doc(db, path), {
          customerId,
          businessId: business.businessId,
          customerCode: `CUS-${Math.floor(1000 + Math.random() * 9000)}`,
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          address: address.trim(),
          totalPurchases: 0,
          totalOwed: 0,
          totalPaid: 0,
          outstandingBalance: 0,
          lastPaymentDate: '',
          isSample: false,
          createdBy: user.uid,
          createdAt: now,
          updatedAt: now,
        });
      }
      setShowForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${business.businessId}/customers`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: Customer) => {
    if (!business) return;
    if (c.outstandingBalance > 0) {
      setError('Customers with outstanding debt balances cannot be deleted.');
      setConfirmDelete(null);
      return;
    }
    const path = `businesses/${business.businessId}/customers/${c.customerId}`;
    try {
      await deleteDoc(doc(db, path));
      setConfirmDelete(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const customerSales = useMemo(
    () =>
      viewingCustomer
        ? sales.filter((s) => s.customerId === viewingCustomer.customerId)
        : [],
    [sales, viewingCustomer]
  );
  const customerDebts = useMemo(
    () =>
      viewingCustomer
        ? debts.filter((d) => d.customerId === viewingCustomer.customerId)
        : [],
    [debts, viewingCustomer]
  );
  const customerPayments = useMemo(
    () =>
      viewingCustomer
        ? payments.filter((p) => p.customerId === viewingCustomer.customerId)
        : [],
    [payments, viewingCustomer]
  );

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['all', 'All Customers'],
                ['owing', 'With Balance Due'],
                ['cleared', 'Cleared'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setBalanceFilter(val)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  balanceFilter === val
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, ID..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add Customer
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Customers Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">Customer ID</th>
                <th className="py-3 px-4">Full Name</th>
                <th className="py-3 px-4">Phone</th>
                <th className="py-3 px-4">Email & Address</th>
                <th className="py-3 px-4">Registered</th>
                <th className="py-3 px-4 text-right">Total Purchases</th>
                <th className="py-3 px-4 text-right">Outstanding</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((c) => (
                <tr key={c.customerId} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono text-slate-600">{c.customerCode}</td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => {
                        setViewingCustomer(c);
                        setHistoryTab('purchases');
                      }}
                      className="font-semibold text-slate-900 hover:text-blue-700 hover:underline text-left cursor-pointer"
                    >
                      {c.fullName}
                    </button>
                    {c.isSample && (
                      <span className="text-[11px] text-slate-400 ml-1.5">· Sample</span>
                    )}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-slate-700 tabular-nums">
                    {c.phone}
                  </td>
                  <td className="py-3 px-4 text-slate-500 max-w-[220px] truncate">
                    {c.email || c.address || '—'}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-slate-500 tabular-nums">
                    {formatDateShort(c.createdAt)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-medium text-slate-900 tabular-nums">
                    {formatMoney(c.totalPurchases, sym)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                    <span className={c.outstandingBalance > 0 ? 'text-red-600' : 'text-emerald-700'}>
                      {formatMoney(c.outstandingBalance, sym)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setViewingCustomer(c);
                          setHistoryTab('purchases');
                        }}
                        className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
                        title="View Purchase & Debt History"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      {permissions.canManageInventory && (
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
                          title="Edit Customer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {permissions.canDeleteRecords && (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(c)}
                          className="p-1.5 text-red-600 border border-slate-200 rounded-md hover:bg-red-50 cursor-pointer"
                          title="Delete Customer"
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
                  <td colSpan={8} className="py-12 text-center text-sm text-slate-500">
                    No customers match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Customer Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingCustomer ? 'Edit Customer' : 'Add New Customer'}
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
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email Address (optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Residential Address (optional)
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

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
                  {saving ? 'Saving...' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer 360 History Modal */}
      {viewingCustomer && business && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl overflow-hidden my-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  {viewingCustomer.fullName}
                </h3>
                <p className="text-xs text-slate-500">
                  {viewingCustomer.customerCode} · {viewingCustomer.phone}
                  {viewingCustomer.address ? ` · ${viewingCustomer.address}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {viewingCustomer.outstandingBalance > 0 && (
                  <a
                    href={buildWhatsAppLink(
                      viewingCustomer.phone,
                      `Hello ${viewingCustomer.fullName}, reminder from ${business.name}: your total outstanding balance is ${formatMoney(
                        viewingCustomer.outstandingBalance,
                        sym
                      )}. Thank you!`
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 text-white text-xs font-medium rounded-lg hover:bg-emerald-700"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                  </a>
                )}
                {customerDebts.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadDebtStatementPdf(
                        business,
                        viewingCustomer.fullName,
                        viewingCustomer.phone,
                        customerDebts,
                        customerPayments
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-300 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-100 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Statement PDF
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewingCustomer(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs">
                <div>
                  <span className="text-slate-500 block">Total Purchases</span>
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {formatMoney(viewingCustomer.totalPurchases, sym)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Total Credit Owed</span>
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    {formatMoney(viewingCustomer.totalOwed, sym)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Total Paid</span>
                  <span className="font-mono text-sm font-bold text-emerald-700 tabular-nums">
                    {formatMoney(viewingCustomer.totalPaid, sym)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Outstanding Balance</span>
                  <span className="font-mono text-sm font-bold text-red-600 tabular-nums">
                    {formatMoney(viewingCustomer.outstandingBalance, sym)}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                {(
                  [
                    ['purchases', `Purchases (${customerSales.length})`],
                    ['debts', `Debts (${customerDebts.length})`],
                    ['payments', `Payments (${customerPayments.length})`],
                  ] as const
                ).map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setHistoryTab(tab)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                      historyTab === tab
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-lg">
                {historyTab === 'purchases' && (
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 px-3">Ref</th>
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Items</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {customerSales.map((s) => (
                        <tr key={s.saleId}>
                          <td className="py-2 px-3 font-mono">{s.transactionCode}</td>
                          <td className="py-2 px-3 tabular-nums">{formatDateTime(s.createdAt)}</td>
                          <td className="py-2 px-3 max-w-[200px] truncate">{s.itemsSummary}</td>
                          <td className="py-2 px-3">{s.paymentStatus}</td>
                          <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums">
                            {formatMoney(s.totalAmount, sym)}
                          </td>
                        </tr>
                      ))}
                      {customerSales.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-500">
                            No purchase transactions recorded.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}

                {historyTab === 'debts' && (
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 px-3">Ref</th>
                        <th className="py-2 px-3">Items</th>
                        <th className="py-2 px-3">Due</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3 text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {customerDebts.map((d) => (
                        <tr key={d.debtId}>
                          <td className="py-2 px-3 font-mono">{d.debtCode}</td>
                          <td className="py-2 px-3">{d.itemsSummary}</td>
                          <td className="py-2 px-3 tabular-nums">{formatDateShort(d.dueDate)}</td>
                          <td className="py-2 px-3">{computeEffectiveDebtStatus(d)}</td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-red-600 tabular-nums">
                            {formatMoney(d.balanceDue, sym)}
                          </td>
                        </tr>
                      ))}
                      {customerDebts.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-500">
                            No credit debt history.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}

                {historyTab === 'payments' && (
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 px-3">Ref</th>
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Method</th>
                        <th className="py-2 px-3">Notes</th>
                        <th className="py-2 px-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {customerPayments.map((p) => (
                        <tr key={p.paymentId}>
                          <td className="py-2 px-3 font-mono">{p.paymentCode}</td>
                          <td className="py-2 px-3 tabular-nums">{formatDateTime(p.createdAt)}</td>
                          <td className="py-2 px-3">{p.paymentMethod}</td>
                          <td className="py-2 px-3 text-slate-500">{p.notes || '—'}</td>
                          <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                            {formatMoney(p.amount, sym)}
                          </td>
                        </tr>
                      ))}
                      {customerPayments.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-500">
                            No payment records found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Safeguard Confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-6">
            <h3 className="font-display text-base font-bold text-slate-900">Delete Customer?</h3>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              {confirmDelete.outstandingBalance > 0
                ? `${confirmDelete.fullName} has an outstanding debt of ${formatMoney(
                    confirmDelete.outstandingBalance,
                    sym
                  )}. Clear all debts before deleting.`
                : `Are you sure you want to remove ${confirmDelete.fullName} from your customer directory?`}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              {confirmDelete.outstandingBalance <= 0 && (
                <button
                  type="button"
                  onClick={() => handleDelete(confirmDelete)}
                  className="px-3.5 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 cursor-pointer"
                >
                  Delete Customer
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  MessageCircle,
  Plus,
  Printer,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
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
  todayIsoDate,
} from '../lib/formatters';
import type { Customer, Debt, DebtStatus, SettlementMethod } from '../types/kitech';

type DebtFilter = 'All' | DebtStatus;

export function DebtManagementPage() {
  const { user, profile } = useAuth();
  const { business, member, debts, customers, payments, products } = useBusiness();

  const [filter, setFilter] = useState<DebtFilter>('All');
  const [search, setSearch] = useState('');

  // Record Payment Modal
  const [payingDebt, setPayingDebt] = useState<Debt | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<SettlementMethod>('Cash');
  const [payNotes, setPayNotes] = useState('');
  const [savingPay, setSavingPay] = useState(false);

  // Add New Credit Debt Modal
  const [showAddDebt, setShowAddDebt] = useState(false);
  const [debtCustomerId, setDebtCustomerId] = useState('');
  const [debtItemsText, setDebtItemsText] = useState('');
  const [selectedProdId, setSelectedProdId] = useState('');
  const [debtTotalInput, setDebtTotalInput] = useState('');
  const [debtPaidInput, setDebtPaidInput] = useState('0');
  const [debtDueDate, setDebtDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [debtNotes, setDebtNotes] = useState('');
  const [savingDebt, setSavingDebt] = useState(false);
  const [formError, setFormError] = useState('');

  // Customer Debt Profile / Statement Modal
  const [profileCustomerId, setProfileCustomerId] = useState<string | null>(null);

  const sym = business?.currencySymbol || '₦';

  const enrichedDebts = useMemo(
    () =>
      debts.map((d) => ({
        ...d,
        effectiveStatus: computeEffectiveDebtStatus(d),
      })),
    [debts]
  );

  const filteredDebts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedDebts.filter((d) => {
      if (filter !== 'All' && d.effectiveStatus !== filter) return false;
      if (!q) return true;
      return (
        d.customerName.toLowerCase().includes(q) ||
        d.customerPhone.toLowerCase().includes(q) ||
        d.debtCode.toLowerCase().includes(q) ||
        d.itemsSummary.toLowerCase().includes(q)
      );
    });
  }, [enrichedDebts, filter, search]);

  const summary = useMemo(() => {
    const totalOutstanding = enrichedDebts.reduce((s, d) => s + Math.max(0, d.balanceDue), 0);
    const overdueAmount = enrichedDebts
      .filter((d) => d.effectiveStatus === 'Overdue')
      .reduce((s, d) => s + Math.max(0, d.balanceDue), 0);
    const totalCollected = enrichedDebts.reduce((s, d) => s + d.amountPaid, 0);
    const activeAccounts = new Set(
      enrichedDebts.filter((d) => d.balanceDue > 0).map((d) => d.customerId)
    ).size;
    return { totalOutstanding, overdueAmount, totalCollected, activeAccounts };
  }, [enrichedDebts]);

  const customerMap = useMemo(() => {
    const m = new Map<string, Customer>();
    customers.forEach((c) => m.set(c.customerId, c));
    return m;
  }, [customers]);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !user || !payingDebt) return;
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormError('Enter a valid payment amount greater than zero.');
      return;
    }
    if (amt > payingDebt.balanceDue) {
      setFormError(`Payment cannot exceed remaining balance (${formatMoney(payingDebt.balanceDue, sym)}).`);
      return;
    }

    setSavingPay(true);
    setFormError('');
    const now = serverTimestamp();
    const today = todayIsoDate();
    const nextPaid = Math.round((payingDebt.amountPaid + amt) * 100) / 100;
    const nextBalance = Math.max(0, Math.round((payingDebt.totalAmount - nextPaid) * 100) / 100);
    const nextStatus: DebtStatus =
      nextBalance <= 0
        ? 'Paid'
        : payingDebt.dueDate < today
        ? 'Overdue'
        : 'Partially Paid';

    const recorderName = member?.fullName || profile?.fullName || user.displayName || 'Staff';
    const paymentId = generateId('pay');
    const paymentCode = `PAY-${Math.floor(1000 + Math.random() * 9000)}`;

    try {
      const batch = writeBatch(db);

      // Update Debt (never delete!)
      batch.update(doc(db, `businesses/${business.businessId}/debts`, payingDebt.debtId), {
        amountPaid: nextPaid,
        balanceDue: nextBalance,
        status: nextStatus,
        lastPaymentDate: today,
        notes: payNotes.trim() || payingDebt.notes || '',
        updatedAt: now,
      });

      // Immutable Payment Audit Log
      batch.set(doc(db, `businesses/${business.businessId}/payments`, paymentId), {
        paymentId,
        businessId: business.businessId,
        paymentCode,
        debtId: payingDebt.debtId,
        saleId: payingDebt.saleId || '',
        customerId: payingDebt.customerId,
        customerName: payingDebt.customerName,
        amount: amt,
        paymentMethod: payMethod,
        notes: payNotes.trim() || `Repayment on ${payingDebt.debtCode}`,
        recordedBy: user.uid,
        recordedByName: recorderName,
        isSample: false,
        createdAt: now,
      });

      // Update linked Sale if present
      if (payingDebt.saleId) {
        batch.update(doc(db, `businesses/${business.businessId}/sales`, payingDebt.saleId), {
          amountPaid: nextPaid,
          balanceDue: nextBalance,
          paymentStatus: nextBalance <= 0 ? 'Paid' : 'Partially Paid',
          updatedAt: now,
        });
      }

      // Update Customer totals
      const cus = customerMap.get(payingDebt.customerId);
      if (cus) {
        batch.update(doc(db, `businesses/${business.businessId}/customers`, cus.customerId), {
          totalPaid: cus.totalPaid + amt,
          outstandingBalance: Math.max(0, cus.outstandingBalance - amt),
          lastPaymentDate: today,
          updatedAt: now,
        });
      }

      // Payment Notification
      const nid = generateId('not');
      batch.set(doc(db, `businesses/${business.businessId}/notifications`, nid), {
        notificationId: nid,
        businessId: business.businessId,
        type: 'payment_received',
        title: `Payment Received: ${payingDebt.customerName}`,
        message: `Collected ${formatMoney(amt, sym)} via ${payMethod}. Remaining balance: ${formatMoney(
          nextBalance,
          sym
        )}.`,
        read: false,
        relatedId: payingDebt.debtId,
        createdBy: user.uid,
        createdAt: now,
        updatedAt: now,
      });

      await batch.commit();
      setPayingDebt(null);
      setPayAmount('');
      setPayNotes('');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `businesses/${business.businessId}/debts/${payingDebt.debtId}`);
    } finally {
      setSavingPay(false);
    }
  };

  const handleCreateCreditDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !user) return;
    setFormError('');

    const customer = customerMap.get(debtCustomerId);
    if (!customer) {
      setFormError('Please select a customer.');
      return;
    }

    const totalAmt = Number(debtTotalInput);
    const paidAmt = Math.max(0, Number(debtPaidInput) || 0);
    if (!Number.isFinite(totalAmt) || totalAmt <= 0) {
      setFormError('Total amount owed must be greater than zero.');
      return;
    }
    if (paidAmt > totalAmt) {
      setFormError('Initial amount paid cannot exceed total amount owed.');
      return;
    }
    if (!debtItemsText.trim()) {
      setFormError('Enter the products or services collected on credit.');
      return;
    }

    const balanceDue = Math.round((totalAmt - paidAmt) * 100) / 100;
    const today = todayIsoDate();
    const status: DebtStatus =
      balanceDue <= 0
        ? 'Paid'
        : debtDueDate < today
        ? 'Overdue'
        : paidAmt > 0
        ? 'Partially Paid'
        : 'Unpaid';

    const debtId = generateId('dbt');
    const debtCode = `DBT-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = serverTimestamp();
    const recorderName = member?.fullName || profile?.fullName || user.displayName || 'Staff';

    setSavingDebt(true);
    try {
      const batch = writeBatch(db);

      batch.set(doc(db, `businesses/${business.businessId}/debts`, debtId), {
        debtId,
        businessId: business.businessId,
        debtCode,
        saleId: '',
        customerId: customer.customerId,
        customerName: customer.fullName,
        customerPhone: customer.phone,
        itemsSummary: debtItemsText.trim(),
        totalAmount: totalAmt,
        amountPaid: paidAmt,
        balanceDue,
        dueDate: debtDueDate,
        status,
        notes: debtNotes.trim(),
        lastPaymentDate: paidAmt > 0 ? today : '',
        isSample: false,
        createdBy: user.uid,
        createdAt: now,
        updatedAt: now,
      });

      if (paidAmt > 0) {
        const payId = generateId('pay');
        batch.set(doc(db, `businesses/${business.businessId}/payments`, payId), {
          paymentId: payId,
          businessId: business.businessId,
          paymentCode: `PAY-${Math.floor(1000 + Math.random() * 9000)}`,
          debtId,
          saleId: '',
          customerId: customer.customerId,
          customerName: customer.fullName,
          amount: paidAmt,
          paymentMethod: 'Cash',
          notes: `Initial deposit on ${debtCode}`,
          recordedBy: user.uid,
          recordedByName: recorderName,
          isSample: false,
          createdAt: now,
        });
      }

      batch.update(doc(db, `businesses/${business.businessId}/customers`, customer.customerId), {
        totalPurchases: customer.totalPurchases + totalAmt,
        totalOwed: customer.totalOwed + totalAmt,
        totalPaid: customer.totalPaid + paidAmt,
        outstandingBalance: customer.outstandingBalance + balanceDue,
        lastPaymentDate: paidAmt > 0 ? today : customer.lastPaymentDate || '',
        updatedAt: now,
      });

      await batch.commit();
      setShowAddDebt(false);
      setDebtCustomerId('');
      setDebtItemsText('');
      setSelectedProdId('');
      setDebtTotalInput('');
      setDebtPaidInput('0');
      setDebtNotes('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `businesses/${business.businessId}/debts/${debtId}`);
    } finally {
      setSavingDebt(false);
    }
  };

  const renderStatus = (status: DebtStatus) => {
    if (status === 'Paid') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5" /> Paid
        </span>
      );
    }
    if (status === 'Overdue') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600">
          <AlertCircle className="w-3.5 h-3.5" /> Overdue
        </span>
      );
    }
    if (status === 'Partially Paid') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
          <Clock className="w-3.5 h-3.5" /> Partially Paid
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-orange-700">
        <Clock className="w-3.5 h-3.5" /> Unpaid
      </span>
    );
  };

  const profileCustomer = profileCustomerId ? customerMap.get(profileCustomerId) || null : null;
  const profileDebts = useMemo(
    () =>
      profileCustomerId
        ? enrichedDebts.filter((d) => d.customerId === profileCustomerId)
        : [],
    [enrichedDebts, profileCustomerId]
  );
  const profilePayments = useMemo(
    () =>
      profileCustomerId
        ? payments.filter((p) => p.customerId === profileCustomerId)
        : [],
    [payments, profileCustomerId]
  );

  return (
    <div className="space-y-6">
      {/* Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Outstanding Debt</p>
          <p className="font-mono text-2xl font-bold text-red-600 mt-2 tabular-nums">
            {formatMoney(summary.totalOutstanding, sym)}
          </p>
          <p className="text-xs text-slate-400 mt-1">Across {summary.activeAccounts} customer accounts</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Overdue Balances</p>
          <p className="font-mono text-2xl font-bold text-orange-700 mt-2 tabular-nums">
            {formatMoney(summary.overdueAmount, sym)}
          </p>
          <p className="text-xs text-slate-400 mt-1">Past payment due date</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Collected on Credit</p>
          <p className="font-mono text-2xl font-bold text-emerald-600 mt-2 tabular-nums">
            {formatMoney(summary.totalCollected, sym)}
          </p>
          <p className="text-xs text-slate-400 mt-1">Partial & full repayments</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Credit Ledger Action</p>
            <p className="text-xs text-slate-600 mt-1">
              Record goods collected on credit or partial payment.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setShowAddDebt(true);
            }}
            className="mt-3 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Record Credit Debt
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(['All', 'Overdue', 'Unpaid', 'Partially Paid', 'Paid'] as DebtFilter[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                filter === tab
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, phone, ref, item..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
          />
        </div>
      </div>

      {/* Debt Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">Customer & Ref</th>
                <th className="py-3 px-4">Phone</th>
                <th className="py-3 px-4">Items Purchased</th>
                <th className="py-3 px-4 text-right">Total Purchases</th>
                <th className="py-3 px-4 text-right">Amount Owed</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-right">Balance</th>
                <th className="py-3 px-4">Last Payment</th>
                <th className="py-3 px-4">Due Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredDebts.map((d) => {
                const cus = customerMap.get(d.customerId);
                const whatsappMsg = `Hello ${d.customerName}, this is a polite reminder from ${business?.name} regarding your credit balance of ${formatMoney(
                  d.balanceDue,
                  sym
                )} for "${d.itemsSummary}" (Ref: ${d.debtCode}), due on ${formatDateShort(
                  d.dueDate
                )}. Thank you for your patronage.`;

                return (
                  <tr key={d.debtId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => setProfileCustomerId(d.customerId)}
                        className="font-semibold text-slate-900 hover:text-blue-700 hover:underline text-left cursor-pointer"
                      >
                        {d.customerName}
                      </button>
                      <p className="font-mono text-[11px] text-slate-500 mt-0.5">
                        {d.debtCode}
                        {d.isSample ? ' · Sample' : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-600 tabular-nums">
                      {d.customerPhone}
                    </td>
                    <td className="py-3 px-4 max-w-[180px] truncate text-slate-700" title={d.itemsSummary}>
                      {d.itemsSummary}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                      {formatMoney(cus?.totalPurchases ?? d.totalAmount, sym)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatMoney(d.totalAmount, sym)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                      {formatMoney(d.amountPaid, sym)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-red-600">
                      {formatMoney(d.balanceDue, sym)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-500 tabular-nums">
                      {d.lastPaymentDate ? formatDateShort(d.lastPaymentDate) : 'None yet'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-600 tabular-nums">
                      {formatDateShort(d.dueDate)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {renderStatus(d.effectiveStatus)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {d.balanceDue > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setFormError('');
                              setPayingDebt(d);
                              setPayAmount(String(d.balanceDue));
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 text-white text-[11px] font-semibold rounded-md hover:bg-emerald-700 cursor-pointer"
                          >
                            <Wallet className="w-3 h-3" /> Pay
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setProfileCustomerId(d.customerId)}
                          className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
                          title="View Debt Profile & Statement"
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </button>
                        {d.balanceDue > 0 && (
                          <a
                            href={buildWhatsAppLink(d.customerPhone, whatsappMsg)}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 text-emerald-700 border border-slate-200 rounded-md hover:bg-emerald-50"
                            title="Send WhatsApp Payment Reminder"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredDebts.length === 0 && (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-sm text-slate-500">
                    No credit records match your current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Partial / Full Payment Modal */}
      {payingDebt && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Record Debt Payment
                </h3>
                <p className="text-xs text-slate-500">
                  {payingDebt.customerName} · {payingDebt.debtCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayingDebt(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="p-5 space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="text-slate-500 block">Total Owed</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatMoney(payingDebt.totalAmount, sym)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Already Paid</span>
                  <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                    {formatMoney(payingDebt.amountPaid, sym)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Remaining</span>
                  <span className="font-mono font-bold text-red-600 tabular-nums">
                    {formatMoney(payingDebt.balanceDue, sym)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Amount ({sym}) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={payingDebt.balanceDue}
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Partial payments automatically update the remaining balance without deleting this
                  record.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Payment Method
                </label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as SettlementMethod)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Cash">Cash</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="POS Terminal">POS Terminal</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Optional bank reference or note"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingDebt(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPay}
                  className="px-4 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {savingPay ? 'Recording...' : 'Confirm Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Credit Debt Modal */}
      {showAddDebt && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                Record Credit Purchase / Debt
              </h3>
              <button
                type="button"
                onClick={() => setShowAddDebt(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCreditDebt} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Select Customer *
                </label>
                <select
                  required
                  value={debtCustomerId}
                  onChange={(e) => setDebtCustomerId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Choose a registered customer...</option>
                  {customers.map((c) => (
                    <option key={c.customerId} value={c.customerId}>
                      {c.fullName} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Quick Fill from Product Catalog (optional)
                </label>
                <select
                  value={selectedProdId}
                  onChange={(e) => {
                    const pid = e.target.value;
                    setSelectedProdId(pid);
                    const prod = products.find((p) => p.productId === pid);
                    if (prod) {
                      setDebtItemsText((prev) =>
                        prev ? `${prev}, ${prod.name} x1` : `${prod.name} x1`
                      );
                      setDebtTotalInput((prev) =>
                        String((Number(prev) || 0) + prod.sellingPrice)
                      );
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Pick a product to append...</option>
                  {products.map((p) => (
                    <option key={p.productId} value={p.productId}>
                      {p.name} — {formatMoney(p.sellingPrice, sym)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Products / Services Collected on Credit *
                </label>
                <input
                  type="text"
                  required
                  value={debtItemsText}
                  onChange={(e) => setDebtItemsText(e.target.value)}
                  placeholder="e.g. Golden Harvest Rice 10kg x2, Cooking Oil x1"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Total Amount Owed ({sym}) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    step="0.01"
                    value={debtTotalInput}
                    onChange={(e) => setDebtTotalInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Amount Already Paid ({sym})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={debtPaidInput}
                    onChange={(e) => setDebtPaidInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Payment Due Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={debtDueDate}
                    onChange={(e) => setDebtDueDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Outstanding Balance
                  </label>
                  <p className="font-mono text-base font-bold text-red-600 py-1.5 tabular-nums">
                    {formatMoney(
                      Math.max(0, (Number(debtTotalInput) || 0) - (Number(debtPaidInput) || 0)),
                      sym
                    )}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={debtNotes}
                  onChange={(e) => setDebtNotes(e.target.value)}
                  placeholder="Agreement terms, guarantor, or follow-up reminder"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddDebt(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingDebt}
                  className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  {savingDebt ? 'Saving...' : 'Save Debt Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Debt Profile & Printable Statement Modal */}
      {profileCustomer && business && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl overflow-hidden my-auto">
            <div className="no-print px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Customer Debt Profile & Statement
                </h3>
                <p className="text-xs text-slate-500">
                  {profileCustomer.customerCode} · {profileCustomer.phone}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadDebtStatementPdf(
                      business,
                      profileCustomer.fullName,
                      profileCustomer.phone,
                      profileDebts,
                      profilePayments
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> PDF Statement
                </button>
                <button
                  type="button"
                  onClick={() => setProfileCustomerId(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="print-area p-6 space-y-6 max-h-[80vh] overflow-y-auto">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h4 className="font-display text-xl font-bold text-slate-900">
                    {profileCustomer.fullName}
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {profileCustomer.phone}
                    {profileCustomer.address ? ` · ${profileCustomer.address}` : ''}
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-4 text-right">
                  <div>
                    <span className="text-[11px] text-slate-500 block">Total Owed</span>
                    <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {formatMoney(profileDebts.reduce((s, d) => s + d.totalAmount, 0), sym)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Total Paid</span>
                    <span className="font-mono text-sm font-bold text-emerald-700 tabular-nums">
                      {formatMoney(profileDebts.reduce((s, d) => s + d.amountPaid, 0), sym)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Outstanding</span>
                    <span className="font-mono text-sm font-bold text-red-600 tabular-nums">
                      {formatMoney(profileDebts.reduce((s, d) => s + d.balanceDue, 0), sym)}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <h5 className="text-xs font-bold text-slate-700 mb-2">Credit Transactions</h5>
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 px-3">Ref</th>
                        <th className="py-2 px-3">Items</th>
                        <th className="py-2 px-3">Due</th>
                        <th className="py-2 px-3 text-right">Total</th>
                        <th className="py-2 px-3 text-right">Paid</th>
                        <th className="py-2 px-3 text-right">Balance</th>
                        <th className="py-2 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {profileDebts.map((d) => (
                        <tr key={d.debtId}>
                          <td className="py-2 px-3 font-mono">{d.debtCode}</td>
                          <td className="py-2 px-3">{d.itemsSummary}</td>
                          <td className="py-2 px-3 tabular-nums">{formatDateShort(d.dueDate)}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {formatMoney(d.totalAmount, sym)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-emerald-700 tabular-nums">
                            {formatMoney(d.amountPaid, sym)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-red-600 tabular-nums">
                            {formatMoney(d.balanceDue, sym)}
                          </td>
                          <td className="py-2 px-3">{renderStatus(d.effectiveStatus)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h5 className="text-xs font-bold text-slate-700 mb-2">Payment Audit History</h5>
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 px-3">Payment Ref</th>
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Method</th>
                        <th className="py-2 px-3">Recorded By</th>
                        <th className="py-2 px-3">Notes</th>
                        <th className="py-2 px-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {profilePayments.map((p) => (
                        <tr key={p.paymentId}>
                          <td className="py-2 px-3 font-mono">{p.paymentCode}</td>
                          <td className="py-2 px-3 tabular-nums">{formatDateTime(p.createdAt)}</td>
                          <td className="py-2 px-3">{p.paymentMethod}</td>
                          <td className="py-2 px-3">{p.recordedByName}</td>
                          <td className="py-2 px-3 text-slate-500">{p.notes || '—'}</td>
                          <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                            {formatMoney(p.amount, sym)}
                          </td>
                        </tr>
                      ))}
                      {profilePayments.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-4 text-center text-slate-500">
                            No payments recorded for this customer yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

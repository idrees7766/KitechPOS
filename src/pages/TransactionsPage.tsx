import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  RotateCcw,
  Search,
  XCircle,
} from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { useBusiness } from '../contexts/BusinessContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatDateTime, formatMoney, toDateObj } from '../lib/formatters';
import type { Sale, SalePaymentStatus } from '../types/kitech';
import { ReceiptModal } from '../components/ReceiptModal';

export function TransactionsPage() {
  const { business, sales, saleItems, products, permissions } = useBusiness();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | SalePaymentStatus>('All');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [refundingSale, setRefundingSale] = useState<Sale | null>(null);

  const sym = business?.currencySymbol || '₦';

  const getIso = (s: Sale) => {
    if (s.isSample) {
      const m = s.transactionCode.match(/KTP-(\d{4})(\d{2})(\d{2})-/);
      if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    }
    return toDateObj(s.createdAt).toISOString().slice(0, 10);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (statusFilter !== 'All' && s.paymentStatus !== statusFilter) return false;
      const iso = getIso(s);
      if (startDate && iso < startDate) return false;
      if (endDate && iso > endDate) return false;
      if (!q) return true;
      return (
        s.transactionCode.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.itemsSummary.toLowerCase().includes(q) ||
        s.paymentMethod.toLowerCase().includes(q)
      );
    });
  }, [sales, statusFilter, startDate, endDate, search]);

  const handleRefundSale = async (sale: Sale) => {
    if (!business) return;
    const now = serverTimestamp();
    const items = saleItems.filter((si) => si.saleId === sale.saleId);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, `businesses/${business.businessId}/sales`, sale.saleId), {
        paymentStatus: 'Refunded',
        notes: `${sale.notes ? sale.notes + ' · ' : ''}Refunded & stock restored`,
        updatedAt: now,
      });

      for (const item of items) {
        const prod = products.find((p) => p.productId === item.productId);
        if (prod) {
          batch.update(doc(db, `businesses/${business.businessId}/products`, prod.productId), {
            quantity: prod.quantity + item.quantity,
            updatedAt: now,
          });
        }
      }

      await batch.commit();
      setRefundingSale(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `businesses/${business.businessId}/sales/${sale.saleId}`);
    }
  };

  const renderStatus = (status: SalePaymentStatus) => {
    if (status === 'Paid') {
      return (
        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5" /> Paid
        </span>
      );
    }
    if (status === 'Partially Paid') {
      return (
        <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
          <Clock className="w-3.5 h-3.5" /> Partially Paid
        </span>
      );
    }
    if (status === 'Credit') {
      return (
        <span className="inline-flex items-center gap-1 font-semibold text-orange-700">
          <Clock className="w-3.5 h-3.5" /> Credit
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-red-600">
        <XCircle className="w-3.5 h-3.5" /> Refunded
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(['All', 'Paid', 'Partially Paid', 'Credit', 'Refunded'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                  statusFilter === tab
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Start date"
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="End date"
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            {(startDate || endDate) && (
              <button
                type="button"
                onClick={() => {
                  setStartDate('');
                  setEndDate('');
                }}
                className="text-xs text-blue-700 hover:underline cursor-pointer"
              >
                Reset dates
              </button>
            )}
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by transaction ID, customer name, item, or payment method..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">Transaction ID</th>
                <th className="py-3 px-4">Date & Time</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Items</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Paid</th>
                <th className="py-3 px-4 text-right">Balance</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((s) => (
                <tr key={s.saleId} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900">
                    {s.transactionCode}
                    {s.isSample && (
                      <span className="font-sans font-normal text-[11px] text-slate-400 ml-1">
                        · Sample
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-slate-500 tabular-nums">
                    {formatDateTime(s.createdAt)}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-900">{s.customerName}</td>
                  <td className="py-3 px-4 max-w-[200px] truncate text-slate-600" title={s.itemsSummary}>
                    {s.itemsSummary}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-slate-600">{s.paymentMethod}</td>
                  <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {formatMoney(s.totalAmount, sym)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-emerald-700 tabular-nums">
                    {formatMoney(s.amountPaid, sym)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-red-600 tabular-nums">
                    {formatMoney(s.balanceDue, sym)}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">{renderStatus(s.paymentStatus)}</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setSelectedSale(s)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-200 rounded-md text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Receipt
                      </button>
                      {permissions.canRefundSales && s.paymentStatus !== 'Refunded' && (
                        <button
                          type="button"
                          onClick={() => setRefundingSale(s)}
                          className="p-1.5 text-red-600 border border-slate-200 rounded-md hover:bg-red-50 cursor-pointer"
                          title="Refund & Restore Stock"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-12 text-center text-sm text-slate-500">
                    No transactions match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedSale && business && (
        <ReceiptModal
          business={business}
          sale={selectedSale}
          items={saleItems.filter((si) => si.saleId === selectedSale.saleId)}
          onClose={() => setSelectedSale(null)}
        />
      )}

      {refundingSale && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-6">
            <h3 className="font-display text-base font-bold text-slate-900">
              Refund Transaction?
            </h3>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Mark <strong>{refundingSale.transactionCode}</strong> ({formatMoney(refundingSale.totalAmount, sym)}) as Refunded and restore product stock quantities?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundingSale(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleRefundSale(refundingSale)}
                className="px-3.5 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 cursor-pointer"
              >
                Confirm Refund
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

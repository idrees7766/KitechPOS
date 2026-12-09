import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  CreditCard,
  MessageCircle,
  PackagePlus,
  Plus,
  ShoppingCart,
  UserPlus,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useBusiness } from '../contexts/BusinessContext';
import {
  buildWhatsAppLink,
  computeEffectiveDebtStatus,
  formatDateShort,
  formatMoney,
  toDateObj,
  todayIsoDate,
} from '../lib/formatters';
import type { NavSection, Sale, SaleItem } from '../types/kitech';
import { ReceiptModal } from '../components/ReceiptModal';

interface DashboardPageProps {
  onNavigate: (section: NavSection) => void;
}

function getSaleDateIso(sale: Sale): string {
  // Sample sales embed historical YYYYMMDD in transactionCode for realistic multi-day charts
  if (sale.isSample) {
    const match = sale.transactionCode.match(/KTP-(\d{4})(\d{2})(\d{2})-/);
    if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  }
  const d = toDateObj(sale.createdAt);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const {
    business,
    products,
    customers,
    sales,
    saleItems,
    debts,
    payments,
    expenses,
    permissions,
    dataMode,
  } = useBusiness();

  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const sym = business?.currencySymbol || '₦';
  const todayIso = todayIsoDate();
  const monthPrefix = todayIso.slice(0, 7);

  const activeSales = useMemo(
    () => sales.filter((s) => s.paymentStatus !== 'Refunded'),
    [sales]
  );

  const metrics = useMemo(() => {
    const salesToday = activeSales
      .filter((s) => getSaleDateIso(s) === todayIso)
      .reduce((sum, s) => sum + s.totalAmount, 0);

    const salesMonth = activeSales
      .filter((s) => getSaleDateIso(s).startsWith(monthPrefix))
      .reduce((sum, s) => sum + s.totalAmount, 0);

    const outstandingDebts = debts.reduce((sum, d) => sum + Math.max(0, d.balanceDue), 0);

    const paymentsReceived = payments.reduce((sum, p) => sum + p.amount, 0);

    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);

    const totalRevenue = activeSales.reduce((sum, s) => sum + s.totalAmount, 0);
    const activeSaleIds = new Set(activeSales.map((s) => s.saleId));
    const totalCogs = saleItems
      .filter((si) => activeSaleIds.has(si.saleId))
      .reduce((sum, si) => sum + si.costPrice * si.quantity, 0);

    const estimatedProfit = totalRevenue - totalCogs - totalExpenses;

    return {
      salesToday,
      salesMonth,
      totalProducts: products.length,
      totalCustomers: customers.length,
      outstandingDebts,
      paymentsReceived,
      totalExpenses,
      estimatedProfit,
    };
  }, [activeSales, saleItems, products.length, customers.length, debts, payments, expenses, todayIso, monthPrefix]);

  // Daily chart (last 10 days)
  const dailyChartData = useMemo(() => {
    const days: { date: string; label: string; sales: number; collected: number }[] = [];
    for (let i = 9; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate()
      ).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-NG', { month: 'short', day: 'numeric' });
      const daySales = activeSales
        .filter((s) => getSaleDateIso(s) === iso)
        .reduce((sum, s) => sum + s.totalAmount, 0);
      const dayPaid = activeSales
        .filter((s) => getSaleDateIso(s) === iso)
        .reduce((sum, s) => sum + s.amountPaid, 0);
      days.push({ date: iso, label, sales: daySales, collected: dayPaid });
    }
    return days;
  }, [activeSales]);

  // Monthly Sales vs Expenses (last 6 months)
  const monthlyChartData = useMemo(() => {
    const months: { monthKey: string; label: string; sales: number; expenses: number }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-NG', { month: 'short' });
      const mSales = activeSales
        .filter((s) => getSaleDateIso(s).startsWith(key))
        .reduce((sum, s) => sum + s.totalAmount, 0);
      const mExp = expenses
        .filter((e) => (e.expenseDate || '').startsWith(key))
        .reduce((sum, e) => sum + e.amount, 0);
      months.push({ monthKey: key, label, sales: mSales, expenses: mExp });
    }
    return months;
  }, [activeSales, expenses]);

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.quantity <= p.minStockLevel).slice(0, 6),
    [products]
  );

  const activeDebtors = useMemo(
    () =>
      debts
        .filter((d) => d.balanceDue > 0)
        .map((d) => ({ ...d, effectiveStatus: computeEffectiveDebtStatus(d) }))
        .slice(0, 6),
    [debts]
  );

  const selectedSaleItems: SaleItem[] = useMemo(() => {
    if (!selectedSale) return [];
    return saleItems.filter((si) => si.saleId === selectedSale.saleId);
  }, [selectedSale, saleItems]);

  return (
    <div className="space-y-6">
      {/* Quick Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">
            Business Overview
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Showing {dataMode === 'live' ? 'live store transactions only' : 'all active and demonstration records'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {permissions.canUsePOS && (
            <button
              type="button"
              onClick={() => onNavigate('pos')}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              New Sale
            </button>
          )}
          {permissions.canManageInventory && (
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <PackagePlus className="w-3.5 h-3.5" />
              Add Product
            </button>
          )}
          {permissions.canManageCustomers && (
            <button
              type="button"
              onClick={() => onNavigate('customers')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Add Customer
            </button>
          )}
          {permissions.canManageDebts && (
            <button
              type="button"
              onClick={() => onNavigate('debts')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Record Payment
            </button>
          )}
        </div>
      </div>

      {/* 8 Core KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Sales Today</p>
          <p className="font-mono text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {formatMoney(metrics.salesToday, sym)}
          </p>
          <p className="text-xs text-slate-400 mt-1">{formatDateShort(todayIso)}</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Sales This Month</p>
          <p className="font-mono text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {formatMoney(metrics.salesMonth, sym)}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {activeSales.length} completed orders
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Products</p>
          <p className="font-mono text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {metrics.totalProducts}
          </p>
          <p className="text-xs text-amber-700 mt-1 tabular-nums">
            {lowStockProducts.length} need restocking
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Customers</p>
          <p className="font-mono text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {metrics.totalCustomers}
          </p>
          <p className="text-xs text-slate-400 mt-1">Registered customer profiles</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Outstanding Debts</p>
          <p className="font-mono text-2xl font-bold text-red-600 mt-2 tabular-nums">
            {formatMoney(metrics.outstandingDebts, sym)}
          </p>
          <p className="text-xs text-red-600 mt-1 tabular-nums">
            {debts.filter((d) => d.balanceDue > 0).length} open credit accounts
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Payments Received</p>
          <p className="font-mono text-2xl font-bold text-emerald-600 mt-2 tabular-nums">
            {formatMoney(metrics.paymentsReceived, sym)}
          </p>
          <p className="text-xs text-emerald-700 mt-1">
            {payments.length} verified settlements
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total Expenses</p>
          <p className="font-mono text-2xl font-bold text-slate-900 mt-2 tabular-nums">
            {permissions.canManageExpenses ? formatMoney(metrics.totalExpenses, sym) : 'Restricted'}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            {permissions.canManageExpenses ? `${expenses.length} recorded entries` : 'Manager access'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Estimated Profit</p>
          <p
            className={`font-mono text-2xl font-bold mt-2 tabular-nums ${
              metrics.estimatedProfit >= 0 ? 'text-emerald-600' : 'text-red-600'
            }`}
          >
            {permissions.canViewReports ? formatMoney(metrics.estimatedProfit, sym) : 'Restricted'}
          </p>
          <p className="text-xs text-slate-400 mt-1">Revenue less cost & expenses</p>
        </div>
      </div>

      {/* Daily & Monthly Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Daily Sales Trend (Last 10 Days)
              </h3>
              <p className="text-xs text-slate-500">Total invoiced sales vs cash collected</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={58} />
                <Tooltip
                  formatter={(value: any) => formatMoney(Number(value), sym)}
                  contentStyle={{ borderRadius: 8, borderColor: '#E2E8F0', fontSize: 12 }}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  name="Sales"
                  stroke="#0F172A"
                  fill="#0F172A"
                  fillOpacity={0.08}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="collected"
                  name="Collected"
                  stroke="#16A34A"
                  fill="#16A34A"
                  fillOpacity={0.08}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Monthly Sales vs Expenses
              </h3>
              <p className="text-xs text-slate-500">6-month revenue & operating cost comparison</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={58} />
                <Tooltip
                  formatter={(value: any) => formatMoney(Number(value), sym)}
                  contentStyle={{ borderRadius: 8, borderColor: '#E2E8F0', fontSize: 12 }}
                />
                <Bar dataKey="sales" name="Sales" fill="#1E3A8A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Operational Lists: Debts + Low Stock + Recent Transactions + Recent Customers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Customers with Outstanding Debts */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Customers with Outstanding Debts
              </h3>
              <p className="text-xs text-slate-500">Track balances and send instant reminders</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('debts')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
            >
              View All <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {activeDebtors.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                No outstanding customer debts right now.
              </p>
            ) : (
              activeDebtors.map((d) => (
                <div key={d.debtId} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {d.customerName}
                      </p>
                      {d.isSample && (
                        <span className="text-[11px] text-slate-400">· Sample</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {d.effectiveStatus === 'Overdue' ? (
                        <span className="text-red-600 font-medium inline-flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" /> Overdue (Due {formatDateShort(d.dueDate)})
                        </span>
                      ) : (
                        <span>Due {formatDateShort(d.dueDate)} · {d.effectiveStatus}</span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-mono text-sm font-bold text-red-600 tabular-nums">
                      {formatMoney(d.balanceDue, sym)}
                    </span>
                    <a
                      href={buildWhatsAppLink(
                        d.customerPhone,
                        `Hello ${d.customerName}, friendly reminder from ${business?.name} regarding your outstanding balance of ${formatMoney(
                          d.balanceDue,
                          sym
                        )} (Ref: ${d.debtCode}, due ${formatDateShort(d.dueDate)}). Thank you!`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg border border-slate-200 transition-colors"
                      title="Send WhatsApp Reminder"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onNavigate('debts')}
                      className="px-2.5 py-1.5 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 cursor-pointer"
                    >
                      Collect
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Low-Stock Alerts */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Low-Stock Product Alerts
              </h3>
              <p className="text-xs text-slate-500">Items at or below minimum stock level</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
            >
              Manage Stock <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {lowStockProducts.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                All products are well stocked above minimum thresholds.
              </p>
            ) : (
              lowStockProducts.map((p) => (
                <div key={p.productId} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{p.name}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {p.category} · Min level: <span className="tabular-nums">{p.minStockLevel}</span>
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    {p.quantity <= 0 ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600">
                        <AlertCircle className="w-3.5 h-3.5" /> Out of Stock
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 tabular-nums">
                        <AlertTriangle className="w-3.5 h-3.5" /> {p.quantity} left
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">Recent Transactions</h3>
              <p className="text-xs text-slate-500">Click any sale to view or print receipt</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
            >
              All Sales <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {sales.slice(0, 6).map((s) => (
              <button
                key={s.saleId}
                type="button"
                onClick={() => setSelectedSale(s)}
                className="w-full text-left px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900">
                      {s.transactionCode}
                    </span>
                    <span className="text-xs text-slate-500 truncate">· {s.customerName}</span>
                  </div>
                  <p className="text-xs text-slate-500 truncate mt-0.5">
                    {s.paymentMethod} · {s.paymentStatus}
                  </p>
                </div>
                <span className="font-mono text-sm font-bold text-slate-900 tabular-nums shrink-0">
                  {formatMoney(s.totalAmount, sym)}
                </span>
              </button>
            ))}
            {sales.length === 0 && (
              <p className="p-6 text-center text-xs text-slate-500">
                No sales recorded yet. Start a transaction in Point of Sale.
              </p>
            )}
          </div>
        </div>

        {/* Recent Customers */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">Recent Customers</h3>
              <p className="text-xs text-slate-500">Lifetime purchases and current credit balance</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('customers')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
            >
              Directory <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {customers.slice(0, 6).map((c) => (
              <div key={c.customerId} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{c.fullName}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {c.phone} · Purchases: <span className="font-mono tabular-nums">{formatMoney(c.totalPurchases, sym)}</span>
                  </p>
                </div>
                <div className="text-right shrink-0">
                  {c.outstandingBalance > 0 ? (
                    <span className="font-mono text-xs font-semibold text-red-600 tabular-nums flex items-center gap-1">
                      <CreditCard className="w-3.5 h-3.5" />
                      {formatMoney(c.outstandingBalance, sym)} due
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-emerald-700">Cleared</span>
                  )}
                </div>
              </div>
            ))}
            {customers.length === 0 && (
              <p className="p-6 text-center text-xs text-slate-500">
                No registered customers yet.
              </p>
            )}
          </div>
        </div>
      </div>

      {selectedSale && business && (
        <ReceiptModal
          business={business}
          sale={selectedSale}
          items={selectedSaleItems}
          onClose={() => setSelectedSale(null)}
        />
      )}
    </div>
  );
}

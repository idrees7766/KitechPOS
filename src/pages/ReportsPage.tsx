import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import {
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
  computeEffectiveDebtStatus,
  exportReportToPdf,
  exportRowsToExcel,
  formatDateShort,
  formatMoney,
  toDateObj,
} from '../lib/formatters';

type ReportTab =
  | 'sales'
  | 'pnl'
  | 'inventory'
  | 'debts'
  | 'collections'
  | 'expenses'
  | 'bestsellers';

type SalesRange = 'daily' | 'weekly' | 'monthly' | 'yearly';

export function ReportsPage() {
  const { business, products, sales, saleItems, debts, payments, expenses } = useBusiness();
  const [tab, setTab] = useState<ReportTab>('sales');
  const [salesRange, setSalesRange] = useState<SalesRange>('daily');

  const sym = business?.currencySymbol || '₦';
  const bizName = business?.name || 'KitechPOS Store';
  const activeSales = useMemo(
    () => sales.filter((s) => s.paymentStatus !== 'Refunded'),
    [sales]
  );

  const getSaleDateIso = (s: (typeof activeSales)[number]) => {
    if (s.isSample) {
      const m = s.transactionCode.match(/KTP-(\d{4})(\d{2})(\d{2})-/);
      if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    }
    return toDateObj(s.createdAt).toISOString().slice(0, 10);
  };

  // Sales breakdown by range
  const salesBuckets = useMemo(() => {
    const map = new Map<string, { period: string; orders: number; revenue: number; paid: number }>();
    activeSales.forEach((s) => {
      const iso = getSaleDateIso(s);
      let key = iso;
      if (salesRange === 'monthly') key = iso.slice(0, 7);
      else if (salesRange === 'yearly') key = iso.slice(0, 4);
      else if (salesRange === 'weekly') {
        const d = new Date(iso);
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1);
        const monday = new Date(d.setDate(diff));
        key = `Week of ${monday.toISOString().slice(0, 10)}`;
      }
      const prev = map.get(key) || { period: key, orders: 0, revenue: 0, paid: 0 };
      prev.orders += 1;
      prev.revenue += s.totalAmount;
      prev.paid += s.amountPaid;
      map.set(key, prev);
    });
    return Array.from(map.values()).sort((a, b) => a.period.localeCompare(b.period));
  }, [activeSales, salesRange]);

  // Profit & Loss
  const pnl = useMemo(() => {
    const activeIds = new Set(activeSales.map((s) => s.saleId));
    const revenue = activeSales.reduce((s, x) => s + x.totalAmount, 0);
    const cogs = saleItems
      .filter((si) => activeIds.has(si.saleId))
      .reduce((s, x) => s + x.costPrice * x.quantity, 0);
    const grossProfit = revenue - cogs;
    const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
    const netProfit = grossProfit - totalExpenses;
    return { revenue, cogs, grossProfit, totalExpenses, netProfit };
  }, [activeSales, saleItems, expenses]);

  // Best-Selling Products
  const bestSellers = useMemo(() => {
    const activeIds = new Set(activeSales.map((s) => s.saleId));
    const map = new Map<
      string,
      { productId: string; name: string; units: number; revenue: number; cost: number }
    >();
    saleItems
      .filter((si) => activeIds.has(si.saleId))
      .forEach((si) => {
        const cur = map.get(si.productId) || {
          productId: si.productId,
          name: si.productName,
          units: 0,
          revenue: 0,
          cost: 0,
        };
        cur.units += si.quantity;
        cur.revenue += si.lineTotal;
        cur.cost += si.costPrice * si.quantity;
        map.set(si.productId, cur);
      });
    return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  }, [activeSales, saleItems]);

  // Payment Collection Breakdown
  const collectionSummary = useMemo(() => {
    const methods = ['Cash', 'Bank Transfer', 'POS Terminal'] as const;
    return methods.map((m) => {
      const list = payments.filter((p) => p.paymentMethod === m);
      return {
        method: m,
        count: list.length,
        total: list.reduce((s, p) => s + p.amount, 0),
      };
    });
  }, [payments]);

  const handleExportExcel = () => {
    if (tab === 'sales') {
      exportRowsToExcel(
        `KitechPOS_Sales_${salesRange}`,
        'Sales Report',
        salesBuckets.map((b) => ({
          Period: b.period,
          Orders: b.orders,
          Revenue: b.revenue,
          Collected: b.paid,
        }))
      );
    } else if (tab === 'pnl') {
      exportRowsToExcel('KitechPOS_Profit_Loss', 'Profit and Loss', [
        { Metric: 'Total Sales Revenue', Amount: pnl.revenue },
        { Metric: 'Cost of Goods Sold (COGS)', Amount: pnl.cogs },
        { Metric: 'Gross Profit', Amount: pnl.grossProfit },
        { Metric: 'Operating Expenses', Amount: pnl.totalExpenses },
        { Metric: 'Estimated Net Profit', Amount: pnl.netProfit },
      ]);
    } else if (tab === 'inventory') {
      exportRowsToExcel(
        'KitechPOS_Inventory_Report',
        'Inventory',
        products.map((p) => ({
          Product: p.name,
          Category: p.category,
          Quantity: p.quantity,
          CostPrice: p.purchasePrice,
          SellingPrice: p.sellingPrice,
          RetailValue: p.quantity * p.sellingPrice,
        }))
      );
    } else if (tab === 'debts') {
      exportRowsToExcel(
        'KitechPOS_Debt_Report',
        'Customer Debts',
        debts.map((d) => ({
          Ref: d.debtCode,
          Customer: d.customerName,
          Phone: d.customerPhone,
          TotalOwed: d.totalAmount,
          Paid: d.amountPaid,
          Balance: d.balanceDue,
          DueDate: d.dueDate,
          Status: computeEffectiveDebtStatus(d),
        }))
      );
    } else if (tab === 'collections') {
      exportRowsToExcel(
        'KitechPOS_Payment_Collection',
        'Collections',
        payments.map((p) => ({
          Ref: p.paymentCode,
          Customer: p.customerName,
          Method: p.paymentMethod,
          Amount: p.amount,
          RecordedBy: p.recordedByName,
        }))
      );
    } else if (tab === 'expenses') {
      exportRowsToExcel(
        'KitechPOS_Expenses_Report',
        'Expenses',
        expenses.map((e) => ({
          Date: e.expenseDate,
          Title: e.title,
          Category: e.category,
          Method: e.paymentMethod,
          Amount: e.amount,
        }))
      );
    } else {
      exportRowsToExcel(
        'KitechPOS_Best_Selling_Products',
        'Best Sellers',
        bestSellers.map((b) => ({
          Product: b.name,
          UnitsSold: b.units,
          Revenue: b.revenue,
          Margin: b.revenue - b.cost,
        }))
      );
    }
  };

  const handleExportPdf = () => {
    const pdfSym = sym === '₦' ? 'NGN ' : sym;
    if (tab === 'sales') {
      exportReportToPdf(
        `Sales Report (${salesRange})`,
        bizName,
        ['Period', 'Orders', 'Revenue', 'Collected'],
        salesBuckets.map((b) => [
          b.period,
          b.orders,
          `${pdfSym}${b.revenue.toLocaleString()}`,
          `${pdfSym}${b.paid.toLocaleString()}`,
        ])
      );
    } else if (tab === 'pnl') {
      exportReportToPdf(
        'Profit and Loss Report',
        bizName,
        ['Line Item', 'Amount'],
        [
          ['Total Revenue', `${pdfSym}${pnl.revenue.toLocaleString()}`],
          ['Cost of Goods Sold', `${pdfSym}${pnl.cogs.toLocaleString()}`],
          ['Gross Profit', `${pdfSym}${pnl.grossProfit.toLocaleString()}`],
          ['Operating Expenses', `${pdfSym}${pnl.totalExpenses.toLocaleString()}`],
          ['Net Profit', `${pdfSym}${pnl.netProfit.toLocaleString()}`],
        ]
      );
    } else if (tab === 'inventory') {
      exportReportToPdf(
        'Inventory Report',
        bizName,
        ['Product', 'Category', 'Qty', 'Price', 'Retail Value'],
        products.map((p) => [
          p.name,
          p.category,
          p.quantity,
          `${pdfSym}${p.sellingPrice.toLocaleString()}`,
          `${pdfSym}${(p.quantity * p.sellingPrice).toLocaleString()}`,
        ])
      );
    } else if (tab === 'debts') {
      exportReportToPdf(
        'Customer Debt Report',
        bizName,
        ['Ref', 'Customer', 'Due Date', 'Total', 'Balance', 'Status'],
        debts.map((d) => [
          d.debtCode,
          d.customerName,
          d.dueDate,
          `${pdfSym}${d.totalAmount.toLocaleString()}`,
          `${pdfSym}${d.balanceDue.toLocaleString()}`,
          computeEffectiveDebtStatus(d),
        ])
      );
    } else if (tab === 'collections') {
      exportReportToPdf(
        'Payment Collection Report',
        bizName,
        ['Method', 'Transactions', 'Total Collected'],
        collectionSummary.map((c) => [
          c.method,
          c.count,
          `${pdfSym}${c.total.toLocaleString()}`,
        ])
      );
    } else if (tab === 'expenses') {
      exportReportToPdf(
        'Expense Report',
        bizName,
        ['Date', 'Title', 'Category', 'Method', 'Amount'],
        expenses.map((e) => [
          e.expenseDate,
          e.title,
          e.category,
          e.paymentMethod,
          `${pdfSym}${e.amount.toLocaleString()}`,
        ])
      );
    } else {
      exportReportToPdf(
        'Best-Selling Products',
        bizName,
        ['Product', 'Units Sold', 'Revenue', 'Gross Margin'],
        bestSellers.map((b) => [
          b.name,
          b.units,
          `${pdfSym}${b.revenue.toLocaleString()}`,
          `${pdfSym}${(b.revenue - b.cost).toLocaleString()}`,
        ])
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(
            [
              ['sales', 'Sales'],
              ['pnl', 'Profit & Loss'],
              ['inventory', 'Inventory'],
              ['debts', 'Customer Debts'],
              ['collections', 'Collections'],
              ['expenses', 'Expenses'],
              ['bestsellers', 'Best Sellers'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                tab === id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> PDF
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 text-white text-xs font-medium rounded-lg hover:bg-emerald-700 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
          </button>
        </div>
      </div>

      {/* Report Content */}
      <div className="print-area bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        {tab === 'sales' && (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Sales Performance Report
                </h2>
                <p className="text-xs text-slate-500">
                  Daily, weekly, monthly, and yearly revenue breakdown
                </p>
              </div>
              <div className="no-print flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                {(['daily', 'weekly', 'monthly', 'yearly'] as SalesRange[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setSalesRange(r)}
                    className={`px-3 py-1 text-xs font-medium rounded-md capitalize cursor-pointer ${
                      salesRange === r
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={salesBuckets}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={58} />
                  <Tooltip formatter={(val: any) => formatMoney(Number(val), sym)} />
                  <Bar dataKey="revenue" name="Revenue" fill="#0F172A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="paid" name="Collected" fill="#16A34A" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <table className="w-full text-xs text-left border-collapse border-t border-slate-200">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 px-3">Period</th>
                  <th className="py-2.5 px-3 text-right">Orders</th>
                  <th className="py-2.5 px-3 text-right">Total Sales</th>
                  <th className="py-2.5 px-3 text-right">Collected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {salesBuckets.map((b) => (
                  <tr key={b.period}>
                    <td className="py-2.5 px-3 font-medium text-slate-900">{b.period}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">{b.orders}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                      {formatMoney(b.revenue, sym)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-700 tabular-nums">
                      {formatMoney(b.paid, sym)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {tab === 'pnl' && (
          <>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Profit & Loss Statement
              </h2>
              <p className="text-xs text-slate-500">
                Revenue, Cost of Goods Sold, Operating Expenses, and Net Margin
              </p>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg text-sm">
              <div className="flex justify-between p-4">
                <span className="font-medium text-slate-700">Total Sales Revenue (excl. refunds)</span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {formatMoney(pnl.revenue, sym)}
                </span>
              </div>
              <div className="flex justify-between p-4">
                <span className="text-slate-600">Less: Cost of Goods Sold (COGS)</span>
                <span className="font-mono text-slate-700 tabular-nums">
                  ({formatMoney(pnl.cogs, sym)})
                </span>
              </div>
              <div className="flex justify-between p-4 bg-slate-50">
                <span className="font-semibold text-slate-900">Gross Profit</span>
                <span className="font-mono font-bold text-slate-900 tabular-nums">
                  {formatMoney(pnl.grossProfit, sym)}
                </span>
              </div>
              <div className="flex justify-between p-4">
                <span className="text-slate-600">Less: Operating Expenses</span>
                <span className="font-mono text-red-600 tabular-nums">
                  ({formatMoney(pnl.totalExpenses, sym)})
                </span>
              </div>
              <div className="flex justify-between p-4 bg-slate-900 text-white rounded-b-lg">
                <span className="font-bold">Estimated Net Profit</span>
                <span className="font-mono text-base font-bold tabular-nums">
                  {formatMoney(pnl.netProfit, sym)}
                </span>
              </div>
            </div>
          </>
        )}

        {tab === 'inventory' && (
          <>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Inventory Valuation Report
              </h2>
              <p className="text-xs text-slate-500">
                Current stock quantities, cost value, and retail valuation
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 px-3">Product</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3 text-right">Stock</th>
                    <th className="py-2.5 px-3 text-right">Cost Value</th>
                    <th className="py-2.5 px-3 text-right">Retail Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {products.map((p) => (
                    <tr key={p.productId}>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{p.name}</td>
                      <td className="py-2.5 px-3 text-slate-600">{p.category}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{p.quantity}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatMoney(p.purchasePrice * p.quantity, sym)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                        {formatMoney(p.sellingPrice * p.quantity, sym)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'debts' && (
          <>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Customer Debt Report
              </h2>
              <p className="text-xs text-slate-500">
                All credit accounts, amounts paid, and overdue balances
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 px-3">Ref</th>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">Due Date</th>
                    <th className="py-2.5 px-3 text-right">Owed</th>
                    <th className="py-2.5 px-3 text-right">Paid</th>
                    <th className="py-2.5 px-3 text-right">Balance</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {debts.map((d) => (
                    <tr key={d.debtId}>
                      <td className="py-2.5 px-3 font-mono">{d.debtCode}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{d.customerName}</td>
                      <td className="py-2.5 px-3 tabular-nums">{formatDateShort(d.dueDate)}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatMoney(d.totalAmount, sym)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-700 tabular-nums">
                        {formatMoney(d.amountPaid, sym)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-red-600 tabular-nums">
                        {formatMoney(d.balanceDue, sym)}
                      </td>
                      <td className="py-2.5 px-3">{computeEffectiveDebtStatus(d)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'collections' && (
          <>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Payment Collection Report
              </h2>
              <p className="text-xs text-slate-500">
                Cash, Bank Transfer, and POS Terminal inflows
              </p>
            </div>
            <div className="grid sm:grid-cols-3 gap-4">
              {collectionSummary.map((c) => (
                <div key={c.method} className="p-4 border border-slate-200 rounded-lg bg-slate-50">
                  <p className="text-xs font-medium text-slate-500">{c.method}</p>
                  <p className="font-mono text-xl font-bold text-emerald-700 mt-1 tabular-nums">
                    {formatMoney(c.total, sym)}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                    {c.count} settlements
                  </p>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'expenses' && (
          <>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">Expense Report</h2>
              <p className="text-xs text-slate-500">Itemized operational expenditure</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Title</th>
                    <th className="py-2.5 px-3">Category</th>
                    <th className="py-2.5 px-3">Method</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expenses.map((e) => (
                    <tr key={e.expenseId}>
                      <td className="py-2.5 px-3 tabular-nums">{formatDateShort(e.expenseDate)}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{e.title}</td>
                      <td className="py-2.5 px-3 text-slate-600">{e.category}</td>
                      <td className="py-2.5 px-3 text-slate-600">{e.paymentMethod}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-red-600 tabular-nums">
                        {formatMoney(e.amount, sym)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'bestsellers' && (
          <>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Best-Selling Products Report
              </h2>
              <p className="text-xs text-slate-500">Top products ranked by revenue and volume</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 px-3">Rank</th>
                    <th className="py-2.5 px-3">Product</th>
                    <th className="py-2.5 px-3 text-right">Units Sold</th>
                    <th className="py-2.5 px-3 text-right">Revenue</th>
                    <th className="py-2.5 px-3 text-right">Gross Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bestSellers.map((b, idx) => (
                    <tr key={b.productId}>
                      <td className="py-2.5 px-3 font-mono text-slate-500">#{idx + 1}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{b.name}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{b.units}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                        {formatMoney(b.revenue, sym)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-emerald-700 tabular-nums">
                        {formatMoney(b.revenue - b.cost, sym)}
                      </td>
                    </tr>
                  ))}
                  {bestSellers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">
                        No product sales recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

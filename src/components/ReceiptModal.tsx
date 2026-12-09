import { useState } from 'react';
import { Check, Copy, Download, MessageCircle, Printer, X } from 'lucide-react';
import {
  buildWhatsAppLink,
  downloadReceiptPdf,
  formatDateTime,
  formatMoney,
} from '../lib/formatters';
import type { Business, Sale, SaleItem } from '../types/kitech';
import { KitechLogo } from './KitechLogo';

interface ReceiptModalProps {
  business: Business;
  sale: Sale;
  items: SaleItem[];
  onClose: () => void;
}

export function ReceiptModal({ business, sale, items, onClose }: ReceiptModalProps) {
  const [copied, setCopied] = useState(false);
  const sym = business.currencySymbol || '₦';

  const summaryText = [
    `*${business.name}* (KitechPOS Receipt)`,
    `Receipt: ${sale.transactionCode}`,
    `Date: ${formatDateTime(sale.createdAt)}`,
    `Customer: ${sale.customerName}`,
    `Items: ${sale.itemsSummary}`,
    `Total: ${formatMoney(sale.totalAmount, sym)}`,
    `Paid: ${formatMoney(sale.amountPaid, sym)}`,
    `Balance Due: ${formatMoney(sale.balanceDue, sym)}`,
    `Method: ${sale.paymentMethod}`,
  ].join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden my-auto">
        {/* Toolbar */}
        <div className="no-print flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <span className="text-xs font-semibold text-slate-700">Transaction Receipt</span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Printable Receipt Body */}
        <div className="print-area p-6 text-slate-900">
          <div className="flex flex-col items-center text-center border-b border-dashed border-slate-300 pb-4">
            {business.logoUrl ? (
              <img
                src={business.logoUrl}
                alt={business.name}
                referrerPolicy="no-referrer"
                className="w-12 h-12 object-contain mb-2 rounded"
              />
            ) : (
              <div className="mb-2">
                <KitechLogo compact />
              </div>
            )}
            <h3 className="font-display text-lg font-bold text-slate-900">{business.name}</h3>
            {business.address && <p className="text-xs text-slate-600 mt-0.5">{business.address}</p>}
            {business.phone && <p className="text-xs text-slate-600">Tel: {business.phone}</p>}
          </div>

          <div className="py-3.5 border-b border-dashed border-slate-300 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500">Transaction ID</span>
              <span className="font-mono font-semibold text-slate-900">{sale.transactionCode}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Date & Time</span>
              <span className="tabular-nums">{formatDateTime(sale.createdAt)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Customer</span>
              <span className="font-medium">{sale.customerName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Payment Method</span>
              <span className="font-medium">{sale.paymentMethod}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Served By</span>
              <span>{sale.cashierName}</span>
            </div>
          </div>

          <div className="py-3.5 border-b border-dashed border-slate-300">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-slate-500 border-b border-slate-200">
                  <th className="text-left pb-1.5 font-medium">Product</th>
                  <th className="text-right pb-1.5 font-medium">Qty</th>
                  <th className="text-right pb-1.5 font-medium">Price</th>
                  <th className="text-right pb-1.5 font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.length > 0 ? (
                  items.map((item) => (
                    <tr key={item.saleItemId}>
                      <td className="py-1.5 pr-2 font-medium text-slate-900">{item.productName}</td>
                      <td className="py-1.5 text-right tabular-nums">{item.quantity}</td>
                      <td className="py-1.5 text-right tabular-nums">
                        {formatMoney(item.unitPrice, sym)}
                      </td>
                      <td className="py-1.5 text-right font-semibold tabular-nums">
                        {formatMoney(item.lineTotal, sym)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="py-2 text-slate-700">
                      {sale.itemsSummary}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="py-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatMoney(sale.subtotal, sym)}</span>
            </div>
            {sale.discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span className="tabular-nums">-{formatMoney(sale.discount, sym)}</span>
              </div>
            )}
            {sale.taxAmount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>VAT / Tax</span>
                <span className="tabular-nums">{formatMoney(sale.taxAmount, sym)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-bold text-slate-900 pt-1.5 border-t border-slate-200">
              <span>Total Amount</span>
              <span className="font-mono tabular-nums">{formatMoney(sale.totalAmount, sym)}</span>
            </div>
            <div className="flex justify-between text-emerald-700 font-semibold">
              <span>Amount Paid</span>
              <span className="font-mono tabular-nums">{formatMoney(sale.amountPaid, sym)}</span>
            </div>
            <div
              className={`flex justify-between font-semibold ${
                sale.balanceDue > 0 ? 'text-red-600' : 'text-slate-600'
              }`}
            >
              <span>Balance Due</span>
              <span className="font-mono tabular-nums">{formatMoney(sale.balanceDue, sym)}</span>
            </div>
          </div>

          <p className="text-center text-[11px] text-slate-500 pt-3 border-t border-dashed border-slate-300">
            {business.receiptFooter || 'Thank you for shopping with us! Powered by KitechPOS.'}
          </p>
        </div>

        {/* Action Buttons */}
        <div className="no-print px-5 py-4 bg-slate-50 border-t border-slate-200 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
          <button
            type="button"
            onClick={() => downloadReceiptPdf(business, sale, items)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            PDF
          </button>
          {sale.customerPhone ? (
            <a
              href={buildWhatsAppLink(sale.customerPhone, summaryText)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600 text-white text-xs font-medium rounded-lg hover:bg-emerald-700 transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Share
            </a>
          ) : (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white border border-slate-300 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Share'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

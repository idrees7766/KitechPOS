import React, { useMemo, useState } from 'react';
import {
  Barcode,
  CheckCircle2,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useBusiness } from '../contexts/BusinessContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatMoney, generateId } from '../lib/formatters';
import type {
  Customer,
  Debt,
  PaymentMethod,
  Product,
  Sale,
  SaleItem,
  SettlementMethod,
} from '../types/kitech';
import { ReceiptModal } from '../components/ReceiptModal';

interface CartLine {
  product: Product;
  quantity: number;
}

export function PosPage() {
  const { user, profile } = useAuth();
  const { business, member, products, customers } = useBusiness();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('walk-in');
  const [discountInput, setDiscountInput] = useState<string>('0');
  const [applyTax, setApplyTax] = useState<boolean>(Boolean(business?.taxEnabled));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [partialAmountInput, setPartialAmountInput] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [notes, setNotes] = useState('');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  // Quick Add Customer inside POS
  const [showQuickCustomer, setShowQuickCustomer] = useState(false);
  const [newCusName, setNewCusName] = useState('');
  const [newCusPhone, setNewCusPhone] = useState('');
  const [newCusAddress, setNewCusAddress] = useState('');

  // Completed Receipt
  const [completedReceipt, setCompletedReceipt] = useState<{
    sale: Sale;
    items: SaleItem[];
  } | null>(null);

  const sym = business?.currencySymbol || '₦';
  const taxRate = business?.taxRate || 0;

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    products.forEach((p) => set.add(p.category));
    return Array.from(set);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
      );
    });
  }, [products, selectedCategory, searchTerm]);

  const addToCart = (product: Product) => {
    setError('');
    if (product.quantity <= 0) {
      setError(`"${product.name}" is currently out of stock.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((l) => l.product.productId === product.productId);
      if (existing) {
        if (existing.quantity >= product.quantity) {
          setError(`Only ${product.quantity} units of "${product.name}" available in stock.`);
          return prev;
        }
        return prev.map((l) =>
          l.product.productId === product.productId ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const handleBarcodeSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = searchTerm.trim().toLowerCase();
    if (!code) return;
    const exact = products.find(
      (p) => (p.barcode || '').toLowerCase() === code || (p.sku || '').toLowerCase() === code
    );
    if (exact) {
      addToCart(exact);
      setSearchTerm('');
    }
  };

  const updateCartQty = (productId: string, delta: number) => {
    setError('');
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.product.productId !== productId) return line;
          const nextQty = line.quantity + delta;
          if (nextQty > line.product.quantity) {
            setError(`Maximum available stock for "${line.product.name}" is ${line.product.quantity}.`);
            return line;
          }
          return { ...line, quantity: nextQty };
        })
        .filter((line) => line.quantity > 0)
    );
  };

  const subtotal = useMemo(
    () => cart.reduce((sum, l) => sum + l.product.sellingPrice * l.quantity, 0),
    [cart]
  );
  const discount = Math.max(0, Math.min(subtotal, Number(discountInput) || 0));
  const taxableBase = Math.max(0, subtotal - discount);
  const taxAmount = applyTax ? Math.round((taxableBase * taxRate) * 100) / 10000 : 0;
  const totalAmount = Math.max(0, taxableBase + taxAmount);

  const computedPaid = useMemo(() => {
    if (paymentMethod === 'Credit / Pay Later') return 0;
    if (paymentMethod === 'Part Payment') {
      const val = Number(partialAmountInput) || 0;
      return Math.max(0, Math.min(totalAmount, val));
    }
    return totalAmount;
  }, [paymentMethod, partialAmountInput, totalAmount]);

  const balanceDue = Math.max(0, Math.round((totalAmount - computedPaid) * 100) / 100);

  const selectedCustomer: Customer | null = useMemo(
    () => customers.find((c) => c.customerId === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const handleCreateQuickCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !user || !newCusName.trim() || !newCusPhone.trim()) return;
    const customerId = generateId('cus');
    const code = `CUS-${Math.floor(1000 + Math.random() * 9000)}`;
    const path = `businesses/${business.businessId}/customers/${customerId}`;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, path), {
        customerId,
        businessId: business.businessId,
        customerCode: code,
        fullName: newCusName.trim(),
        phone: newCusPhone.trim(),
        email: '',
        address: newCusAddress.trim(),
        totalPurchases: 0,
        totalOwed: 0,
        totalPaid: 0,
        outstandingBalance: 0,
        lastPaymentDate: '',
        isSample: false,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setSelectedCustomerId(customerId);
      setNewCusName('');
      setNewCusPhone('');
      setNewCusAddress('');
      setShowQuickCustomer(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleCompleteSale = async () => {
    if (!business || !user) return;
    setError('');
    if (cart.length === 0) {
      setError('Add at least one product to the cart before checking out.');
      return;
    }

    const isCreditOrPart =
      paymentMethod === 'Credit / Pay Later' || paymentMethod === 'Part Payment';
    if ((isCreditOrPart || balanceDue > 0) && !selectedCustomer) {
      setError('Select or register a customer to record a Credit or Part Payment sale.');
      return;
    }

    if (paymentMethod === 'Part Payment' && (computedPaid <= 0 || computedPaid >= totalAmount)) {
      setError('For Part Payment, enter an amount greater than 0 and less than the total.');
      return;
    }

    setProcessing(true);
    const saleId = generateId('sale');
    const now = serverTimestamp();
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const txCode = `KTP-${dateStamp}-${Math.floor(100 + Math.random() * 899)}`;
    const cashierName = member?.fullName || profile?.fullName || user.displayName || 'Cashier';

    const itemsSummary = cart
      .map((l) => `${l.product.name} x${l.quantity}`)
      .join(', ')
      .slice(0, 480);

    const paymentStatus: Sale['paymentStatus'] =
      balanceDue <= 0 ? 'Paid' : computedPaid > 0 ? 'Partially Paid' : 'Credit';

    const salePayload: Sale = {
      saleId,
      businessId: business.businessId,
      transactionCode: txCode,
      customerId: selectedCustomer ? selectedCustomer.customerId : 'walk-in',
      customerName: selectedCustomer ? selectedCustomer.fullName : 'Walk-in Customer',
      customerPhone: selectedCustomer?.phone || '',
      itemsSummary,
      itemCount: cart.reduce((s, l) => s + l.quantity, 0),
      subtotal,
      discount,
      taxAmount,
      totalAmount,
      amountPaid: computedPaid,
      balanceDue,
      paymentMethod,
      paymentStatus,
      notes: notes.trim(),
      cashierId: user.uid,
      cashierName,
      isSample: false,
      createdAt: now,
      updatedAt: now,
    };

    const builtItems: SaleItem[] = cart.map((l) => ({
      saleItemId: generateId('si'),
      businessId: business.businessId,
      saleId,
      productId: l.product.productId,
      productName: l.product.name,
      quantity: l.quantity,
      unitPrice: l.product.sellingPrice,
      costPrice: l.product.purchasePrice,
      lineTotal: l.product.sellingPrice * l.quantity,
      isSample: false,
      createdBy: user.uid,
      createdAt: now,
    }));

    try {
      const batch = writeBatch(db);

      // 1. Sale record
      batch.set(doc(db, `businesses/${business.businessId}/sales`, saleId), salePayload);

      // 2. Sale items + automatic inventory stock reduction + stock alerts
      for (let i = 0; i < cart.length; i++) {
        const line = cart[i];
        const si = builtItems[i];
        batch.set(doc(db, `businesses/${business.businessId}/saleItems`, si.saleItemId), si);

        const nextQty = Math.max(0, line.product.quantity - line.quantity);
        batch.update(doc(db, `businesses/${business.businessId}/products`, line.product.productId), {
          quantity: nextQty,
          updatedAt: now,
        });

        if (nextQty === 0) {
          const nid = generateId('not');
          batch.set(doc(db, `businesses/${business.businessId}/notifications`, nid), {
            notificationId: nid,
            businessId: business.businessId,
            type: 'out_of_stock',
            title: `Out of Stock: ${line.product.name}`,
            message: `Stock dropped to 0 after sale ${txCode}.`,
            read: false,
            relatedId: line.product.productId,
            createdBy: user.uid,
            createdAt: now,
            updatedAt: now,
          });
        } else if (nextQty <= line.product.minStockLevel) {
          const nid = generateId('not');
          batch.set(doc(db, `businesses/${business.businessId}/notifications`, nid), {
            notificationId: nid,
            businessId: business.businessId,
            type: 'low_stock',
            title: `Low Stock: ${line.product.name}`,
            message: `${nextQty} units remaining (minimum: ${line.product.minStockLevel}).`,
            read: false,
            relatedId: line.product.productId,
            createdBy: user.uid,
            createdAt: now,
            updatedAt: now,
          });
        }
      }

      // 3. Debt creation if balance due > 0
      let createdDebtId = '';
      if (balanceDue > 0 && selectedCustomer) {
        createdDebtId = generateId('dbt');
        const debtPayload: Debt = {
          debtId: createdDebtId,
          businessId: business.businessId,
          debtCode: `DBT-${Math.floor(1000 + Math.random() * 9000)}`,
          saleId,
          customerId: selectedCustomer.customerId,
          customerName: selectedCustomer.fullName,
          customerPhone: selectedCustomer.phone,
          itemsSummary,
          totalAmount,
          amountPaid: computedPaid,
          balanceDue,
          dueDate: dueDate || new Date().toISOString().slice(0, 10),
          status: computedPaid > 0 ? 'Partially Paid' : 'Unpaid',
          notes: notes.trim() || `Credit balance from POS sale ${txCode}`,
          lastPaymentDate: computedPaid > 0 ? new Date().toISOString().slice(0, 10) : '',
          isSample: false,
          createdBy: user.uid,
          createdAt: now,
          updatedAt: now,
        };
        batch.set(doc(db, `businesses/${business.businessId}/debts`, createdDebtId), debtPayload);
      }

      // 4. Payment audit record if amountPaid > 0
      if (computedPaid > 0) {
        const payId = generateId('pay');
        const settlementMethod: SettlementMethod =
          paymentMethod === 'Bank Transfer' || paymentMethod === 'POS Terminal'
            ? paymentMethod
            : 'Cash';
        batch.set(doc(db, `businesses/${business.businessId}/payments`, payId), {
          paymentId: payId,
          businessId: business.businessId,
          paymentCode: `PAY-${Math.floor(1000 + Math.random() * 9000)}`,
          debtId: createdDebtId,
          saleId,
          customerId: selectedCustomer ? selectedCustomer.customerId : 'walk-in',
          customerName: selectedCustomer ? selectedCustomer.fullName : 'Walk-in Customer',
          amount: computedPaid,
          paymentMethod: settlementMethod,
          notes: `POS checkout ${txCode}`,
          recordedBy: user.uid,
          recordedByName: cashierName,
          isSample: false,
          createdAt: now,
        });
      }

      // 5. Update Customer aggregates if registered customer
      if (selectedCustomer) {
        batch.update(
          doc(db, `businesses/${business.businessId}/customers`, selectedCustomer.customerId),
          {
            totalPurchases: selectedCustomer.totalPurchases + totalAmount,
            totalOwed: selectedCustomer.totalOwed + (balanceDue > 0 ? totalAmount : 0),
            totalPaid: selectedCustomer.totalPaid + computedPaid,
            outstandingBalance: selectedCustomer.outstandingBalance + balanceDue,
            lastPaymentDate:
              computedPaid > 0
                ? new Date().toISOString().slice(0, 10)
                : selectedCustomer.lastPaymentDate || '',
            updatedAt: now,
          }
        );
      }

      // 6. Sale Notification
      const saleNotifId = generateId('not');
      batch.set(doc(db, `businesses/${business.businessId}/notifications`, saleNotifId), {
        notificationId: saleNotifId,
        businessId: business.businessId,
        type: 'sale_completed',
        title: `Sale Completed: ${txCode}`,
        message: `${formatMoney(totalAmount, sym)} (${paymentStatus}) for ${
          selectedCustomer ? selectedCustomer.fullName : 'Walk-in Customer'
        }.`,
        read: false,
        relatedId: saleId,
        createdBy: user.uid,
        createdAt: now,
        updatedAt: now,
      });

      await batch.commit();

      setCompletedReceipt({
        sale: { ...salePayload, createdAt: new Date() },
        items: builtItems,
      });
      setCart([]);
      setDiscountInput('0');
      setPartialAmountInput('');
      setNotes('');
      setPaymentMethod('Cash');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${business.businessId}/sales/${saleId}`);
    } finally {
      setProcessing(false);
    }
  };

  const acceptedMethods = (business?.paymentMethods || [
    'Cash',
    'Bank Transfer',
    'POS Terminal',
    'Part Payment',
    'Credit / Pay Later',
  ]) as PaymentMethod[];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Product Catalog & Barcode Scanner */}
      <div className="xl:col-span-7 space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <form onSubmit={handleBarcodeSearchSubmit} className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search product name, SKU, or scan barcode and press Enter..."
              className="w-full pl-10 pr-24 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-slate-400 absolute right-3 top-1/2 -translate-y-1/2">
              <Barcode className="w-3.5 h-3.5" /> Scanner Ready
            </span>
          </form>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
          {filteredProducts.map((p) => {
            const outOfStock = p.quantity <= 0;
            const lowStock = p.quantity > 0 && p.quantity <= p.minStockLevel;
            return (
              <button
                key={p.productId}
                type="button"
                disabled={outOfStock}
                onClick={() => addToCart(p)}
                className={`text-left bg-white border border-slate-200 rounded-xl overflow-hidden transition-colors flex flex-col ${
                  outOfStock
                    ? 'opacity-60 cursor-not-allowed'
                    : 'hover:border-slate-900 cursor-pointer'
                }`}
              >
                <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden relative">
                  {p.imageUrl ? (
                    <img
                      src={p.imageUrl}
                      alt={p.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 p-3">
                      <Package className="w-7 h-7 mb-1" />
                      <span className="text-[11px] font-medium text-slate-500 truncate max-w-full">
                        {p.category}
                      </span>
                    </div>
                  )}
                </div>
                <div className="p-3 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-xs text-slate-500 truncate">{p.category}</p>
                    <h3 className="text-sm font-semibold text-slate-900 line-clamp-2 mt-0.5 leading-snug">
                      {p.name}
                    </h3>
                  </div>
                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {formatMoney(p.sellingPrice, sym)}
                    </span>
                    <span
                      className={`text-[11px] font-semibold tabular-nums ${
                        outOfStock
                          ? 'text-red-600'
                          : lowStock
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {outOfStock ? 'Out' : `${p.quantity} left`}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
          {filteredProducts.length === 0 && (
            <div className="col-span-full bg-white border border-slate-200 rounded-xl p-10 text-center">
              <p className="text-sm font-medium text-slate-700">No matching products found</p>
              <p className="text-xs text-slate-500 mt-1">
                Try clearing your search filter or add products in Inventory.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Right: Cart & Payment Checkout */}
      <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden sticky top-20">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-slate-900" />
            <h2 className="font-display text-sm font-bold text-slate-900">Active Sale Cart</h2>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setCart([])}
              className="text-xs font-medium text-red-600 hover:underline cursor-pointer"
            >
              Clear Cart
            </button>
          )}
        </div>

        <div className="p-5 space-y-4">
          {/* Customer Selection */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-700">Customer</label>
              <button
                type="button"
                onClick={() => setShowQuickCustomer(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" /> Quick Add
              </button>
            </div>
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
            >
              <option value="walk-in">Walk-in Customer</option>
              {customers.map((c) => (
                <option key={c.customerId} value={c.customerId}>
                  {c.fullName} ({c.phone})
                </option>
              ))}
            </select>
          </div>

          {/* Cart Items */}
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {cart.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">
                Select products on the left to add them to this sale.
              </p>
            ) : (
              cart.map((line) => (
                <div
                  key={line.product.productId}
                  className="p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {line.product.name}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500 tabular-nums mt-0.5">
                      {formatMoney(line.product.sellingPrice, sym)} each
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => updateCartQty(line.product.productId, -1)}
                      className="w-7 h-7 rounded border border-slate-300 flex items-center justify-center text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="font-mono text-xs font-semibold w-6 text-center tabular-nums">
                      {line.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(line.product.productId, 1)}
                      className="w-7 h-7 rounded border border-slate-300 flex items-center justify-center text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) =>
                          prev.filter((l) => l.product.productId !== line.product.productId)
                        )
                      }
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Discount & Tax */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Discount ({sym})
              </label>
              <input
                type="number"
                min={0}
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                VAT / Tax ({taxRate}%)
              </label>
              <label className="flex items-center gap-2 h-[38px] px-3 border border-slate-300 rounded-lg text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyTax}
                  onChange={(e) => setApplyTax(e.target.checked)}
                  className="rounded border-slate-300 text-slate-900"
                />
                Include VAT
              </label>
            </div>
          </div>

          {/* Totals Summary */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatMoney(subtotal, sym)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span className="font-mono tabular-nums">-{formatMoney(discount, sym)}</span>
              </div>
            )}
            {taxAmount > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>VAT ({taxRate}%)</span>
                <span className="font-mono tabular-nums">{formatMoney(taxAmount, sym)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-slate-900 pt-1.5 border-t border-slate-200">
              <span>Final Amount</span>
              <span className="font-mono tabular-nums">{formatMoney(totalAmount, sym)}</span>
            </div>
          </div>

          {/* Payment Method */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Payment Method
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {acceptedMethods.map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(method)}
                  className={`px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    paymentMethod === method
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {method}
                </button>
              ))}
            </div>
          </div>

          {(paymentMethod === 'Part Payment' || paymentMethod === 'Credit / Pay Later') && (
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 space-y-3">
              {paymentMethod === 'Part Payment' && (
                <div>
                  <label className="block text-xs font-medium text-slate-800 mb-1">
                    Amount Paid Now ({sym})
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={totalAmount}
                    value={partialAmountInput}
                    onChange={(e) => setPartialAmountInput(e.target.value)}
                    placeholder="Enter upfront deposit"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-800 mb-1">
                    Balance Due
                  </label>
                  <p className="font-mono text-sm font-bold text-red-700 py-1.5 tabular-nums">
                    {formatMoney(balanceDue, sym)}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-800 mb-1">
                    Payment Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-800 mb-1">
                  Credit Agreement Note
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional repayment promise or reference"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={processing || cart.length === 0}
            onClick={handleCompleteSale}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 text-white text-sm font-semibold rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            {processing
              ? 'Recording Transaction...'
              : `Complete Sale · ${formatMoney(totalAmount, sym)}`}
          </button>
        </div>
      </div>

      {/* Quick Add Customer Modal */}
      {showQuickCustomer && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                Quick Add Customer
              </h3>
              <button
                type="button"
                onClick={() => setShowQuickCustomer(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateQuickCustomer} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={newCusName}
                  onChange={(e) => setNewCusName(e.target.value)}
                  placeholder="Customer full name"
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
                  value={newCusPhone}
                  onChange={(e) => setNewCusPhone(e.target.value)}
                  placeholder="+234 803 000 0000"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Residential Address
                </label>
                <input
                  type="text"
                  value={newCusAddress}
                  onChange={(e) => setNewCusAddress(e.target.value)}
                  placeholder="Optional address"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowQuickCustomer(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  Save Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {completedReceipt && business && (
        <ReceiptModal
          business={business}
          sale={completedReceipt.sale}
          items={completedReceipt.items}
          onClose={() => setCompletedReceipt(null)}
        />
      )}
    </div>
  );
}

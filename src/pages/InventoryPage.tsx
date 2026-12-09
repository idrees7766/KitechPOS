import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Barcode,
  CheckCircle2,
  Edit3,
  Package,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useBusiness } from '../contexts/BusinessContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  compressImageToDataUrl,
  formatMoney,
  generateBarcodeValue,
  generateId,
} from '../lib/formatters';
import type { Product } from '../types/kitech';
import { BarcodeGraphic } from '../components/BarcodeGraphic';

export function InventoryPage() {
  const { user } = useAuth();
  const { business, products, permissions } = useBusiness();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [stockFilter, setStockFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock'>(
    'all'
  );

  // Add / Edit Product Modal
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Groceries & Oils');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [quantity, setQuantity] = useState('');
  const [minStockLevel, setMinStockLevel] = useState('5');
  const [imageUrl, setImageUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Restock Modal
  const [restocking, setRestocking] = useState<Product | null>(null);
  const [restockAddQty, setRestockAddQty] = useState('10');

  // Delete Confirm
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);

  const sym = business?.currencySymbol || '₦';

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    products.forEach((p) => set.add(p.category));
    return Array.from(set);
  }, [products]);

  const stats = useMemo(() => {
    const totalProducts = products.length;
    const totalUnits = products.reduce((s, p) => s + p.quantity, 0);
    const lowStock = products.filter((p) => p.quantity > 0 && p.quantity <= p.minStockLevel).length;
    const outOfStock = products.filter((p) => p.quantity <= 0).length;
    const costValuation = products.reduce((s, p) => s + p.purchasePrice * p.quantity, 0);
    const retailValuation = products.reduce((s, p) => s + p.sellingPrice * p.quantity, 0);
    return { totalProducts, totalUnits, lowStock, outOfStock, costValuation, retailValuation };
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (stockFilter === 'in_stock' && p.quantity <= p.minStockLevel) return false;
      if (stockFilter === 'low_stock' && (p.quantity <= 0 || p.quantity > p.minStockLevel))
        return false;
      if (stockFilter === 'out_of_stock' && p.quantity > 0) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, categoryFilter, stockFilter, search]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setCategory('Groceries & Oils');
    setSku(`SKU-${Math.floor(100 + Math.random() * 899)}`);
    setBarcode(generateBarcodeValue());
    setPurchasePrice('');
    setSellingPrice('');
    setQuantity('10');
    setMinStockLevel('5');
    setImageUrl('');
    setError('');
    setShowForm(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setName(p.name);
    setCategory(p.category);
    setSku(p.sku || '');
    setBarcode(p.barcode || generateBarcodeValue());
    setPurchasePrice(String(p.purchasePrice));
    setSellingPrice(String(p.sellingPrice));
    setQuantity(String(p.quantity));
    setMinStockLevel(String(p.minStockLevel));
    setImageUrl(p.imageUrl || '');
    setError('');
    setShowForm(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 300);
      setImageUrl(compressed);
    } catch {
      setError('Could not process image. Please choose a valid JPG or PNG file.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !user) return;
    const buy = Number(purchasePrice);
    const sell = Number(sellingPrice);
    const qty = Number(quantity);
    const minLvl = Number(minStockLevel);

    if (!name.trim() || !category.trim()) {
      setError('Product name and category are required.');
      return;
    }
    if (buy < 0 || sell < 0 || qty < 0 || minLvl < 0) {
      setError('Prices and quantities cannot be negative.');
      return;
    }

    setSaving(true);
    setError('');
    const now = serverTimestamp();

    try {
      if (editing) {
        const path = `businesses/${business.businessId}/products/${editing.productId}`;
        await updateDoc(doc(db, path), {
          name: name.trim(),
          category: category.trim(),
          sku: sku.trim(),
          barcode: barcode.trim(),
          purchasePrice: buy,
          sellingPrice: sell,
          quantity: qty,
          minStockLevel: minLvl,
          imageUrl: imageUrl.trim(),
          updatedAt: now,
        });
      } else {
        const productId = generateId('prd');
        const path = `businesses/${business.businessId}/products/${productId}`;
        await setDoc(doc(db, path), {
          productId,
          businessId: business.businessId,
          name: name.trim(),
          sku: sku.trim(),
          barcode: barcode.trim() || generateBarcodeValue(),
          category: category.trim(),
          purchasePrice: buy,
          sellingPrice: sell,
          quantity: qty,
          minStockLevel: minLvl,
          imageUrl: imageUrl.trim(),
          isSample: false,
          createdBy: user.uid,
          createdAt: now,
          updatedAt: now,
        });
      }
      setShowForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `businesses/${business.businessId}/products`);
    } finally {
      setSaving(false);
    }
  };

  const handleRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business || !restocking) return;
    const add = Number(restockAddQty);
    if (!Number.isFinite(add) || add <= 0) return;
    const path = `businesses/${business.businessId}/products/${restocking.productId}`;
    try {
      await updateDoc(doc(db, path), {
        quantity: restocking.quantity + add,
        updatedAt: serverTimestamp(),
      });
      setRestocking(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleDelete = async (p: Product) => {
    if (!business) return;
    const path = `businesses/${business.businessId}/products/${p.productId}`;
    try {
      await deleteDoc(doc(db, path));
      setDeletingProduct(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  return (
    <div className="space-y-6">
      {/* Stock Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Total Products</p>
          <p className="font-mono text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">
            {stats.totalProducts}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Available Stock Units</p>
          <p className="font-mono text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">
            {stats.totalUnits}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Low-Stock Items</p>
          <p className="font-mono text-2xl font-bold text-amber-700 mt-1.5 tabular-nums">
            {stats.lowStock}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Out-of-Stock Items</p>
          <p className="font-mono text-2xl font-bold text-red-600 mt-1.5 tabular-nums">
            {stats.outOfStock}
          </p>
        </div>
        <div className="col-span-2 lg:col-span-1 bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Retail Stock Value</p>
          <p className="font-mono text-xl font-bold text-emerald-700 mt-1.5 tabular-nums truncate">
            {formatMoney(stats.retailValuation, sym)}
          </p>
          <p className="text-[11px] text-slate-400 tabular-nums">
            Cost: {formatMoney(stats.costValuation, sym)}
          </p>
        </div>
      </div>

      {/* Filters & Add */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, SKU, barcode..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'All' ? 'All Categories' : cat}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['all', 'All'],
                ['in_stock', 'Healthy'],
                ['low_stock', 'Low Stock'],
                ['out_of_stock', 'Out'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStockFilter(k)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  stockFilter === k
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {permissions.canManageInventory && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Product
          </button>
        )}
      </div>

      {/* Product Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Barcode / SKU</th>
                <th className="py-3 px-4 text-right">Cost Price</th>
                <th className="py-3 px-4 text-right">Selling Price</th>
                <th className="py-3 px-4 text-right">Stock</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((p) => {
                const isOut = p.quantity <= 0;
                const isLow = !isOut && p.quantity <= p.minStockLevel;
                return (
                  <tr key={p.productId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        {p.imageUrl ? (
                          <img
                            src={p.imageUrl}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                            <Package className="w-4 h-4" />
                          </div>
                        )}
                        <div>
                          <p className="font-semibold text-slate-900">{p.name}</p>
                          {p.isSample && (
                            <span className="text-[11px] text-slate-400">Sample item</span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">{p.category}</td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                      <div>{p.barcode || '—'}</div>
                      {p.sku && <div className="text-slate-400">{p.sku}</div>}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                      {formatMoney(p.purchasePrice, sym)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatMoney(p.sellingPrice, sym)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                      {p.quantity}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {isOut ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-red-600">
                          <AlertCircle className="w-3.5 h-3.5" /> Out of Stock
                        </span>
                      ) : isLow ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                          <AlertTriangle className="w-3.5 h-3.5" /> Low Stock
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" /> In Stock
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {permissions.canManageInventory ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setRestocking(p);
                              setRestockAddQty('10');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-900 text-white text-[11px] font-medium rounded-md hover:bg-slate-800 cursor-pointer"
                            title="Restock"
                          >
                            <PackagePlus className="w-3 h-3" /> Restock
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
                            title="Edit Product"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {(permissions.canDeleteRecords || p.isSample) && (
                            <button
                              type="button"
                              onClick={() => setDeletingProduct(p)}
                              className="p-1.5 text-red-600 border border-slate-200 rounded-md hover:bg-red-50 cursor-pointer"
                              title="Delete Product"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">View only</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-slate-500">
                    No products found matching your criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl overflow-hidden my-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editing ? 'Edit Product Details' : 'Add New Product'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Peak Full Cream Milk 400g"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category *
                  </label>
                  <input
                    type="text"
                    required
                    list="kitech-categories"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <datalist id="kitech-categories">
                    <option value="Groceries & Oils" />
                    <option value="Grains & Staples" />
                    <option value="Dairy & Beverages" />
                    <option value="Electronics" />
                    <option value="Household & Care" />
                    <option value="Fashion & Accessories" />
                  </datalist>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">SKU</label>
                  <input
                    type="text"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-slate-700">Barcode</label>
                    <button
                      type="button"
                      onClick={() => setBarcode(generateBarcodeValue())}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                    >
                      <Barcode className="w-3 h-3" /> Generate
                    </button>
                  </div>
                  <input
                    type="text"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {barcode && (
                <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <span className="text-xs text-slate-600">Barcode Label Preview</span>
                  <BarcodeGraphic code={barcode} height={32} />
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Purchase Price ({sym}) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="0.01"
                    value={purchasePrice}
                    onChange={(e) => setPurchasePrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Selling Price ({sym}) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="0.01"
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Quantity *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Min Stock *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={minStockLevel}
                    onChange={(e) => setMinStockLevel(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Product Image (Upload or URL)
                </label>
                <div className="flex items-center gap-3">
                  {imageUrl ? (
                    <img
                      src={imageUrl}
                      alt="Product preview"
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                      <Package className="w-5 h-5" />
                    </div>
                  )}
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Upload Photo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  {imageUrl && (
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      className="text-xs text-red-600 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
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
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Restock Modal */}
      {restocking && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-6">
            <h3 className="font-display text-base font-bold text-slate-900">Restock Inventory</h3>
            <p className="text-xs text-slate-500 mt-1">
              {restocking.name} · Current stock: {restocking.quantity}
            </p>
            <form onSubmit={handleRestock} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Units Purchased / Added
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={restockAddQty}
                  onChange={(e) => setRestockAddQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRestocking(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700 cursor-pointer"
                >
                  Update Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Product Modal */}
      {deletingProduct && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-6">
            <h3 className="font-display text-base font-bold text-slate-900">Delete Product?</h3>
            <p className="text-xs text-slate-600 mt-2">
              Remove <strong>{deletingProduct.name}</strong> from inventory? Past sales records will
              remain intact.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingProduct(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDelete(deletingProduct)}
                className="px-3.5 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

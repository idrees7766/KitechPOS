import React, { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Save,
  Shield,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useBusiness } from '../contexts/BusinessContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { compressImageToDataUrl, generateId } from '../lib/formatters';
import { ROLE_LABELS, UserRole } from '../types/kitech';

const ALL_PAYMENT_METHODS = [
  'Cash',
  'Bank Transfer',
  'POS Terminal',
  'Part Payment',
  'Credit / Pay Later',
];

export function SettingsPage() {
  const { user } = useAuth();
  const {
    business,
    members,
    staffInvites,
    clearDemoData,
    reseedDemoData,
  } = useBusiness();

  const [activeTab, setActiveTab] = useState<'store' | 'staff' | 'data'>('store');

  // Store Settings state
  const [name, setName] = useState(business?.name || '');
  const [tagline, setTagline] = useState(business?.tagline || '');
  const [address, setAddress] = useState(business?.address || '');
  const [phone, setPhone] = useState(business?.phone || '');
  const [email, setEmail] = useState(business?.email || '');
  const [logoUrl, setLogoUrl] = useState(business?.logoUrl || '');
  const [currencyCode, setCurrencyCode] = useState(business?.currencyCode || 'NGN');
  const [currencySymbol, setCurrencySymbol] = useState(business?.currencySymbol || '₦');
  const [taxEnabled, setTaxEnabled] = useState(Boolean(business?.taxEnabled));
  const [taxRate, setTaxRate] = useState(String(business?.taxRate ?? 7.5));
  const [receiptFooter, setReceiptFooter] = useState(business?.receiptFooter || '');
  const [paymentMethods, setPaymentMethods] = useState<string[]>(
    business?.paymentMethods || ALL_PAYMENT_METHODS
  );
  const [savingStore, setSavingStore] = useState(false);
  const [storeMsg, setStoreMsg] = useState('');

  // Invite Staff state
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'owner' | 'manager' | 'attendant'>('attendant');
  const [inviting, setInviting] = useState(false);
  const [staffMsg, setStaffMsg] = useState('');

  // Demo Data state
  const [dataBusy, setDataBusy] = useState(false);
  const [dataMsg, setDataMsg] = useState('');

  if (!business) return null;

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageToDataUrl(file, 220);
    setLogoUrl(compressed);
  };

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || paymentMethods.length === 0) return;
    setSavingStore(true);
    setStoreMsg('');
    const path = `businesses/${business.businessId}`;
    try {
      await updateDoc(doc(db, path), {
        name: name.trim(),
        tagline: tagline.trim(),
        address: address.trim(),
        phone: phone.trim(),
        email: email.trim(),
        logoUrl: logoUrl.trim(),
        currencyCode,
        currencySymbol,
        taxEnabled,
        taxRate: Math.max(0, Math.min(100, Number(taxRate) || 0)),
        receiptFooter: receiptFooter.trim(),
        paymentMethods,
        updatedAt: serverTimestamp(),
      });
      setStoreMsg('Business settings saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    } finally {
      setSavingStore(false);
    }
  };

  const toggleMethod = (m: string) => {
    setPaymentMethods((prev) => {
      if (prev.includes(m)) {
        return prev.length > 1 ? prev.filter((x) => x !== m) : prev;
      }
      return [...prev, m];
    });
  };

  const handleInviteStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !inviteName.trim() || !inviteEmail.trim()) return;
    setInviting(true);
    setStaffMsg('');
    const inviteId = generateId('inv');
    const path = `businesses/${business.businessId}/staffInvites/${inviteId}`;
    try {
      await setDoc(doc(db, path), {
        inviteId,
        businessId: business.businessId,
        email: inviteEmail.trim().toLowerCase(),
        fullName: inviteName.trim(),
        role: inviteRole,
        status: 'pending',
        invitedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setInviteName('');
      setInviteEmail('');
      setStaffMsg('Staff invitation created. They can accept it right after signing in with that email.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setInviting(false);
    }
  };

  const updateMemberRole = async (uid: string, newRole: UserRole) => {
    const path = `businesses/${business.businessId}/members/${uid}`;
    try {
      await updateDoc(doc(db, path), {
        role: newRole,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const toggleMemberStatus = async (uid: string, current: 'active' | 'inactive') => {
    const path = `businesses/${business.businessId}/members/${uid}`;
    try {
      await updateDoc(doc(db, path), {
        status: current === 'active' ? 'inactive' : 'active',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const cancelInvite = async (inviteId: string) => {
    const path = `businesses/${business.businessId}/staffInvites/${inviteId}`;
    try {
      await deleteDoc(doc(db, path));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {(
          [
            ['store', 'Store, Currency & Receipt'],
            ['staff', 'Staff & Permissions'],
            ['data', 'Demo & Live Data'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`px-3.5 py-2 text-xs font-medium rounded-md cursor-pointer ${
              activeTab === id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'store' && (
        <form
          onSubmit={handleSaveStore}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-3xl"
        >
          <div className="flex items-center gap-4 pb-4 border-b border-slate-100">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={name}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-xl object-contain border border-slate-200 bg-slate-50"
              />
            ) : (
              <div className="w-16 h-16 rounded-xl bg-slate-900 text-white flex items-center justify-center font-display text-xl font-bold">
                {name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Upload Business Logo
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
              </label>
              {logoUrl && (
                <button
                  type="button"
                  onClick={() => setLogoUrl('')}
                  className="ml-3 text-xs text-red-600 hover:underline cursor-pointer"
                >
                  Remove logo
                </button>
              )}
              <p className="text-[11px] text-slate-400 mt-1">Shown on printed & PDF receipts.</p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Business Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tagline</label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Business Email
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Currency</label>
              <select
                value={currencyCode}
                onChange={(e) => {
                  const code = e.target.value;
                  setCurrencyCode(code);
                  const map: Record<string, string> = {
                    NGN: '₦',
                    USD: '$',
                    GBP: '£',
                    EUR: '€',
                    GHS: '₵',
                    KES: 'KSh',
                  };
                  setCurrencySymbol(map[code] || '₦');
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="NGN">Nigerian Naira (₦ NGN)</option>
                <option value="USD">US Dollar ($ USD)</option>
                <option value="GBP">British Pound (£ GBP)</option>
                <option value="EUR">Euro (€ EUR)</option>
                <option value="GHS">Ghanaian Cedi (₵ GHS)</option>
                <option value="KES">Kenyan Shilling (KSh KES)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                VAT / Tax Configuration
              </label>
              <div className="flex items-center gap-3 h-[38px]">
                <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={taxEnabled}
                    onChange={(e) => setTaxEnabled(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Enable VAT by default
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  className="w-20 px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg tabular-nums"
                />
                <span className="text-xs text-slate-500">%</span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Accepted Payment Methods
            </label>
            <div className="flex flex-wrap gap-2">
              {ALL_PAYMENT_METHODS.map((m) => (
                <label
                  key={m}
                  className="inline-flex items-center gap-2 px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-slate-700 cursor-pointer bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={paymentMethods.includes(m)}
                    onChange={() => toggleMethod(m)}
                    className="rounded border-slate-300"
                  />
                  {m}
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Receipt Footer Message
            </label>
            <input
              type="text"
              value={receiptFooter}
              onChange={(e) => setReceiptFooter(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          {storeMsg && (
            <p className="text-xs font-medium text-emerald-700 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> {storeMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={savingStore}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {savingStore ? 'Saving...' : 'Save Settings'}
          </button>
        </form>
      )}

      {activeTab === 'staff' && (
        <div className="space-y-6">
          {/* Invite Staff */}
          <form
            onSubmit={handleInviteStaff}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-slate-900" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                Invite Team Member
              </h3>
            </div>
            <div className="grid sm:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Staff full name"
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="Staff email address"
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <select
                value={inviteRole}
                onChange={(e) =>
                  setInviteRole(e.target.value as 'owner' | 'manager' | 'attendant')
                }
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="attendant">Sales Attendant</option>
                <option value="manager">Manager</option>
                <option value="owner">Business Owner</option>
              </select>
              <button
                type="submit"
                disabled={inviting}
                className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                {inviting ? 'Sending...' : 'Send Invite'}
              </button>
            </div>
            {staffMsg && <p className="text-xs text-emerald-700 font-medium">{staffMsg}</p>}
          </form>

          {/* Active Staff */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Active Staff & Roles
              </h3>
            </div>
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((m) => (
                  <tr key={m.uid}>
                    <td className="py-3 px-4 font-semibold text-slate-900">{m.fullName}</td>
                    <td className="py-3 px-4 text-slate-600">{m.email}</td>
                    <td className="py-3 px-4">
                      {m.uid === business.ownerId ? (
                        <span className="font-medium text-blue-700">{ROLE_LABELS[m.role]}</span>
                      ) : (
                        <select
                          value={m.role}
                          onChange={(e) => updateMemberRole(m.uid, e.target.value as UserRole)}
                          className="px-2 py-1 border border-slate-300 rounded bg-white text-xs"
                        >
                          <option value="attendant">Sales Attendant</option>
                          <option value="manager">Manager</option>
                          <option value="owner">Business Owner</option>
                        </select>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`font-semibold ${
                          m.status === 'active' ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {m.status === 'active' ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {m.uid !== business.ownerId && m.uid !== user?.uid && (
                        <button
                          type="button"
                          onClick={() => toggleMemberStatus(m.uid, m.status)}
                          className="text-xs font-medium text-slate-700 hover:underline cursor-pointer"
                        >
                          {m.status === 'active' ? 'Suspend' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {staffInvites.filter((i) => i.status === 'pending').length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Pending Invitations
                </h3>
              </div>
              <div className="divide-y divide-slate-100">
                {staffInvites
                  .filter((i) => i.status === 'pending')
                  .map((inv) => (
                    <div key={inv.inviteId} className="px-5 py-3 flex items-center justify-between text-xs">
                      <div>
                        <p className="font-semibold text-slate-900">{inv.fullName}</p>
                        <p className="text-slate-500">
                          {inv.email} · {ROLE_LABELS[inv.role]}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => cancelInvite(inv.inviteId)}
                        className="text-red-600 hover:underline cursor-pointer"
                      >
                        Revoke
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Role Permission Matrix */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Shield className="w-4 h-4 text-slate-900" />
              <h3 className="font-display text-sm font-bold text-slate-900">
                Role Access Matrix
              </h3>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <p className="font-bold text-slate-900">Super Admin</p>
                <p className="text-slate-600 mt-1">Full system, store, staff, delete & audit control.</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <p className="font-bold text-slate-900">Business Owner</p>
                <p className="text-slate-600 mt-1">Store settings, staff roles, financials, POS & debts.</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <p className="font-bold text-slate-900">Manager</p>
                <p className="text-slate-600 mt-1">Inventory, expenses, reports, refunds, POS & debts.</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <p className="font-bold text-slate-900">Sales Attendant</p>
                <p className="text-slate-600 mt-1">Counter POS sales, debt collection & customers.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'data' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-2xl">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-slate-900" />
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Sample Demonstration Data Management
              </h3>
              <p className="text-xs text-slate-500">
                Sample records are strictly tagged and separated from your real store transactions.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={dataBusy}
              onClick={async () => {
                setDataBusy(true);
                setDataMsg('');
                try {
                  const count = await clearDemoData();
                  setDataMsg(`Removed ${count} sample records. All live store transactions were preserved.`);
                } finally {
                  setDataBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {dataBusy ? 'Working...' : 'Clear All Sample Data'}
            </button>

            <button
              type="button"
              disabled={dataBusy}
              onClick={async () => {
                setDataBusy(true);
                setDataMsg('');
                try {
                  await reseedDemoData();
                  setDataMsg('Sample demonstration products, customers, sales, and debts loaded.');
                } finally {
                  setDataBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              Load Sample Demo Data
            </button>
          </div>

          {dataMsg && <p className="text-xs font-medium text-emerald-700">{dataMsg}</p>}
        </div>
      )}
    </div>
  );
}

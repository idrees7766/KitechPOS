import React, { useState } from 'react';
import { Building2, CheckCircle2, LogOut, Store, UserCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useBusiness } from '../contexts/BusinessContext';
import { ROLE_LABELS } from '../types/kitech';
import { KitechLogo } from './KitechLogo';

export function OnboardingView() {
  const { user, profile, logout } = useAuth();
  const { pendingInvites, createBusiness, acceptInvite } = useBusiness();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [address, setAddress] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [currencySymbol, setCurrencySymbol] = useState('₦');
  const [currencyCode, setCurrencyCode] = useState('NGN');
  const [taxEnabled, setTaxEnabled] = useState(false);
  const [taxRate, setTaxRate] = useState(7.5);
  const [loadSampleData, setLoadSampleData] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter your business or shop name.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await createBusiness({
        name,
        phone,
        address,
        email,
        currencySymbol,
        currencyCode,
        taxEnabled,
        taxRate,
        loadSampleData,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create business workspace.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
        <KitechLogo />
        <div className="flex items-center gap-4">
          <span className="text-xs text-slate-600 hidden sm:inline">{user?.email}</span>
          <button
            type="button"
            onClick={() => logout()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-xl w-full space-y-6">
          {pendingInvites.length > 0 && (
            <div className="bg-white border border-blue-200 rounded-xl p-6">
              <div className="flex items-center gap-2.5 text-blue-900 mb-3">
                <UserCheck className="w-5 h-5 text-blue-700" />
                <h2 className="font-display text-lg font-bold">Pending Team Invitations</h2>
              </div>
              <p className="text-sm text-slate-600 mb-4">
                You have been invited to join an existing KitechPOS workspace:
              </p>
              <div className="space-y-3">
                {pendingInvites.map((inv) => (
                  <div
                    key={inv.inviteId}
                    className="flex items-center justify-between gap-4 p-4 rounded-lg bg-slate-50 border border-slate-200"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{inv.fullName}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Role: {ROLE_LABELS[inv.role]} · {inv.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await acceptInvite(inv);
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                    >
                      Accept & Join
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl p-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display text-xl font-bold text-slate-900">
                  Set Up Your Business Workspace
                </h1>
                <p className="text-xs text-slate-500">
                  Configure your store details for receipts, tax, and currency.
                </p>
              </div>
            </div>

            {error && (
              <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleCreate} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Business / Shop Name *
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Kitech Supermart & Electronics"
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Business Phone
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+234 800 123 4567"
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Business Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="sales@yourstore.com"
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Store Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. Plot 42 Broad Street, Lagos Island"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Default Currency
                  </label>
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
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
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
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    VAT / Tax Setting
                  </label>
                  <div className="flex items-center gap-3 h-[42px]">
                    <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={taxEnabled}
                        onChange={(e) => setTaxEnabled(e.target.checked)}
                        className="rounded border-slate-300 text-slate-900 focus:ring-blue-700"
                      />
                      Apply VAT
                    </label>
                    {taxEnabled && (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={50}
                          step={0.5}
                          value={taxRate}
                          onChange={(e) => setTaxRate(Number(e.target.value))}
                          className="w-20 px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg tabular-nums"
                        />
                        <span className="text-xs text-slate-500">%</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <label className="flex items-start gap-3 p-4 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={loadSampleData}
                  onChange={(e) => setLoadSampleData(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-slate-900 focus:ring-blue-700"
                />
                <div>
                  <span className="text-sm font-medium text-slate-900 block">
                    Load realistic sample store data for demonstration
                  </span>
                  <span className="text-xs text-slate-500 block mt-0.5">
                    Includes 8 retail products, 4 customers, sales history, credit debts, and
                    expenses clearly tagged as sample data—removable anytime in one click.
                  </span>
                </div>
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-slate-900 text-white text-sm font-semibold rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {busy ? 'Creating Workspace...' : 'Launch KitechPOS Workspace'}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Building2, LogOut, Save, Shield, User, X } from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useBusiness } from '../contexts/BusinessContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { ROLE_LABELS } from '../types/kitech';

interface ProfileModalProps {
  onClose: () => void;
}

export function ProfileModal({ onClose }: ProfileModalProps) {
  const { user, profile, updateUserProfile, logout } = useAuth();
  const { business, businesses, member, role, switchBusiness } = useBusiness();

  const [fullName, setFullName] = useState(profile?.fullName || user?.displayName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName || user?.displayName || '');
      setPhone(profile.phone || '');
    }
  }, [profile?.fullName, profile?.phone, user?.displayName]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim().slice(0, 120);
    if (!cleanName) return;
    const cleanPhone = phone.trim().slice(0, 40);
    setSaving(true);
    setSavedMsg('');
    try {
      await updateUserProfile({ fullName: cleanName, phone: cleanPhone });
      if (business && member && user) {
        const memberPath = `businesses/${business.businessId}/members/${user.uid}`;
        try {
          await updateDoc(doc(db, `businesses/${business.businessId}/members`, user.uid), {
            fullName: cleanName,
            phone: cleanPhone,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, memberPath);
        }
      }
      setSavedMsg('Profile saved to Cloud Firestore.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="font-display text-lg font-bold text-slate-900">User Profile</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4">
          <div className="flex items-center gap-3.5 pb-4 border-b border-slate-100">
            <img
              src={profile?.photoUrl || '/src/assets/images/avatar_business_owner_1796315442758.jpg'}
              alt={fullName}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border border-slate-200 bg-slate-100"
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">{fullName}</p>
              <p className="text-xs text-slate-500 truncate">{user?.email}</p>
              <p className="text-xs font-medium text-blue-700 mt-0.5 flex items-center gap-1">
                <Shield className="w-3 h-3" />
                {ROLE_LABELS[role]}
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Full Name</label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Phone Number</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+234 800 000 0000"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          {businesses.length > 1 && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Active Business Workspace
              </label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <select
                  value={business?.businessId || ''}
                  onChange={(e) => switchBusiness(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {businesses.map((b) => (
                    <option key={b.businessId} value={b.businessId}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {savedMsg && (
            <p className="text-xs font-medium text-emerald-700">{savedMsg}</p>
          )}

          <div className="pt-2 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={async () => {
                await logout();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-600 border border-red-200 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Log Out
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

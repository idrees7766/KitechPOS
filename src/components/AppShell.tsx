import React, { useState } from 'react';
import {
  BarChart3,
  Bell,
  CheckCheck,
  CreditCard,
  History,
  LayoutDashboard,
  Menu,
  Package,
  Receipt,
  Settings,
  ShoppingCart,
  Users,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { useBusiness } from '../contexts/BusinessContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatDateTime } from '../lib/formatters';
import { NavSection, ROLE_LABELS } from '../types/kitech';
import { KitechLogo } from './KitechLogo';
import { ProfileModal } from './ProfileModal';

interface AppShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  children: React.ReactNode;
}

export function AppShell({ activeSection, onNavigate, children }: AppShellProps) {
  const { user, profile } = useAuth();
  const { business, role, permissions, notifications, dataMode, setDataMode, debts, products } =
    useBusiness();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const lowStockCount = products.filter((p) => p.quantity <= p.minStockLevel).length;
  const openDebtsCount = debts.filter((d) => d.balanceDue > 0).length;

  const navItems: {
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
    counter?: number;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, visible: true },
    { id: 'pos', label: 'Point of Sale', icon: ShoppingCart, visible: permissions.canUsePOS },
    {
      id: 'debts',
      label: 'Debt Management',
      icon: CreditCard,
      visible: permissions.canManageDebts,
      counter: openDebtsCount,
    },
    { id: 'customers', label: 'Customers', icon: Users, visible: permissions.canManageCustomers },
    {
      id: 'inventory',
      label: 'Inventory',
      icon: Package,
      visible: true,
      counter: lowStockCount,
    },
    {
      id: 'expenses',
      label: 'Expenses',
      icon: Receipt,
      visible: permissions.canManageExpenses,
    },
    { id: 'transactions', label: 'Transactions', icon: History, visible: true },
    {
      id: 'reports',
      label: 'Reports & Analytics',
      icon: BarChart3,
      visible: permissions.canViewReports,
    },
    {
      id: 'settings',
      label: 'Business Settings',
      icon: Settings,
      visible: permissions.canManageSettings,
    },
  ];

  const activeTitle = navItems.find((n) => n.id === activeSection)?.label || 'Dashboard';

  const markAllRead = async () => {
    if (!business) return;
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      unread.forEach((n) => {
        batch.update(doc(db, `businesses/${business.businessId}/notifications`, n.notificationId), {
          read: true,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `businesses/${business.businessId}/notifications`);
    }
  };

  const markSingleRead = async (notificationId: string) => {
    if (!business) return;
    try {
      await updateDoc(doc(db, `businesses/${business.businessId}/notifications`, notificationId), {
        read: true,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `businesses/${business.businessId}/notifications/${notificationId}`);
    }
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-slate-900 text-slate-200">
      <div className="px-5 py-5 border-b border-slate-800 flex items-center justify-between">
        <KitechLogo lightText compact />
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-5 py-3.5 border-b border-slate-800">
        <p className="text-xs font-medium text-slate-400 truncate">Active Store</p>
        <p className="text-sm font-semibold text-white truncate mt-0.5">{business?.name}</p>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems
          .filter((item) => item.visible)
          .map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.counter === 'number' && item.counter > 0 && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      isActive ? 'text-blue-100' : 'text-slate-400'
                    }`}
                  >
                    {item.counter}
                  </span>
                )}
              </button>
            );
          })}
      </nav>

      <div className="p-4 border-t border-slate-800">
        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-slate-800 transition-colors text-left cursor-pointer"
        >
          <img
            src={profile?.photoUrl || '/src/assets/images/avatar_business_owner_1796315442758.jpg'}
            alt={profile?.fullName || 'User'}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-full object-cover border border-slate-700 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">
              {profile?.fullName || user?.displayName || 'Account'}
            </p>
            <p className="text-[11px] text-slate-400 truncate">{ROLE_LABELS[role]}</p>
          </div>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:block w-64 shrink-0 border-r border-slate-200 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb/Title — Segmented Data Mode — Primary Actions */}
        <header className="no-print h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg border border-slate-200 cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                {business?.name}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-display font-bold text-slate-900 truncate whitespace-nowrap">
                {activeTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Sample vs Live Data Segmented Control */}
            <div
              className="hidden md:flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
              role="group"
              aria-label="Transaction dataset filter"
            >
              <button
                type="button"
                onClick={() => setDataMode('all')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  dataMode === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Records
              </button>
              <button
                type="button"
                onClick={() => setDataMode('live')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  dataMode === 'live'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Live Only
              </button>
            </div>

            {/* Notification Center */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative p-2 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-red-600 text-white font-mono text-[10px] font-bold rounded-full flex items-center justify-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setNotifOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900">
                        Alerts & Notifications
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={markAllRead}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <p className="p-6 text-center text-xs text-slate-500">
                          No notifications yet. Low-stock, overdue debt, and sale alerts appear
                          here.
                        </p>
                      ) : (
                        notifications.slice(0, 15).map((n) => (
                          <button
                            key={n.notificationId}
                            type="button"
                            onClick={() => {
                              markSingleRead(n.notificationId);
                              if (n.type.includes('stock')) onNavigate('inventory');
                              if (n.type.includes('debt')) onNavigate('debts');
                              if (n.type.includes('sale')) onNavigate('transactions');
                              setNotifOpen(false);
                            }}
                            className={`w-full text-left p-3.5 hover:bg-slate-50 transition-colors cursor-pointer ${
                              !n.read ? 'bg-blue-50/40' : 'bg-white'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                              {!n.read && (
                                <span className="text-[10px] font-semibold text-blue-700 shrink-0">
                                  New
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                              {n.message}
                            </p>
                            <p className="text-[11px] text-slate-400 mt-1.5 tabular-nums">
                              {formatDateTime(n.createdAt)}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {permissions.canUsePOS && activeSection !== 'pos' && (
              <button
                type="button"
                onClick={() => onNavigate('pos')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                New Sale
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>

      {profileOpen && <ProfileModal onClose={() => setProfileOpen(false)} />}
    </div>
  );
}

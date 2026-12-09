import { useState } from 'react';
import { AuthViews } from './components/AuthViews';
import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { KitechLogo } from './components/KitechLogo';
import { OnboardingView } from './components/OnboardingView';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { BusinessProvider, useBusiness } from './contexts/BusinessContext';
import { CustomersPage } from './pages/CustomersPage';
import { DashboardPage } from './pages/DashboardPage';
import { DebtManagementPage } from './pages/DebtManagementPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { InventoryPage } from './pages/InventoryPage';
import { PosPage } from './pages/PosPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { TransactionsPage } from './pages/TransactionsPage';
import type { NavSection } from './types/kitech';

function KitechAppInner() {
  const { user, loading, needsEmailVerification } = useAuth();
  const { business, loadingBusiness, permissions } = useBusiness();
  const [section, setSection] = useState<NavSection>('dashboard');

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4">
        <KitechLogo />
        <p className="text-xs font-medium text-slate-500">Loading workspace...</p>
      </div>
    );
  }

  if (!user || needsEmailVerification) {
    return <AuthViews />;
  }

  if (loadingBusiness) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4">
        <KitechLogo />
        <p className="text-xs font-medium text-slate-500">Preparing your store data...</p>
      </div>
    );
  }

  if (!business) {
    return <OnboardingView />;
  }

  // Enforce RBAC route guards gracefully
  const safeSection: NavSection =
    (section === 'expenses' && !permissions.canManageExpenses) ||
    (section === 'reports' && !permissions.canViewReports) ||
    (section === 'settings' && !permissions.canManageSettings)
      ? 'dashboard'
      : section;

  return (
    <AppShell activeSection={safeSection} onNavigate={setSection}>
      {safeSection === 'dashboard' && <DashboardPage onNavigate={setSection} />}
      {safeSection === 'pos' && <PosPage />}
      {safeSection === 'debts' && <DebtManagementPage />}
      {safeSection === 'customers' && <CustomersPage />}
      {safeSection === 'inventory' && <InventoryPage />}
      {safeSection === 'expenses' && <ExpensesPage />}
      {safeSection === 'transactions' && <TransactionsPage />}
      {safeSection === 'reports' && <ReportsPage />}
      {safeSection === 'settings' && <SettingsPage />}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BusinessProvider>
          <KitechAppInner />
        </BusinessProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

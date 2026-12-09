import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { generateId } from '../lib/formatters';
import { clearSampleDataForBusiness, seedSampleDataForBusiness } from '../lib/sampleData';
import type {
  AppNotification,
  Business,
  BusinessMember,
  Customer,
  Debt,
  Expense,
  PaymentRecord,
  Product,
  Sale,
  SaleItem,
  StaffInvite,
  UserRole,
} from '../types/kitech';
import { ROLE_PERMISSIONS } from '../types/kitech';
import { useAuth } from './AuthContext';

interface BusinessContextValue {
  business: Business | null;
  businesses: Business[];
  member: BusinessMember | null;
  role: UserRole;
  permissions: (typeof ROLE_PERMISSIONS)[UserRole];
  pendingInvites: StaffInvite[];
  loadingBusiness: boolean;
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  saleItems: SaleItem[];
  debts: Debt[];
  payments: PaymentRecord[];
  expenses: Expense[];
  notifications: AppNotification[];
  members: BusinessMember[];
  staffInvites: StaffInvite[];
  dataMode: 'all' | 'live';
  setDataMode: (mode: 'all' | 'live') => void;
  createBusiness: (input: {
    name: string;
    phone: string;
    address: string;
    email: string;
    currencySymbol: string;
    currencyCode: string;
    taxEnabled: boolean;
    taxRate: number;
    loadSampleData: boolean;
  }) => Promise<void>;
  acceptInvite: (invite: StaffInvite) => Promise<void>;
  switchBusiness: (businessId: string) => Promise<void>;
  clearDemoData: () => Promise<number>;
  reseedDemoData: () => Promise<void>;
}

const BusinessContext = createContext<BusinessContextValue | null>(null);

export function BusinessProvider({ children }: { children: React.ReactNode }) {
  const { user, profile, needsEmailVerification } = useAuth();
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [activeBusinessId, setActiveBusinessId] = useState<string>('');
  const [business, setBusiness] = useState<Business | null>(null);
  const [member, setMember] = useState<BusinessMember | null>(null);
  const [pendingInvites, setPendingInvites] = useState<StaffInvite[]>([]);
  const [loadingBusiness, setLoadingBusiness] = useState(true);
  const [dataMode, setDataMode] = useState<'all' | 'live'>('all');

  const [rawProducts, setRawProducts] = useState<Product[]>([]);
  const [rawCustomers, setRawCustomers] = useState<Customer[]>([]);
  const [rawSales, setRawSales] = useState<Sale[]>([]);
  const [rawSaleItems, setRawSaleItems] = useState<SaleItem[]>([]);
  const [rawDebts, setRawDebts] = useState<Debt[]>([]);
  const [rawPayments, setRawPayments] = useState<PaymentRecord[]>([]);
  const [rawExpenses, setRawExpenses] = useState<Expense[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [members, setMembers] = useState<BusinessMember[]>([]);
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);

  // Discover businesses owned by user or joined via defaultBusinessId / pending invites
  useEffect(() => {
    if (!user || needsEmailVerification) {
      setBusinesses([]);
      setActiveBusinessId('');
      setBusiness(null);
      setMember(null);
      setPendingInvites([]);
      setLoadingBusiness(false);
      return;
    }

    let cancelled = false;
    const loadUserWorkspaces = async () => {
      setLoadingBusiness(true);
      try {
        const found: Business[] = [];
        const emailLower = (user.email || '').toLowerCase();
        const isSuperAdminEmail =
          emailLower === 'kitechworksys@gmail.com' || emailLower === 'eedrisoyeniyi@gmail.com';
        const ownedSnap = await getDocs(
          isSuperAdminEmail
            ? collection(db, 'businesses')
            : query(collection(db, 'businesses'), where('ownerId', '==', user.uid))
        );
        ownedSnap.forEach((d) => found.push(d.data() as Business));

        if (profile?.defaultBusinessId && !found.some((b) => b.businessId === profile.defaultBusinessId)) {
          const bSnap = await getDoc(doc(db, 'businesses', profile.defaultBusinessId));
          if (bSnap.exists()) {
            found.push(bSnap.data() as Business);
          }
        }

        // Check pending staff invites by email
        if (user.email) {
          try {
            const invSnap = await getDocs(
              query(
                collectionGroup(db, 'staffInvites'),
                where('email', '==', user.email.toLowerCase())
              )
            );
            const invList: StaffInvite[] = [];
            invSnap.forEach((d) => {
              const data = d.data() as StaffInvite;
              if (data.status === 'pending') invList.push(data);
            });
            if (!cancelled) setPendingInvites(invList);
          } catch {
            if (!cancelled) setPendingInvites([]);
          }
        }

        if (!cancelled) {
          setBusinesses(found);
          const chosen =
            (profile?.defaultBusinessId && found.some((b) => b.businessId === profile.defaultBusinessId)
              ? profile.defaultBusinessId
              : found[0]?.businessId) || '';
          setActiveBusinessId(chosen);
          setLoadingBusiness(false);
        }
      } catch (error) {
        if (!cancelled) setLoadingBusiness(false);
        handleFirestoreError(error, OperationType.GET, 'businesses');
      }
    };

    loadUserWorkspaces();
    return () => {
      cancelled = true;
    };
  }, [user?.uid, needsEmailVerification, profile?.defaultBusinessId]);

  // Subscribe to active business, current member role, and business subcollections
  useEffect(() => {
    if (!user || needsEmailVerification || !activeBusinessId) {
      setBusiness(null);
      setMember(null);
      setRawProducts([]);
      setRawCustomers([]);
      setRawSales([]);
      setRawSaleItems([]);
      setRawDebts([]);
      setRawPayments([]);
      setRawExpenses([]);
      setNotifications([]);
      setMembers([]);
      setStaffInvites([]);
      return;
    }

    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'businesses', activeBusinessId),
        (snap) => {
          if (snap.exists()) setBusiness(snap.data() as Business);
        },
        (err) => handleFirestoreError(err, OperationType.GET, `businesses/${activeBusinessId}`)
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, `businesses/${activeBusinessId}/members`, user.uid),
        (snap) => {
          if (snap.exists()) {
            setMember(snap.data() as BusinessMember);
          }
        },
        (err) =>
          handleFirestoreError(err, OperationType.GET, `businesses/${activeBusinessId}/members/${user.uid}`)
      )
    );

    const subListener = <T,>(
      colName: string,
      setter: (items: T[]) => void,
      orderField?: string
    ) => {
      const path = `businesses/${activeBusinessId}/${colName}`;
      const q = orderField
        ? query(collection(db, path), orderBy(orderField, 'desc'))
        : collection(db, path);
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            setter(snap.docs.map((d) => d.data() as T));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, path)
        )
      );
    };

    subListener<Product>('products', setRawProducts, 'createdAt');
    subListener<Customer>('customers', setRawCustomers, 'createdAt');
    subListener<Sale>('sales', setRawSales, 'createdAt');
    subListener<SaleItem>('saleItems', setRawSaleItems, 'createdAt');
    subListener<Debt>('debts', setRawDebts, 'createdAt');
    subListener<PaymentRecord>('payments', setRawPayments, 'createdAt');
    subListener<AppNotification>('notifications', setNotifications, 'createdAt');
    subListener<BusinessMember>('members', setMembers);

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user?.uid, needsEmailVerification, activeBusinessId]);

  const role: UserRole = useMemo(() => {
    const emailLower = (user?.email || '').toLowerCase();
    if (emailLower === 'kitechworksys@gmail.com' || emailLower === 'eedrisoyeniyi@gmail.com') {
      return 'super_admin';
    }
    return member?.role || 'attendant';
  }, [user?.email, member]);

  const permissions = ROLE_PERMISSIONS[role];

  // Conditionally attach manager-only listeners (expenses, staffInvites) once role is resolved
  useEffect(() => {
    if (!user || needsEmailVerification || !activeBusinessId) return;
    if (!permissions.canManageExpenses && !permissions.canManageStaff) {
      setRawExpenses([]);
      setStaffInvites([]);
      return;
    }

    const unsubs: (() => void)[] = [];
    if (permissions.canManageExpenses) {
      const expPath = `businesses/${activeBusinessId}/expenses`;
      unsubs.push(
        onSnapshot(
          query(collection(db, expPath), orderBy('createdAt', 'desc')),
          (snap) => setRawExpenses(snap.docs.map((d) => d.data() as Expense)),
          (err) => handleFirestoreError(err, OperationType.LIST, expPath)
        )
      );
    }
    if (permissions.canManageStaff || permissions.canManageExpenses) {
      const invPath = `businesses/${activeBusinessId}/staffInvites`;
      unsubs.push(
        onSnapshot(
          collection(db, invPath),
          (snap) => setStaffInvites(snap.docs.map((d) => d.data() as StaffInvite)),
          (err) => handleFirestoreError(err, OperationType.LIST, invPath)
        )
      );
    }
    return () => unsubs.forEach((u) => u());
  }, [user?.uid, needsEmailVerification, activeBusinessId, permissions.canManageExpenses, permissions.canManageStaff]);

  const filterByMode = <T extends { isSample: boolean }>(list: T[]): T[] =>
    dataMode === 'live' ? list.filter((i) => !i.isSample) : list;

  const products = useMemo(() => filterByMode(rawProducts), [rawProducts, dataMode]);
  const customers = useMemo(() => filterByMode(rawCustomers), [rawCustomers, dataMode]);
  const sales = useMemo(() => filterByMode(rawSales), [rawSales, dataMode]);
  const saleItems = useMemo(() => filterByMode(rawSaleItems), [rawSaleItems, dataMode]);
  const debts = useMemo(() => filterByMode(rawDebts), [rawDebts, dataMode]);
  const payments = useMemo(() => filterByMode(rawPayments), [rawPayments, dataMode]);
  const expenses = useMemo(() => filterByMode(rawExpenses), [rawExpenses, dataMode]);

  const createBusiness: BusinessContextValue['createBusiness'] = async (input) => {
    if (!user) return;
    const bizId = generateId('biz');
    const now = serverTimestamp();
    const newBiz: Business = {
      businessId: bizId,
      name: input.name.trim(),
      tagline: 'Smart Sales. Easy Payments. Better Business.',
      address: input.address.trim(),
      phone: input.phone.trim(),
      email: input.email.trim() || user.email || '',
      logoUrl: '',
      currencySymbol: input.currencySymbol || '₦',
      currencyCode: input.currencyCode || 'NGN',
      taxEnabled: input.taxEnabled,
      taxRate: Number(input.taxRate) || 0,
      receiptFooter: 'Thank you for your patronage! Powered by KitechPOS.',
      paymentMethods: ['Cash', 'Bank Transfer', 'POS Terminal', 'Part Payment', 'Credit / Pay Later'],
      ownerId: user.uid,
      createdAt: now,
      updatedAt: now,
    };

    const ownerName = profile?.fullName || user.displayName || 'Business Owner';
    const initialRole: UserRole =
      user.email === 'eedrisoyeniyi@gmail.com' ? 'owner' : 'owner';

    const newMember: BusinessMember = {
      uid: user.uid,
      businessId: bizId,
      email: user.email || '',
      fullName: ownerName,
      phone: profile?.phone || input.phone.trim(),
      role: initialRole,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'businesses', bizId), newBiz);
      batch.set(doc(db, `businesses/${bizId}/members`, user.uid), newMember);
      batch.update(doc(db, 'users', user.uid), {
        defaultBusinessId: bizId,
        updatedAt: now,
      });
      await batch.commit();

      if (input.loadSampleData) {
        await seedSampleDataForBusiness(bizId, user.uid, ownerName);
      }

      setBusinesses((prev) => [...prev, newBiz]);
      setActiveBusinessId(bizId);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `businesses/${bizId}`);
    }
  };

  const acceptInvite = async (invite: StaffInvite) => {
    if (!user) return;
    const now = serverTimestamp();
    const memberName = profile?.fullName || user.displayName || invite.fullName;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, `businesses/${invite.businessId}/staffInvites`, invite.inviteId), {
        status: 'accepted',
        updatedAt: now,
      });
      batch.set(doc(db, `businesses/${invite.businessId}/members`, user.uid), {
        uid: user.uid,
        businessId: invite.businessId,
        email: user.email || invite.email,
        fullName: memberName,
        phone: profile?.phone || '',
        role: invite.role,
        status: 'active',
        inviteId: invite.inviteId,
        createdAt: now,
        updatedAt: now,
      });
      batch.update(doc(db, 'users', user.uid), {
        defaultBusinessId: invite.businessId,
        updatedAt: now,
      });
      await batch.commit();

      const bizSnap = await getDoc(doc(db, 'businesses', invite.businessId));
      if (bizSnap.exists()) {
        const bData = bizSnap.data() as Business;
        setBusinesses((prev) =>
          prev.some((x) => x.businessId === bData.businessId) ? prev : [...prev, bData]
        );
      }
      setPendingInvites((prev) => prev.filter((i) => i.inviteId !== invite.inviteId));
      setActiveBusinessId(invite.businessId);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `businesses/${invite.businessId}/members/${user.uid}`);
    }
  };

  const switchBusiness = async (businessId: string) => {
    if (!user) return;
    setActiveBusinessId(businessId);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        defaultBusinessId: businessId,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const clearDemoData = async () => {
    if (!activeBusinessId) return 0;
    return clearSampleDataForBusiness(activeBusinessId);
  };

  const reseedDemoData = async () => {
    if (!activeBusinessId || !user) return;
    await seedSampleDataForBusiness(
      activeBusinessId,
      user.uid,
      member?.fullName || profile?.fullName || user.displayName || 'Owner'
    );
  };

  return (
    <BusinessContext.Provider
      value={{
        business,
        businesses,
        member,
        role,
        permissions,
        pendingInvites,
        loadingBusiness,
        products,
        customers,
        sales,
        saleItems,
        debts,
        payments,
        expenses,
        notifications,
        members,
        staffInvites,
        dataMode,
        setDataMode,
        createBusiness,
        acceptInvite,
        switchBusiness,
        clearDemoData,
        reseedDemoData,
      }}
    >
      {children}
    </BusinessContext.Provider>
  );
}

export function useBusiness() {
  const ctx = useContext(BusinessContext);
  if (!ctx) throw new Error('useBusiness must be used inside BusinessProvider');
  return ctx;
}

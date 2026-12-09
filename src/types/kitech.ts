export type UserRole = 'super_admin' | 'owner' | 'manager' | 'attendant';

export type PaymentMethod =
  | 'Cash'
  | 'Bank Transfer'
  | 'POS Terminal'
  | 'Part Payment'
  | 'Credit / Pay Later';

export type SettlementMethod = 'Cash' | 'Bank Transfer' | 'POS Terminal';

export type SalePaymentStatus = 'Paid' | 'Partially Paid' | 'Credit' | 'Refunded';

export type DebtStatus = 'Paid' | 'Partially Paid' | 'Unpaid' | 'Overdue';

export type ExpenseCategory =
  | 'Transportation'
  | 'Electricity'
  | 'Staff Salaries'
  | 'Rent'
  | 'Maintenance'
  | 'Miscellaneous';

export type NotificationType =
  | 'low_stock'
  | 'out_of_stock'
  | 'debt_due'
  | 'debt_overdue'
  | 'sale_completed'
  | 'payment_received';

export interface UserProfile {
  uid: string;
  email: string;
  fullName: string;
  phone?: string;
  defaultBusinessId?: string;
  photoUrl?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Business {
  businessId: string;
  name: string;
  tagline?: string;
  address?: string;
  phone?: string;
  email?: string;
  logoUrl?: string;
  currencySymbol: string;
  currencyCode: string;
  taxEnabled: boolean;
  taxRate: number;
  receiptFooter?: string;
  paymentMethods: string[];
  ownerId: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface BusinessMember {
  uid: string;
  businessId: string;
  email: string;
  fullName: string;
  phone?: string;
  role: UserRole;
  status: 'active' | 'inactive';
  inviteId?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface StaffInvite {
  inviteId: string;
  businessId: string;
  email: string;
  fullName: string;
  role: 'owner' | 'manager' | 'attendant';
  status: 'pending' | 'accepted';
  invitedBy: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Product {
  productId: string;
  businessId: string;
  name: string;
  sku?: string;
  barcode?: string;
  category: string;
  purchasePrice: number;
  sellingPrice: number;
  quantity: number;
  minStockLevel: number;
  imageUrl?: string;
  isSample: boolean;
  createdBy: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Customer {
  customerId: string;
  businessId: string;
  customerCode: string;
  fullName: string;
  phone: string;
  email?: string;
  address?: string;
  totalPurchases: number;
  totalOwed: number;
  totalPaid: number;
  outstandingBalance: number;
  lastPaymentDate?: string;
  isSample: boolean;
  createdBy: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Sale {
  saleId: string;
  businessId: string;
  transactionCode: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  itemsSummary: string;
  itemCount: number;
  subtotal: number;
  discount: number;
  taxAmount: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  paymentMethod: PaymentMethod;
  paymentStatus: SalePaymentStatus;
  notes?: string;
  cashierId: string;
  cashierName: string;
  isSample: boolean;
  createdAt?: any;
  updatedAt?: any;
}

export interface SaleItem {
  saleItemId: string;
  businessId: string;
  saleId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  lineTotal: number;
  isSample: boolean;
  createdBy: string;
  createdAt?: any;
}

export interface Debt {
  debtId: string;
  businessId: string;
  debtCode: string;
  saleId?: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  itemsSummary: string;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  dueDate: string;
  status: DebtStatus;
  notes?: string;
  lastPaymentDate?: string;
  isSample: boolean;
  createdBy: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface PaymentRecord {
  paymentId: string;
  businessId: string;
  paymentCode: string;
  debtId?: string;
  saleId?: string;
  customerId: string;
  customerName: string;
  amount: number;
  paymentMethod: SettlementMethod;
  notes?: string;
  recordedBy: string;
  recordedByName: string;
  isSample: boolean;
  createdAt?: any;
}

export interface Expense {
  expenseId: string;
  businessId: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string;
  description?: string;
  paymentMethod: SettlementMethod;
  isSample: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface AppNotification {
  notificationId: string;
  businessId: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  relatedId?: string;
  createdBy: string;
  createdAt?: any;
  updatedAt?: any;
}

// Synchronized validation boundaries from firebase-blueprint.json
export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  ID_MAX: 128,
  NAME_MAX: 120,
  PRODUCT_NAME_MAX: 140,
  EMAIL_MAX: 160,
  PHONE_MAX: 40,
  ADDRESS_MAX: 250,
  NOTES_MAX: 500,
  IMAGE_URL_MAX: 100000,
};

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  owner: 'Business Owner',
  manager: 'Manager',
  attendant: 'Sales Attendant',
};

export const ROLE_PERMISSIONS: Record<
  UserRole,
  {
    canManageSettings: boolean;
    canManageStaff: boolean;
    canManageExpenses: boolean;
    canViewReports: boolean;
    canManageInventory: boolean;
    canDeleteRecords: boolean;
    canRefundSales: boolean;
    canUsePOS: boolean;
    canManageDebts: boolean;
    canManageCustomers: boolean;
  }
> = {
  super_admin: {
    canManageSettings: true,
    canManageStaff: true,
    canManageExpenses: true,
    canViewReports: true,
    canManageInventory: true,
    canDeleteRecords: true,
    canRefundSales: true,
    canUsePOS: true,
    canManageDebts: true,
    canManageCustomers: true,
  },
  owner: {
    canManageSettings: true,
    canManageStaff: true,
    canManageExpenses: true,
    canViewReports: true,
    canManageInventory: true,
    canDeleteRecords: true,
    canRefundSales: true,
    canUsePOS: true,
    canManageDebts: true,
    canManageCustomers: true,
  },
  manager: {
    canManageSettings: false,
    canManageStaff: false,
    canManageExpenses: true,
    canViewReports: true,
    canManageInventory: true,
    canDeleteRecords: false,
    canRefundSales: true,
    canUsePOS: true,
    canManageDebts: true,
    canManageCustomers: true,
  },
  attendant: {
    canManageSettings: false,
    canManageStaff: false,
    canManageExpenses: false,
    canViewReports: false,
    canManageInventory: false,
    canDeleteRecords: false,
    canRefundSales: false,
    canUsePOS: true,
    canManageDebts: true,
    canManageCustomers: true,
  },
};

export type NavSection =
  | 'dashboard'
  | 'pos'
  | 'debts'
  | 'customers'
  | 'inventory'
  | 'expenses'
  | 'transactions'
  | 'reports'
  | 'settings';

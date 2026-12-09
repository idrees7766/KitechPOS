import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

function daysAgoIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function daysFromNowIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function compactDate(iso: string): string {
  return iso.replace(/-/g, '');
}

export async function seedSampleDataForBusiness(
  businessId: string,
  userId: string,
  userName: string
): Promise<void> {
  const path = `businesses/${businessId}`;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    const products = [
      {
        productId: 'smp_prod_oil',
        name: 'Devon Vegetable Cooking Oil 2L',
        sku: 'GRO-101',
        barcode: '6154000100112',
        category: 'Groceries & Oils',
        purchasePrice: 4800,
        sellingPrice: 5800,
        quantity: 34,
        minStockLevel: 10,
        imageUrl: '/src/assets/images/product_cooking_oil_1796315439246.jpg',
      },
      {
        productId: 'smp_prod_rice',
        name: 'Golden Harvest Long Grain Rice 10kg',
        sku: 'GRO-102',
        barcode: '6154000100129',
        category: 'Grains & Staples',
        purchasePrice: 14500,
        sellingPrice: 17200,
        quantity: 18,
        minStockLevel: 8,
        imageUrl: '/src/assets/images/product_rice_bag_1796315441026.jpg',
      },
      {
        productId: 'smp_prod_milk',
        name: 'Evaporated Full Cream Milk (6-Pack)',
        sku: 'DAI-201',
        barcode: '6154000100136',
        category: 'Dairy & Beverages',
        purchasePrice: 3600,
        sellingPrice: 4400,
        quantity: 6,
        minStockLevel: 12,
        imageUrl: '/src/assets/images/product_milk_tins_1796315440109.jpg',
      },
      {
        productId: 'smp_prod_powerbank',
        name: 'Anker 20,000mAh Fast Power Bank',
        sku: 'ELC-301',
        barcode: '6154000100143',
        category: 'Electronics',
        purchasePrice: 22000,
        sellingPrice: 28500,
        quantity: 11,
        minStockLevel: 5,
        imageUrl: '/src/assets/images/product_power_bank_1796315441064.jpg',
      },
      {
        productId: 'smp_prod_semo',
        name: 'Golden Penny Semovita 5kg',
        sku: 'GRO-103',
        barcode: '6154000100150',
        category: 'Grains & Staples',
        purchasePrice: 5400,
        sellingPrice: 6500,
        quantity: 4,
        minStockLevel: 10,
        imageUrl: '',
      },
      {
        productId: 'smp_prod_sugar',
        name: 'Refined Granulated Sugar 1kg',
        sku: 'GRO-104',
        barcode: '6154000100167',
        category: 'Groceries & Oils',
        purchasePrice: 1350,
        sellingPrice: 1750,
        quantity: 0,
        minStockLevel: 15,
        imageUrl: '',
      },
      {
        productId: 'smp_prod_water',
        name: 'Table Water Pack (12 x 75cl)',
        sku: 'DAI-202',
        barcode: '6154000100174',
        category: 'Dairy & Beverages',
        purchasePrice: 1600,
        sellingPrice: 2200,
        quantity: 48,
        minStockLevel: 15,
        imageUrl: '',
      },
      {
        productId: 'smp_prod_charger',
        name: 'USB-C 30W Fast Wall Adapter',
        sku: 'ELC-302',
        barcode: '6154000100181',
        category: 'Electronics',
        purchasePrice: 5500,
        sellingPrice: 7800,
        quantity: 19,
        minStockLevel: 6,
        imageUrl: '',
      },
    ];

    for (const p of products) {
      batch.set(doc(db, `businesses/${businessId}/products`, p.productId), {
        ...p,
        businessId,
        isSample: true,
        createdBy: userId,
        createdAt: now,
        updatedAt: now,
      });
    }

    const customers = [
      {
        customerId: 'smp_cus_1',
        customerCode: 'CUS-1001',
        fullName: 'Adebayo Ogunleye',
        phone: '+2348034512890',
        email: 'adebayo.ogunleye@example.com',
        address: '14 Allen Avenue, Ikeja, Lagos',
        totalPurchases: 86000,
        totalOwed: 51600,
        totalPaid: 54400,
        outstandingBalance: 31600,
        lastPaymentDate: daysAgoIso(3),
      },
      {
        customerId: 'smp_cus_2',
        customerCode: 'CUS-1002',
        fullName: 'Chidinma Okafor',
        phone: '+2348091124578',
        email: 'chidinma.okafor@example.com',
        address: '28 Admiralty Way, Lekki Phase 1, Lagos',
        totalPurchases: 45700,
        totalOwed: 28500,
        totalPaid: 17200,
        outstandingBalance: 28500,
        lastPaymentDate: daysAgoIso(7),
      },
      {
        customerId: 'smp_cus_3',
        customerCode: 'CUS-1003',
        fullName: 'Ibrahim Musa',
        phone: '+2347063321904',
        email: 'ibrahim.musa@example.com',
        address: '9 Aminu Kano Crescent, Wuse II, Abuja',
        totalPurchases: 34400,
        totalOwed: 17200,
        totalPaid: 34400,
        outstandingBalance: 0,
        lastPaymentDate: daysAgoIso(1),
      },
      {
        customerId: 'smp_cus_4',
        customerCode: 'CUS-1004',
        fullName: 'Funke Adeyemi',
        phone: '+2348127893310',
        email: 'funke.adeyemi@example.com',
        address: '5 Ring Road, Ibadan, Oyo',
        totalPurchases: 24600,
        totalOwed: 24600,
        totalPaid: 10000,
        outstandingBalance: 14600,
        lastPaymentDate: daysAgoIso(5),
      },
    ];

    for (const c of customers) {
      batch.set(doc(db, `businesses/${businessId}/customers`, c.customerId), {
        ...c,
        businessId,
        isSample: true,
        createdBy: userId,
        createdAt: now,
        updatedAt: now,
      });
    }

    const salesData = [
      {
        saleId: 'smp_sale_1',
        transactionCode: `KTP-${compactDate(daysAgoIso(0))}-101`,
        customerId: 'smp_cus_3',
        customerName: 'Ibrahim Musa',
        customerPhone: '+2347063321904',
        itemsSummary: 'Golden Harvest Long Grain Rice 10kg x2',
        itemCount: 2,
        subtotal: 34400,
        discount: 0,
        taxAmount: 0,
        totalAmount: 34400,
        amountPaid: 34400,
        balanceDue: 0,
        paymentMethod: 'Bank Transfer',
        paymentStatus: 'Paid',
        notes: 'Settled via instant transfer',
        lineItems: [
          {
            saleItemId: 'smp_si_1',
            productId: 'smp_prod_rice',
            productName: 'Golden Harvest Long Grain Rice 10kg',
            quantity: 2,
            unitPrice: 17200,
            costPrice: 14500,
            lineTotal: 34400,
          },
        ],
      },
      {
        saleId: 'smp_sale_2',
        transactionCode: `KTP-${compactDate(daysAgoIso(0))}-102`,
        customerId: 'walk-in',
        customerName: 'Walk-in Customer',
        customerPhone: '',
        itemsSummary: 'Devon Vegetable Cooking Oil 2L x2, Table Water Pack x3',
        itemCount: 5,
        subtotal: 18200,
        discount: 200,
        taxAmount: 0,
        totalAmount: 18000,
        amountPaid: 18000,
        balanceDue: 0,
        paymentMethod: 'POS Terminal',
        paymentStatus: 'Paid',
        notes: 'Counter checkout',
        lineItems: [
          {
            saleItemId: 'smp_si_2a',
            productId: 'smp_prod_oil',
            productName: 'Devon Vegetable Cooking Oil 2L',
            quantity: 2,
            unitPrice: 5800,
            costPrice: 4800,
            lineTotal: 11600,
          },
          {
            saleItemId: 'smp_si_2b',
            productId: 'smp_prod_water',
            productName: 'Table Water Pack (12 x 75cl)',
            quantity: 3,
            unitPrice: 2200,
            costPrice: 1600,
            lineTotal: 6600,
          },
        ],
      },
      {
        saleId: 'smp_sale_3',
        transactionCode: `KTP-${compactDate(daysAgoIso(2))}-103`,
        customerId: 'smp_cus_1',
        customerName: 'Adebayo Ogunleye',
        customerPhone: '+2348034512890',
        itemsSummary: 'Golden Harvest Rice 10kg x3',
        itemCount: 3,
        subtotal: 51600,
        discount: 0,
        taxAmount: 0,
        totalAmount: 51600,
        amountPaid: 20000,
        balanceDue: 31600,
        paymentMethod: 'Part Payment',
        paymentStatus: 'Partially Paid',
        notes: 'Balance promised Friday',
        lineItems: [
          {
            saleItemId: 'smp_si_3',
            productId: 'smp_prod_rice',
            productName: 'Golden Harvest Long Grain Rice 10kg',
            quantity: 3,
            unitPrice: 17200,
            costPrice: 14500,
            lineTotal: 51600,
          },
        ],
      },
      {
        saleId: 'smp_sale_4',
        transactionCode: `KTP-${compactDate(daysAgoIso(4))}-104`,
        customerId: 'smp_cus_2',
        customerName: 'Chidinma Okafor',
        customerPhone: '+2348091124578',
        itemsSummary: 'Anker 20,000mAh Fast Power Bank x1',
        itemCount: 1,
        subtotal: 28500,
        discount: 0,
        taxAmount: 0,
        totalAmount: 28500,
        amountPaid: 0,
        balanceDue: 28500,
        paymentMethod: 'Credit / Pay Later',
        paymentStatus: 'Credit',
        notes: 'Corporate credit purchase',
        lineItems: [
          {
            saleItemId: 'smp_si_4',
            productId: 'smp_prod_powerbank',
            productName: 'Anker 20,000mAh Fast Power Bank',
            quantity: 1,
            unitPrice: 28500,
            costPrice: 22000,
            lineTotal: 28500,
          },
        ],
      },
      {
        saleId: 'smp_sale_5',
        transactionCode: `KTP-${compactDate(daysAgoIso(6))}-105`,
        customerId: 'smp_cus_4',
        customerName: 'Funke Adeyemi',
        customerPhone: '+2348127893310',
        itemsSummary: 'Devon Oil 2L x2, Golden Penny Semovita 5kg x2',
        itemCount: 4,
        subtotal: 24600,
        discount: 0,
        taxAmount: 0,
        totalAmount: 24600,
        amountPaid: 10000,
        balanceDue: 14600,
        paymentMethod: 'Part Payment',
        paymentStatus: 'Partially Paid',
        notes: 'Overdue balance follow-up needed',
        lineItems: [
          {
            saleItemId: 'smp_si_5a',
            productId: 'smp_prod_oil',
            productName: 'Devon Vegetable Cooking Oil 2L',
            quantity: 2,
            unitPrice: 5800,
            costPrice: 4800,
            lineTotal: 11600,
          },
          {
            saleItemId: 'smp_si_5b',
            productId: 'smp_prod_semo',
            productName: 'Golden Penny Semovita 5kg',
            quantity: 2,
            unitPrice: 6500,
            costPrice: 5400,
            lineTotal: 13000,
          },
        ],
      },
      {
        saleId: 'smp_sale_6',
        transactionCode: `KTP-${compactDate(daysAgoIso(9))}-106`,
        customerId: 'walk-in',
        customerName: 'Walk-in Customer',
        customerPhone: '',
        itemsSummary: 'USB-C 30W Fast Wall Adapter x3, Evaporated Milk x4',
        itemCount: 7,
        subtotal: 41000,
        discount: 0,
        taxAmount: 0,
        totalAmount: 41000,
        amountPaid: 41000,
        balanceDue: 0,
        paymentMethod: 'Cash',
        paymentStatus: 'Paid',
        notes: 'Cash counter sale',
        lineItems: [
          {
            saleItemId: 'smp_si_6a',
            productId: 'smp_prod_charger',
            productName: 'USB-C 30W Fast Wall Adapter',
            quantity: 3,
            unitPrice: 7800,
            costPrice: 5500,
            lineTotal: 23400,
          },
          {
            saleItemId: 'smp_si_6b',
            productId: 'smp_prod_milk',
            productName: 'Evaporated Full Cream Milk (6-Pack)',
            quantity: 4,
            unitPrice: 4400,
            costPrice: 3600,
            lineTotal: 17600,
          },
        ],
      },
    ];

    for (const s of salesData) {
      const { lineItems, ...saleDoc } = s;
      batch.set(doc(db, `businesses/${businessId}/sales`, s.saleId), {
        ...saleDoc,
        businessId,
        cashierId: userId,
        cashierName: userName,
        isSample: true,
        createdAt: now,
        updatedAt: now,
      });
      for (const li of lineItems) {
        batch.set(doc(db, `businesses/${businessId}/saleItems`, li.saleItemId), {
          ...li,
          saleId: s.saleId,
          businessId,
          isSample: true,
          createdBy: userId,
          createdAt: now,
        });
      }
    }

    const debts = [
      {
        debtId: 'smp_debt_1',
        debtCode: 'DBT-2001',
        saleId: 'smp_sale_3',
        customerId: 'smp_cus_1',
        customerName: 'Adebayo Ogunleye',
        customerPhone: '+2348034512890',
        itemsSummary: 'Golden Harvest Rice 10kg x3',
        totalAmount: 51600,
        amountPaid: 20000,
        balanceDue: 31600,
        dueDate: daysFromNowIso(5),
        status: 'Partially Paid',
        notes: 'Paid ₦20,000 upfront via transfer',
        lastPaymentDate: daysAgoIso(3),
      },
      {
        debtId: 'smp_debt_2',
        debtCode: 'DBT-2002',
        saleId: 'smp_sale_4',
        customerId: 'smp_cus_2',
        customerName: 'Chidinma Okafor',
        customerPhone: '+2348091124578',
        itemsSummary: 'Anker 20,000mAh Fast Power Bank x1',
        totalAmount: 28500,
        amountPaid: 0,
        balanceDue: 28500,
        dueDate: daysFromNowIso(3),
        status: 'Unpaid',
        notes: 'Net-7 invoice',
        lastPaymentDate: '',
      },
      {
        debtId: 'smp_debt_3',
        debtCode: 'DBT-2003',
        saleId: 'smp_sale_5',
        customerId: 'smp_cus_4',
        customerName: 'Funke Adeyemi',
        customerPhone: '+2348127893310',
        itemsSummary: 'Devon Oil 2L x2, Golden Penny Semovita 5kg x2',
        totalAmount: 24600,
        amountPaid: 10000,
        balanceDue: 14600,
        dueDate: daysAgoIso(2),
        status: 'Overdue',
        notes: 'Due 2 days ago — send WhatsApp reminder',
        lastPaymentDate: daysAgoIso(5),
      },
      {
        debtId: 'smp_debt_4',
        debtCode: 'DBT-2004',
        saleId: 'smp_sale_1',
        customerId: 'smp_cus_3',
        customerName: 'Ibrahim Musa',
        customerPhone: '+2347063321904',
        itemsSummary: 'Golden Harvest Rice 10kg x1 (Cleared)',
        totalAmount: 17200,
        amountPaid: 17200,
        balanceDue: 0,
        dueDate: daysAgoIso(1),
        status: 'Paid',
        notes: 'Fully cleared on schedule',
        lastPaymentDate: daysAgoIso(1),
      },
    ];

    for (const d of debts) {
      batch.set(doc(db, `businesses/${businessId}/debts`, d.debtId), {
        ...d,
        businessId,
        isSample: true,
        createdBy: userId,
        createdAt: now,
        updatedAt: now,
      });
    }

    const payments = [
      {
        paymentId: 'smp_pay_1',
        paymentCode: 'PAY-3001',
        debtId: 'smp_debt_1',
        saleId: 'smp_sale_3',
        customerId: 'smp_cus_1',
        customerName: 'Adebayo Ogunleye',
        amount: 20000,
        paymentMethod: 'Bank Transfer',
        notes: 'Initial deposit on rice order',
      },
      {
        paymentId: 'smp_pay_2',
        paymentCode: 'PAY-3002',
        debtId: 'smp_debt_3',
        saleId: 'smp_sale_5',
        customerId: 'smp_cus_4',
        customerName: 'Funke Adeyemi',
        amount: 10000,
        paymentMethod: 'Cash',
        notes: 'Part payment received at counter',
      },
      {
        paymentId: 'smp_pay_3',
        paymentCode: 'PAY-3003',
        debtId: 'smp_debt_4',
        saleId: 'smp_sale_1',
        customerId: 'smp_cus_3',
        customerName: 'Ibrahim Musa',
        amount: 17200,
        paymentMethod: 'POS Terminal',
        notes: 'Final debt clearance',
      },
    ];

    for (const p of payments) {
      batch.set(doc(db, `businesses/${businessId}/payments`, p.paymentId), {
        ...p,
        businessId,
        recordedBy: userId,
        recordedByName: userName,
        isSample: true,
        createdAt: now,
      });
    }

    const expenses = [
      {
        expenseId: 'smp_exp_1',
        title: 'Prepaid Electricity Token (IKEDC)',
        category: 'Electricity',
        amount: 18500,
        expenseDate: daysAgoIso(1),
        description: 'Monthly shop power unit top-up',
        paymentMethod: 'Bank Transfer',
      },
      {
        expenseId: 'smp_exp_2',
        title: 'Wholesale Stock Delivery Van',
        category: 'Transportation',
        amount: 7500,
        expenseDate: daysAgoIso(3),
        description: 'Transporting rice & cooking oil from market',
        paymentMethod: 'Cash',
      },
      {
        expenseId: 'smp_exp_3',
        title: 'POS Printer Thermal Paper Rolls',
        category: 'Maintenance',
        amount: 4200,
        expenseDate: daysAgoIso(5),
        description: 'Box of 20 thermal receipt rolls',
        paymentMethod: 'POS Terminal',
      },
    ];

    for (const e of expenses) {
      batch.set(doc(db, `businesses/${businessId}/expenses`, e.expenseId), {
        ...e,
        businessId,
        isSample: true,
        createdBy: userId,
        createdByName: userName,
        createdAt: now,
        updatedAt: now,
      });
    }

    const notifications = [
      {
        notificationId: 'smp_not_1',
        type: 'out_of_stock',
        title: 'Out of Stock: Refined Granulated Sugar 1kg',
        message: 'Stock reached 0 units. Restock soon to avoid missed counter sales.',
        read: false,
        relatedId: 'smp_prod_sugar',
      },
      {
        notificationId: 'smp_not_2',
        type: 'low_stock',
        title: 'Low Stock: Evaporated Full Cream Milk (6-Pack)',
        message: 'Only 6 units left (minimum threshold: 12 units).',
        read: false,
        relatedId: 'smp_prod_milk',
      },
      {
        notificationId: 'smp_not_3',
        type: 'debt_overdue',
        title: 'Overdue Debt: Funke Adeyemi',
        message: 'Balance of ₦14,600 is past due date. Send a WhatsApp reminder.',
        read: false,
        relatedId: 'smp_debt_3',
      },
    ];

    for (const n of notifications) {
      batch.set(doc(db, `businesses/${businessId}/notifications`, n.notificationId), {
        ...n,
        businessId,
        createdBy: userId,
        createdAt: now,
        updatedAt: now,
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearSampleDataForBusiness(businessId: string): Promise<number> {
  const subcollections = [
    'products',
    'customers',
    'sales',
    'saleItems',
    'debts',
    'payments',
    'expenses',
  ];
  let removedCount = 0;

  try {
    let batch = writeBatch(db);
    let ops = 0;

    for (const colName of subcollections) {
      const colPath = `businesses/${businessId}/${colName}`;
      const snap = await getDocs(query(collection(db, colPath), where('isSample', '==', true)));
      for (const d of snap.docs) {
        batch.delete(d.ref);
        ops++;
        removedCount++;
        if (ops >= 400) {
          await batch.commit();
          batch = writeBatch(db);
          ops = 0;
        }
      }
    }

    if (ops > 0) {
      await batch.commit();
    }
    return removedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `businesses/${businessId}`);
  }
}

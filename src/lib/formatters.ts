import { jsPDF } from 'jspdf';
import type { Business, Debt, PaymentRecord, Sale, SaleItem } from '../types/kitech';

export function formatMoney(amount: number, symbol = '₦'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${safe.toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function toDateObj(val: any): Date {
  if (!val) return new Date();
  if (val instanceof Date) return val;
  if (typeof val.toDate === 'function') return val.toDate();
  if (typeof val.seconds === 'number') return new Date(val.seconds * 1000);
  const parsed = new Date(val);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export function formatDateTime(val: any): string {
  const d = toDateObj(val);
  return d.toLocaleString('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateShort(val: any): string {
  if (!val) return '—';
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
    const [y, m, d] = val.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-NG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }
  const d = toDateObj(val);
  return d.toLocaleDateString('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).substring(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function generateBarcodeValue(): string {
  const base = '615' + Math.floor(100000000 + Math.random() * 899999999).toString();
  let sum = 0;
  for (let i = 0; i < base.length; i++) {
    sum += Number(base[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const check = (10 - (sum % 10)) % 10;
  return base + check.toString();
}

export function buildWhatsAppLink(phone: string, message: string): string {
  let digits = phone.replace(/[^0-9]/g, '');
  if (digits.startsWith('0') && digits.length === 11) {
    digits = '234' + digits.slice(1);
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function computeEffectiveDebtStatus(debt: Debt): Debt['status'] {
  if (debt.balanceDue <= 0) return 'Paid';
  const today = todayIsoDate();
  if (debt.dueDate && debt.dueDate < today) {
    return 'Overdue';
  }
  if (debt.amountPaid > 0) return 'Partially Paid';
  return 'Unpaid';
}

export async function compressImageToDataUrl(file: File, maxDim = 320): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const result = canvas.toDataURL('image/jpeg', 0.78);
        if (result.length > 95000) {
          resolve(canvas.toDataURL('image/jpeg', 0.55));
        } else {
          resolve(result);
        }
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

export function downloadReceiptPdf(
  business: Business,
  sale: Sale,
  items: SaleItem[]
): void {
  const sym = business.currencySymbol || '₦';
  const pdfCurrency = sym === '₦' ? 'NGN ' : sym;
  const docPdf = new jsPDF({ unit: 'mm', format: [80, 200] });
  let y = 10;
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(12);
  docPdf.text(business.name, 40, y, { align: 'center' });
  y += 5;
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(8);
  if (business.address) {
    docPdf.text(business.address.slice(0, 48), 40, y, { align: 'center' });
    y += 4;
  }
  if (business.phone) {
    docPdf.text(`Tel: ${business.phone}`, 40, y, { align: 'center' });
    y += 5;
  }
  docPdf.line(5, y, 75, y);
  y += 4;
  docPdf.text(`Receipt: ${sale.transactionCode}`, 5, y);
  y += 4;
  docPdf.text(`Date: ${formatDateTime(sale.createdAt)}`, 5, y);
  y += 4;
  docPdf.text(`Customer: ${sale.customerName}`, 5, y);
  y += 4;
  docPdf.text(`Method: ${sale.paymentMethod}`, 5, y);
  y += 4;
  docPdf.line(5, y, 75, y);
  y += 5;
  docPdf.setFont('helvetica', 'bold');
  docPdf.text('Item', 5, y);
  docPdf.text('Qty', 45, y, { align: 'right' });
  docPdf.text('Total', 75, y, { align: 'right' });
  y += 4;
  docPdf.setFont('helvetica', 'normal');

  if (items.length > 0) {
    items.forEach((item) => {
      const label = item.productName.slice(0, 22);
      docPdf.text(label, 5, y);
      docPdf.text(String(item.quantity), 45, y, { align: 'right' });
      docPdf.text(`${pdfCurrency}${item.lineTotal.toLocaleString()}`, 75, y, { align: 'right' });
      y += 4.5;
    });
  } else {
    docPdf.text(sale.itemsSummary.slice(0, 38), 5, y);
    y += 5;
  }

  docPdf.line(5, y, 75, y);
  y += 4.5;
  docPdf.text(`Subtotal:`, 5, y);
  docPdf.text(`${pdfCurrency}${sale.subtotal.toLocaleString()}`, 75, y, { align: 'right' });
  y += 4;
  if (sale.discount > 0) {
    docPdf.text(`Discount:`, 5, y);
    docPdf.text(`-${pdfCurrency}${sale.discount.toLocaleString()}`, 75, y, { align: 'right' });
    y += 4;
  }
  if (sale.taxAmount > 0) {
    docPdf.text(`VAT/Tax:`, 5, y);
    docPdf.text(`${pdfCurrency}${sale.taxAmount.toLocaleString()}`, 75, y, { align: 'right' });
    y += 4;
  }
  docPdf.setFont('helvetica', 'bold');
  docPdf.text(`Total:`, 5, y);
  docPdf.text(`${pdfCurrency}${sale.totalAmount.toLocaleString()}`, 75, y, { align: 'right' });
  y += 4.5;
  docPdf.setFont('helvetica', 'normal');
  docPdf.text(`Amount Paid:`, 5, y);
  docPdf.text(`${pdfCurrency}${sale.amountPaid.toLocaleString()}`, 75, y, { align: 'right' });
  y += 4;
  docPdf.setFont('helvetica', 'bold');
  docPdf.text(`Balance Due:`, 5, y);
  docPdf.text(`${pdfCurrency}${sale.balanceDue.toLocaleString()}`, 75, y, { align: 'right' });
  y += 6;
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(7.5);
  docPdf.text(business.receiptFooter || 'Powered by KitechPOS — Smart Sales. Easy Payments.', 40, y, {
    align: 'center',
  });
  docPdf.save(`Receipt_${sale.transactionCode}.pdf`);
}

export function downloadDebtStatementPdf(
  business: Business,
  customerName: string,
  customerPhone: string,
  debts: Debt[],
  payments: PaymentRecord[]
): void {
  const sym = business.currencySymbol === '₦' ? 'NGN ' : business.currencySymbol;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = 18;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(16);
  pdf.text(`${business.name} — Customer Debt Statement`, 14, y);
  y += 7;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.text(`KitechPOS · ${business.address || ''} · ${business.phone || ''}`, 14, y);
  y += 8;
  pdf.line(14, y, 196, y);
  y += 8;
  pdf.setFont('helvetica', 'bold');
  pdf.text(`Customer: ${customerName}`, 14, y);
  pdf.text(`Phone: ${customerPhone}`, 120, y);
  y += 6;
  pdf.setFont('helvetica', 'normal');
  pdf.text(`Statement Date: ${formatDateShort(new Date())}`, 14, y);
  y += 9;

  const totalOwed = debts.reduce((s, d) => s + d.totalAmount, 0);
  const totalPaid = debts.reduce((s, d) => s + d.amountPaid, 0);
  const totalBalance = debts.reduce((s, d) => s + d.balanceDue, 0);

  pdf.setFont('helvetica', 'bold');
  pdf.text(`Total Credit: ${sym}${totalOwed.toLocaleString()}`, 14, y);
  pdf.text(`Total Paid: ${sym}${totalPaid.toLocaleString()}`, 78, y);
  pdf.text(`Outstanding: ${sym}${totalBalance.toLocaleString()}`, 142, y);
  y += 10;

  pdf.text('Credit Transactions', 14, y);
  y += 6;
  pdf.setFontSize(9);
  pdf.text('Code', 14, y);
  pdf.text('Items', 42, y);
  pdf.text('Due Date', 105, y);
  pdf.text('Total', 135, y);
  pdf.text('Paid', 158, y);
  pdf.text('Balance', 180, y);
  y += 4;
  pdf.line(14, y, 196, y);
  y += 5;
  pdf.setFont('helvetica', 'normal');

  debts.forEach((d) => {
    if (y > 270) {
      pdf.addPage();
      y = 18;
    }
    pdf.text(d.debtCode, 14, y);
    pdf.text(d.itemsSummary.slice(0, 32), 42, y);
    pdf.text(formatDateShort(d.dueDate), 105, y);
    pdf.text(`${sym}${d.totalAmount.toLocaleString()}`, 135, y);
    pdf.text(`${sym}${d.amountPaid.toLocaleString()}`, 158, y);
    pdf.text(`${sym}${d.balanceDue.toLocaleString()}`, 180, y);
    y += 6;
  });

  if (payments.length > 0) {
    y += 6;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.text('Payment History', 14, y);
    y += 6;
    pdf.setFontSize(9);
    pdf.text('Ref', 14, y);
    pdf.text('Date', 48, y);
    pdf.text('Method', 92, y);
    pdf.text('Amount', 138, y);
    pdf.text('Recorded By', 165, y);
    y += 4;
    pdf.line(14, y, 196, y);
    y += 5;
    pdf.setFont('helvetica', 'normal');
    payments.forEach((p) => {
      if (y > 270) {
        pdf.addPage();
        y = 18;
      }
      pdf.text(p.paymentCode, 14, y);
      pdf.text(formatDateShort(p.createdAt), 48, y);
      pdf.text(p.paymentMethod, 92, y);
      pdf.text(`${sym}${p.amount.toLocaleString()}`, 138, y);
      pdf.text(p.recordedByName.slice(0, 18), 165, y);
      y += 6;
    });
  }

  pdf.save(`Debt_Statement_${customerName.replace(/\s+/g, '_')}.pdf`);
}

function escapeXml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function exportRowsToExcel(
  filename: string,
  sheetName: string,
  rows: Record<string, string | number>[]
): void {
  const safeSheet = escapeXml((sheetName || 'Report').slice(0, 31));
  const headers = rows.length > 0 ? Object.keys(rows[0]) : ['Message'];
  const headerXml = headers
    .map(
      (h) =>
        `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(String(h))}</Data></Cell>`
    )
    .join('');

  const bodyXml =
    rows.length > 0
      ? rows
          .map((row) => {
            const cells = headers
              .map((h) => {
                const v = row[h];
                const isNum = typeof v === 'number' && Number.isFinite(v);
                return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${escapeXml(
                  String(v ?? '')
                )}</Data></Cell>`;
              })
              .join('');
            return `<Row>${cells}</Row>`;
          })
          .join('')
      : '<Row><Cell><Data ss:Type="String">No records available</Data></Cell></Row>';

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header"><Font ss:Bold="1"/></Style>
 </Styles>
 <Worksheet ss:Name="${safeSheet}">
  <Table>
   <Row>${headerXml}</Row>
   ${bodyXml}
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}.xls`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportReportToPdf(
  title: string,
  businessName: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = 18;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(15);
  pdf.text(`${businessName} — ${title}`, 14, y);
  y += 6;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.text(`Generated by KitechPOS on ${formatDateTime(new Date())}`, 14, y);
  y += 6;
  pdf.line(14, y, 196, y);
  y += 7;

  const colWidth = Math.floor(182 / Math.max(1, headers.length));
  pdf.setFont('helvetica', 'bold');
  headers.forEach((h, idx) => {
    pdf.text(String(h).slice(0, 18), 14 + idx * colWidth, y);
  });
  y += 4;
  pdf.line(14, y, 196, y);
  y += 5;

  pdf.setFont('helvetica', 'normal');
  rows.forEach((row) => {
    if (y > 275) {
      pdf.addPage();
      y = 18;
    }
    row.forEach((cell, idx) => {
      pdf.text(String(cell).slice(0, 20), 14 + idx * colWidth, y);
    });
    y += 5.5;
  });

  pdf.save(`${title.replace(/\s+/g, '_')}.pdf`);
}

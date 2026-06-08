// js/pdf-generator.js
import { formatDate, formatCurrency } from './utils.js';

/**
 * Generate and inject the HTML markup representing the invoice into the preview container.
 * @param {Object} invoice The invoice object to render
 * @param {Store} store The store instance
 * @param {HTMLElement} targetContainer Element to render invoice HTML inside
 */
export function renderInvoicePDF(invoice, store, targetContainer) {
  const settings = store.getSettings();
  const client = store.getClientById(invoice.clientId);
  
  if (!client) {
    targetContainer.innerHTML = '<div class="alert alert-danger">Error: Client information not found.</div>';
    return;
  }

  // Define status color classes specifically for the PDF view
  const statusColorMap = {
    Paid: '#10b981',
    Sent: '#0ea5e9',
    Overdue: '#ef4444',
    Draft: '#94a3b8',
    Cancelled: '#64748b'
  };
  const statusColor = statusColorMap[invoice.status] || '#94a3b8';

  // Build Logo SVG or Image
  let logoHTML = '';
  if (settings.logo) {
    logoHTML = `<img src="${settings.logo}" alt="${settings.companyName} Logo" class="logo-preview-img" style="max-height:60px; max-width:180px; object-fit:contain; margin-bottom:12px;">`;
  } else {
    // Default abstract company badge
    logoHTML = `
      <div style="display:flex; align-items:center; gap:8px; margin-bottom:12px;">
        <span style="display:inline-block; width:30px; height:30px; background:linear-gradient(135deg, #6366f1, #0ea5e9); border-radius:6px; color:#fff; font-weight:bold; font-size:16px; text-align:center; line-height:30px; font-family:'Outfit';">
          ${settings.companyName.substring(0, 1).toUpperCase()}
        </span>
        <span style="font-weight:700; font-size:16px; font-family:'Outfit'; color:#0f172a;">${settings.companyName}</span>
      </div>
    `;
  }

  // Compile line items rows
  let itemRowsHTML = '';
  invoice.items.forEach((item, idx) => {
    const qty = parseFloat(item.quantity) || 0;
    const price = parseFloat(item.price) || 0;
    const taxRate = parseFloat(item.taxRate) || 0;
    const itemDiscount = parseFloat(item.discount) || 0;
    
    // Line calculations
    const rawLineTotal = qty * price;
    const discountAmount = rawLineTotal * (itemDiscount / 100);
    const lineSubtotal = rawLineTotal - discountAmount;
    
    itemRowsHTML += `
      <tr>
        <td style="padding:12px 8px; vertical-align:top; text-align:left;">
          <div style="font-weight:600; color:#0f172a;">Line ${idx + 1}</div>
          <div style="color:#475569; font-size:11px; margin-top:2px; white-space:pre-wrap;">${item.description}</div>
        </td>
        <td style="padding:12px 8px; vertical-align:top; text-align:right; color:#0f172a;">${qty}</td>
        <td style="padding:12px 8px; vertical-align:top; text-align:right; color:#0f172a;">${formatCurrency(price, settings.currencySymbol)}</td>
        <td style="padding:12px 8px; vertical-align:top; text-align:right; color:#475569;">${itemDiscount > 0 ? `${itemDiscount}%` : '-'}</td>
        <td style="padding:12px 8px; vertical-align:top; text-align:right; color:#475569;">${taxRate > 0 ? `${taxRate}%` : '-'}</td>
        <td style="padding:12px 8px; vertical-align:top; text-align:right; font-weight:600; color:#0f172a;">${formatCurrency(lineSubtotal, settings.currencySymbol)}</td>
      </tr>
    `;
  });

  // Calculate payments summary
  const payments = invoice.payments || [];
  const totalPaid = payments.reduce((sum, p) => sum + parseFloat(p.amount || 0), 0);
  const balanceDue = Math.max(0, parseFloat(invoice.total || 0) - totalPaid);

  let paymentsSectionHTML = '';
  if (payments.length > 0) {
    let paymentRowsHTML = '';
    payments.forEach(p => {
      paymentRowsHTML += `
        <tr style="font-size:11px; color:#475569;">
          <td style="padding:4px 0; border:none; text-align:left;">${formatDate(p.date)} - ${p.method} (${p.reference || 'N/A'})</td>
          <td style="padding:4px 0; border:none; text-align:right; font-weight:600; color:#0f172a;">-${formatCurrency(p.amount, settings.currencySymbol)}</td>
        </tr>
      `;
    });

    paymentsSectionHTML = `
      <div style="margin-top: 24px; padding-top: 16px; border-top: 1px dashed #e2e8f0; page-break-inside: avoid;">
        <h4 style="font-size:12px; font-weight:700; text-transform:uppercase; color:#475569; letter-spacing:0.5px; margin-bottom:8px;">Payments Received</h4>
        <table style="width: 100%; border-collapse: collapse;">
          <tbody>
            ${paymentRowsHTML}
          </tbody>
        </table>
      </div>
    `;
  }

  // Assemble template
  const pdfHTML = `
    <div class="invoice-pdf-wrapper" style="box-sizing:border-box; margin:0 auto; padding:40px; background:#fff; border:1px solid #e2e8f0; border-radius:12px; color:#334155; line-height:1.5; font-size:13px; box-shadow:0 10px 15px -3px rgba(0,0,0,0.05);">
      
      <!-- HEADER GRID -->
      <div class="invoice-header-grid clearfix" style="margin-bottom:30px;">
        <div class="invoice-header-left" style="float:left; width:60%;">
          ${logoHTML}
          <div style="font-size:11px; color:#64748b; margin-top:4px; white-space:pre-wrap;">${settings.address || ''}</div>
          <div style="font-size:11px; color:#64748b; margin-top:2px;">
            ${settings.email ? `Email: ${settings.email}` : ''} 
            ${settings.phone ? ` | Phone: ${settings.phone}` : ''}
          </div>
          ${settings.taxId ? `<div style="font-size:11px; color:#64748b; margin-top:2px;">Tax ID / VAT: ${settings.taxId}</div>` : ''}
        </div>
        
        <div class="invoice-header-right" style="float:right; width:38%; text-align:right;">
          <h2 style="font-size: 24px; font-weight:800; color:#0f172a; margin-bottom:8px; text-transform:uppercase; letter-spacing:-0.5px;">INVOICE</h2>
          <div style="font-size:16px; font-weight:700; color:#0f172a; margin-bottom:8px;">${invoice.number}</div>
          
          <div style="margin-bottom:8px;">
            <span class="status-badge" style="background-color:${statusColor}1A; color:${statusColor}; border:1px solid ${statusColor}4D; padding:4px 10px; border-radius:9999px; font-weight:700; font-size:11px; text-transform:uppercase;">
              ${invoice.status}
            </span>
          </div>
          
          <div style="font-size:11px; color:#64748b;">
            <ul style="list-style:none; padding:0; margin:0;">
              <li><strong>Date Issued:</strong> ${formatDate(invoice.issueDate)}</li>
              <li><strong>Payment Due:</strong> ${formatDate(invoice.dueDate)}</li>
              ${invoice.poNumber ? `<li><strong>PO Number:</strong> ${invoice.poNumber}</li>` : ''}
            </ul>
          </div>
        </div>
      </div>
      <div class="clearfix"></div>

      <!-- ADDRESS GRID -->
      <div class="invoice-address-grid clearfix" style="margin-top:24px; margin-bottom:32px; border-top:1px solid #f1f5f9; padding-top:24px;">
        <div class="address-col-from" style="float:left; width:48%; border-left:3px solid #cbd5e1; padding-left:12px;">
          <h4 style="font-size:10px; font-weight:700; text-transform:uppercase; color:#64748b; letter-spacing:0.5px; margin-bottom:6px;">Billed From</h4>
          <strong style="color:#0f172a; font-size:13px;">${settings.companyName}</strong>
          <div style="font-size:11px; color:#64748b; margin-top:4px; white-space:pre-wrap;">${settings.address}</div>
        </div>
        
        <div class="address-col-to" style="float:right; width:48%; border-left:3px solid #6366f1; padding-left:12px;">
          <h4 style="font-size:10px; font-weight:700; text-transform:uppercase; color:#64748b; letter-spacing:0.5px; margin-bottom:6px;">Billed To</h4>
          <strong style="color:#0f172a; font-size:13px;">${client.companyName}</strong>
          ${client.contactPerson ? `<div style="font-size:11px; color:#475569; font-weight:500; margin-top:2px;">Attn: ${client.contactPerson}</div>` : ''}
          <div style="font-size:11px; color:#64748b; margin-top:4px; white-space:pre-wrap;">${client.address || ''}</div>
          ${client.email ? `<div style="font-size:11px; color:#64748b; margin-top:2px;">Email: ${client.email}</div>` : ''}
          ${client.taxId ? `<div style="font-size:11px; color:#64748b; margin-top:2px;">Tax ID: ${client.taxId}</div>` : ''}
        </div>
      </div>
      <div class="clearfix"></div>

      <!-- LINE ITEMS TABLE -->
      <table style="width:100%; border-collapse:collapse; margin-top:24px; text-align:left;">
        <thead>
          <tr style="font-size:11px; text-transform:uppercase; font-weight:700; letter-spacing:0.5px; color:#475569;">
            <th style="padding:10px 8px; background:#f8fafc; border-bottom:2px solid #e2e8f0; width:45%;">Description</th>
            <th style="padding:10px 8px; background:#f8fafc; border-bottom:2px solid #e2e8f0; text-align:right; width:10%;">Qty</th>
            <th style="padding:10px 8px; background:#f8fafc; border-bottom:2px solid #e2e8f0; text-align:right; width:15%;">Unit Price</th>
            <th style="padding:10px 8px; background:#f8fafc; border-bottom:2px solid #e2e8f0; text-align:right; width:10%;">Disc</th>
            <th style="padding:10px 8px; background:#f8fafc; border-bottom:2px solid #e2e8f0; text-align:right; width:10%;">Tax</th>
            <th style="padding:10px 8px; background:#f8fafc; border-bottom:2px solid #e2e8f0; text-align:right; width:10%;">Amount</th>
          </tr>
        </thead>
        <tbody style="font-size:12px;">
          ${itemRowsHTML}
        </tbody>
      </table>

      <!-- SUMMARY BLOCK -->
      <div class="invoice-summary-block" style="margin-top:20px; text-align:right; page-break-inside:avoid;">
        <div style="display:inline-block; width:280px; margin-left:auto;">
          <table style="width:100%; border-collapse:collapse;">
            <tbody>
              <tr style="font-size:12px;">
                <td style="padding:6px 0; border:none; text-align:left; color:#64748b;">Subtotal:</td>
                <td style="padding:6px 0; border:none; text-align:right; font-weight:500; color:#0f172a;">${formatCurrency(invoice.subtotal, settings.currencySymbol)}</td>
              </tr>
              ${invoice.discount > 0 ? `
              <tr style="font-size:12px;">
                <td style="padding:6px 0; border:none; text-align:left; color:#64748b;">Discount (${invoice.discount}%):</td>
                <td style="padding:6px 0; border:none; text-align:right; font-weight:500; color:#ef4444;">-${formatCurrency(invoice.subtotal * (invoice.discount / 100), settings.currencySymbol)}</td>
              </tr>` : ''}
              ${invoice.tax > 0 ? `
              <tr style="font-size:12px;">
                <td style="padding:6px 0; border:none; text-align:left; color:#64748b;">Total Tax:</td>
                <td style="padding:6px 0; border:none; text-align:right; font-weight:500; color:#0f172a;">${formatCurrency(invoice.tax, settings.currencySymbol)}</td>
              </tr>` : ''}
              <tr style="font-size:12px; border-top:1px solid #cbd5e1;">
                <td style="padding:8px 0; border:none; text-align:left; color:#0f172a; font-weight:700;">Total Invoice:</td>
                <td style="padding:8px 0; border:none; text-align:right; font-weight:800; color:#0f172a; font-size:14px;">${formatCurrency(invoice.total, settings.currencySymbol)}</td>
              </tr>
              <tr style="font-size:11px;">
                <td style="padding:4px 0; border:none; text-align:left; color:#64748b;">Amount Paid:</td>
                <td style="padding:4px 0; border:none; text-align:right; font-weight:500; color:#10b981;">-${formatCurrency(totalPaid, settings.currencySymbol)}</td>
              </tr>
              <tr style="font-size:13px; border-top:2px double #0f172a; font-weight:800;">
                <td style="padding:8px 0; border:none; text-align:left; color:#6366f1;">Balance Due:</td>
                <td style="padding:8px 0; border:none; text-align:right; color:#6366f1; font-size:15px;">${formatCurrency(balanceDue, settings.currencySymbol)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="clearfix"></div>
      </div>

      <!-- PAYMENTS LOGGED SUMMARY (Optional) -->
      ${paymentsSectionHTML}

      <!-- NOTES & PAYMENT INSTRUCTIONS -->
      ${invoice.notes ? `
      <div class="invoice-notes-terms" style="margin-top:40px; page-break-inside:avoid;">
        <h4 style="font-size:10px; font-weight:700; text-transform:uppercase; color:#64748b; letter-spacing:0.5px; margin-bottom:8px;">Notes & Remittance Details</h4>
        <div class="invoice-notes-card" style="border:1px solid #f1f5f9; border-radius:6px; padding:16px; background-color:#f8fafc; font-size:11px; color:#475569; white-space:pre-wrap; text-align:left;">${invoice.notes}</div>
      </div>` : ''}

    </div>
  `;

  targetContainer.innerHTML = pdfHTML;
}

// js/editor.js
import { calculateDueDate } from './utils.js';

/**
 * Perform all math calculations for the invoice edit form
 * Returns an object containing the calculated totals
 */
export function calculateInvoiceTotals(formContainer) {
  const itemRows = formContainer.querySelectorAll('.invoice-item-row');
  let subtotal = 0;
  let totalTax = 0;
  
  itemRows.forEach(row => {
    const qtyInput = row.querySelector('.item-qty');
    const priceInput = row.querySelector('.item-price');
    const taxInput = row.querySelector('.item-tax');
    const discInput = row.querySelector('.item-disc');
    const totalSpan = row.querySelector('.item-total-span');
    
    const qty = parseFloat(qtyInput.value) || 0;
    const price = parseFloat(priceInput.value) || 0;
    const taxRate = parseFloat(taxInput.value) || 0;
    const itemDiscount = parseFloat(discInput.value) || 0;
    
    // Calculate item subtotal (after line-item discount)
    const rawLineTotal = qty * price;
    const lineDiscount = rawLineTotal * (itemDiscount / 100);
    const lineSubtotal = rawLineTotal - lineDiscount;
    
    // Calculate line-item tax
    const lineTax = lineSubtotal * (taxRate / 100);
    
    subtotal += lineSubtotal;
    totalTax += lineTax;
    
    if (totalSpan) {
      totalSpan.textContent = lineSubtotal.toFixed(2);
    }
  });
  
  // Global Discount
  const globalDiscInput = formContainer.querySelector('#invoice-global-discount');
  const globalDiscPercent = parseFloat(globalDiscInput ? globalDiscInput.value : 0) || 0;
  const globalDiscountAmount = subtotal * (globalDiscPercent / 100);
  
  const total = (subtotal - globalDiscountAmount) + totalTax;
  
  return {
    subtotal: subtotal,
    tax: totalTax,
    discountAmount: globalDiscountAmount,
    total: total
  };
}

/**
 * Setup event listeners and behaviors for the Invoice Editor form
 * @param {HTMLElement} formContainer 
 * @param {Store} store 
 * @param {Function} onSaveCallback Callback when invoice is saved
 */
export function initInvoiceEditor(formContainer, store, onSaveCallback) {
  const addRowBtn = formContainer.querySelector('#add-item-row-btn');
  const itemsContainer = formContainer.querySelector('#invoice-items-container');
  const clientSelect = formContainer.querySelector('#invoice-client');
  const issueDateInput = formContainer.querySelector('#invoice-issue-date');
  const termsSelect = formContainer.querySelector('#invoice-terms');
  const dueDateInput = formContainer.querySelector('#invoice-due-date');
  const globalDiscInput = formContainer.querySelector('#invoice-global-discount');
  
  // Set default dates
  if (!issueDateInput.value) {
    const today = new Date().toISOString().split('T')[0];
    issueDateInput.value = today;
  }
  
  const updateDueDate = () => {
    const issueDate = issueDateInput.value;
    const terms = termsSelect.value;
    dueDateInput.value = calculateDueDate(issueDate, terms);
  };
  
  issueDateInput.addEventListener('change', updateDueDate);
  termsSelect.addEventListener('change', updateDueDate);
  
  if (!dueDateInput.value) {
    updateDueDate();
  }

  // Populate client dropdown
  const populateClients = (selectedId = '') => {
    clientSelect.innerHTML = '<option value="">-- Select Client --</option>';
    const clients = store.getClients();
    clients.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.companyName;
      if (c.id === selectedId) opt.selected = true;
      clientSelect.appendChild(opt);
    });
  };
  
  populateClients(clientSelect.dataset.selectedId || '');

  // Calculate totals
  const triggerRecalculation = () => {
    const totals = calculateInvoiceTotals(formContainer);
    
    formContainer.querySelector('#summary-subtotal').textContent = totals.subtotal.toFixed(2);
    formContainer.querySelector('#summary-tax').textContent = totals.tax.toFixed(2);
    formContainer.querySelector('#summary-discount').textContent = totals.discountAmount.toFixed(2);
    formContainer.querySelector('#summary-total').textContent = totals.total.toFixed(2);
  };

  // Helper to attach input triggers on row elements
  const attachRowEvents = (row) => {
    const inputs = row.querySelectorAll('.item-qty, .item-price, .item-tax, .item-disc');
    inputs.forEach(input => {
      input.addEventListener('input', triggerRecalculation);
    });
    
    // Product template selector binding
    const prodSelect = row.querySelector('.item-product-select');
    if (prodSelect) {
      prodSelect.addEventListener('change', () => {
        const prodId = prodSelect.value;
        if (prodId) {
          const product = store.getProductById(prodId);
          if (product) {
            row.querySelector('.item-desc').value = `${product.name} - ${product.description || ''}`;
            row.querySelector('.item-price').value = product.price.toFixed(2);
            row.querySelector('.item-tax').value = product.taxRate;
            triggerRecalculation();
          }
        }
      });
    }
    
    // Remove Row button
    const deleteBtn = row.querySelector('.remove-item-btn');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', () => {
        row.remove();
        triggerRecalculation();
      });
    }
  };

  // Add Item Row function
  const createItemRow = (itemData = null) => {
    const products = store.getProducts();
    let productOptions = '<option value="">-- Choose template --</option>';
    products.forEach(p => {
      productOptions += `<option value="${p.id}">${p.name}</option>`;
    });

    const tr = document.createElement('tr');
    tr.className = 'invoice-item-row';
    tr.innerHTML = `
      <td>
        <select class="item-product-select form-control select-xs">
          ${productOptions}
        </select>
        <textarea class="item-desc form-control text-xs mt-1" placeholder="Item description" rows="2" required>${itemData ? itemData.description : ''}</textarea>
      </td>
      <td>
        <input type="number" class="item-qty form-control text-xs text-right" value="${itemData ? itemData.quantity : 1}" min="0.01" step="any" style="width: 70px;" required>
      </td>
      <td>
        <input type="number" class="item-price form-control text-xs text-right" value="${itemData ? itemData.price : '0.00'}" min="0" step="0.01" style="width: 90px;" required>
      </td>
      <td>
        <input type="number" class="item-tax form-control text-xs text-right" value="${itemData ? itemData.taxRate : '0.00'}" min="0" step="0.01" style="width: 70px;">
      </td>
      <td>
        <input type="number" class="item-disc form-control text-xs text-right" value="${itemData ? itemData.discount : '0.00'}" min="0" max="100" step="0.01" style="width: 70px;">
      </td>
      <td class="text-right py-3 pr-2">
        <span class="currency-symbol">${store.getSettings().currencySymbol}</span><span class="item-total-span font-semibold">0.00</span>
      </td>
      <td class="text-center">
        <button type="button" class="btn btn-icon btn-danger remove-item-btn" title="Remove Item">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
        </button>
      </td>
    `;
    
    itemsContainer.appendChild(tr);
    attachRowEvents(tr);
    triggerRecalculation();
  };

  addRowBtn.addEventListener('click', () => createItemRow());
  if (globalDiscInput) {
    globalDiscInput.addEventListener('input', triggerRecalculation);
  }

  // Handle invoice loading (for editing existing)
  const loadInvoiceData = (invoice) => {
    itemsContainer.innerHTML = '';
    
    if (invoice) {
      clientSelect.dataset.selectedId = invoice.clientId;
      populateClients(invoice.clientId);
      
      issueDateInput.value = invoice.issueDate;
      dueDateInput.value = invoice.dueDate;
      
      // select correct payment terms if matched, or custom
      let matchedTerm = 'Due on Receipt';
      const daysBetween = Math.round((new Date(invoice.dueDate) - new Date(invoice.issueDate)) / (1000 * 60 * 60 * 24));
      if (daysBetween === 15) matchedTerm = 'Net 15';
      else if (daysBetween === 30) matchedTerm = 'Net 30';
      else if (daysBetween === 60) matchedTerm = 'Net 60';
      else if (daysBetween === 90) matchedTerm = 'Net 90';
      
      termsSelect.value = matchedTerm;
      
      if (globalDiscInput) {
        globalDiscInput.value = invoice.discount || 0;
      }
      
      formContainer.querySelector('#invoice-po-number').value = invoice.poNumber || '';
      formContainer.querySelector('#invoice-notes').value = invoice.notes || '';
      
      invoice.items.forEach(item => {
        createItemRow(item);
      });
    } else {
      // Create empty default item row
      populateClients('');
      formContainer.querySelector('#invoice-po-number').value = '';
      formContainer.querySelector('#invoice-notes').value = store.getSettings().defaultNotes;
      if (globalDiscInput) globalDiscInput.value = 0;
      createItemRow();
    }
  };

  // Submit invoice form handler
  const form = formContainer.querySelector('#invoice-form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    
    const clientVal = clientSelect.value;
    if (!clientVal) {
      alert('Please select a client.');
      return;
    }
    
    const rows = formContainer.querySelectorAll('.invoice-item-row');
    if (rows.length === 0) {
      alert('Please add at least one line item.');
      return;
    }
    
    // Recompute totals one last time
    const totals = calculateInvoiceTotals(formContainer);
    
    const items = [];
    rows.forEach(row => {
      items.push({
        description: row.querySelector('.item-desc').value,
        quantity: parseFloat(row.querySelector('.item-qty').value),
        price: parseFloat(row.querySelector('.item-price').value),
        taxRate: parseFloat(row.querySelector('.item-tax').value) || 0,
        discount: parseFloat(row.querySelector('.item-disc').value) || 0
      });
    });

    const isEdit = form.dataset.invoiceId;
    const status = isEdit ? store.getInvoiceById(isEdit).status : 'Draft';
    
    const invoice = {
      clientId: clientVal,
      issueDate: issueDateInput.value,
      dueDate: dueDateInput.value,
      poNumber: formContainer.querySelector('#invoice-po-number').value,
      status: status,
      items: items,
      discount: parseFloat(globalDiscInput ? globalDiscInput.value : 0) || 0,
      subtotal: totals.subtotal,
      tax: totals.tax,
      total: totals.total,
      notes: formContainer.querySelector('#invoice-notes').value
    };
    
    if (isEdit) {
      invoice.id = isEdit;
      invoice.number = form.dataset.invoiceNumber;
    }
    
    const saved = store.saveInvoice(invoice);
    onSaveCallback(saved);
  });

  return {
    loadInvoiceData,
    triggerRecalculation,
    populateClients
  };
}

// js/ui.js
import { formatCurrency, formatDate, exportToCSV, fileToBase64 } from './utils.js';
import { renderStatusDonutChart, renderMonthlyRevenueChart } from './charts.js';

export class UI {
  constructor(app) {
    this.app = app;
    this.store = app.store;
    
    // Cache UI sections
    this.views = {
      dashboard: document.getElementById('dashboard-view'),
      invoices: document.getElementById('invoices-view'),
      clients: document.getElementById('clients-view'),
      products: document.getElementById('products-view'),
      settings: document.getElementById('settings-view'),
      invoiceDetail: document.getElementById('invoice-detail-view'),
      invoiceEdit: document.getElementById('invoice-edit-view'),
      clientPortal: document.getElementById('client-portal-view')
    };

    this.initGlobalEvents();
  }

  initGlobalEvents() {
    // Listen for storage changes to auto-refresh current view
    window.addEventListener('invoiceStoreUpdated', () => {
      this.refreshCurrentView();
    });
  }

  // Router view navigator
  navigateTo(viewId) {
    // Hide all views
    Object.keys(this.views).forEach(key => {
      this.views[key].classList.remove('active-view');
    });

    // Show selected view
    if (this.views[viewId]) {
      this.views[viewId].classList.add('active-view');
      this.app.currentView = viewId;
      this.refreshCurrentView();
      
      // Update active sidebar link
      document.querySelectorAll('.menu-item-link').forEach(link => {
        link.classList.remove('active');
        if (link.dataset.view === viewId) {
          link.classList.add('active');
        }
      });
      
      // Scroll to top of content
      window.scrollTo({ top: 0 });
    }
  }

  refreshCurrentView() {
    const view = this.app.currentView;
    if (view === 'dashboard') this.renderDashboard();
    else if (view === 'invoices') this.renderInvoices();
    else if (view === 'clients') this.renderClients();
    else if (view === 'products') this.renderProducts();
    else if (view === 'settings') this.renderSettings();
  }

  // --- Dashboard Rendering ---
  renderDashboard() {
    const invoices = this.store.getInvoices();
    const settings = this.store.getSettings();
    const currency = settings.currencySymbol;

    // Calculate metrics
    let totalPaid = 0;
    let totalOutstanding = 0;
    let totalOverdue = 0;
    let totalDraft = 0;

    const todayStr = new Date().toISOString().split('T')[0];

    invoices.forEach(inv => {
      if (inv.status === 'Cancelled') return;

      const total = parseFloat(inv.total || 0);
      const paid = (inv.payments || []).reduce((sum, p) => sum + parseFloat(p.amount || 0), 0);
      const outstanding = Math.max(0, total - paid);

      if (inv.status === 'Paid') {
        totalPaid += total;
      } else if (inv.status === 'Draft') {
        totalDraft += total;
      } else if (inv.status === 'Overdue' || (inv.status === 'Sent' && inv.dueDate < todayStr)) {
        totalOverdue += outstanding;
        totalOutstanding += outstanding;
      } else if (inv.status === 'Sent') {
        totalOutstanding += outstanding;
      }
    });

    // Populate summary numbers
    document.getElementById('metric-paid').textContent = formatCurrency(totalPaid, currency);
    document.getElementById('metric-outstanding').textContent = formatCurrency(totalOutstanding, currency);
    document.getElementById('metric-overdue').textContent = formatCurrency(totalOverdue, currency);
    document.getElementById('metric-draft').textContent = formatCurrency(totalDraft, currency);

    // Render Charts
    const statusContainer = document.getElementById('chart-status-donut');
    const revenueContainer = document.getElementById('chart-monthly-revenue');
    
    renderStatusDonutChart(invoices, statusContainer);
    renderMonthlyRevenueChart(invoices, revenueContainer, currency);

    // Recent Invoices List (max 4)
    const recentListContainer = document.getElementById('recent-invoices-list');
    recentListContainer.innerHTML = '';
    
    const sortedInvoices = [...invoices].sort((a, b) => b.id.localeCompare(a.id)).slice(0, 4);
    
    if (sortedInvoices.length === 0) {
      recentListContainer.innerHTML = '<div class="text-sm text-center py-8 text-muted">No invoices found. Create your first invoice!</div>';
    } else {
      sortedInvoices.forEach(inv => {
        const client = this.store.getClientById(inv.clientId);
        const clientName = client ? client.companyName : 'Unknown Client';
        
        const div = document.createElement('div');
        div.className = 'recent-invoice-item';
        div.innerHTML = `
          <div class="invoice-item-info">
            <span class="invoice-item-no">${inv.number}</span>
            <span class="invoice-item-client">${clientName}</span>
          </div>
          <div style="display:flex; align-items:center; gap: 16px;">
            <span class="status-badge status-${inv.status.toLowerCase()}">${inv.status}</span>
            <div class="invoice-item-amount-block">
              <span class="invoice-item-total">${formatCurrency(inv.total, currency)}</span>
              <span style="font-size:10px; color:var(--color-text-muted);">Due ${formatDate(inv.dueDate)}</span>
            </div>
            <button class="btn btn-sm btn-secondary view-inv-btn" data-id="${inv.id}">View</button>
          </div>
        `;
        
        div.querySelector('.view-inv-btn').addEventListener('click', () => {
          this.app.viewInvoiceDetails(inv.id);
        });
        
        recentListContainer.appendChild(div);
      });
    }

    // Recent Activity Feed
    const activityContainer = document.getElementById('dashboard-activity-feed');
    activityContainer.innerHTML = '';
    
    const activities = [];
    
    // Extract events
    invoices.forEach(inv => {
      const client = this.store.getClientById(inv.clientId);
      const cName = client ? client.companyName : 'Client';
      
      activities.push({
        text: `Invoice ${inv.number} created for ${cName}`,
        date: inv.id.replace('inv_', ''), // timestamp
        rawDate: new Date(parseInt(inv.id.replace('inv_', ''), 10))
      });
      
      if (inv.payments) {
        inv.payments.forEach(p => {
          activities.push({
            text: `Payment of ${formatCurrency(p.amount, currency)} logged for Invoice ${inv.number}`,
            date: p.id.replace('pay_', ''), // timestamp
            rawDate: new Date(parseInt(p.id.replace('pay_', ''), 10))
          });
        });
      }
    });

    // Sort activities latest first
    activities.sort((a, b) => b.date.localeCompare(a.date));
    const latestActivities = activities.slice(0, 6);

    if (latestActivities.length === 0) {
      activityContainer.innerHTML = '<div class="text-sm text-muted py-4">No recent activity logged.</div>';
    } else {
      latestActivities.forEach(act => {
        const timeDiff = this.formatTimeAgo(act.rawDate);
        const node = document.createElement('div');
        node.className = 'activity-node';
        node.innerHTML = `
          <span class="activity-node-text">${act.text}</span>
          <span class="activity-node-time">${timeDiff}</span>
        `;
        activityContainer.appendChild(node);
      });
    }
  }

  formatTimeAgo(date) {
    const seconds = Math.floor((new Date() - date) / 1000);
    let interval = seconds / 31536000;
    if (interval > 1) return Math.floor(interval) + ' years ago';
    interval = seconds / 2592000;
    if (interval > 1) return Math.floor(interval) + ' months ago';
    interval = seconds / 86400;
    if (interval > 1) return Math.floor(interval) + ' days ago';
    interval = seconds / 3600;
    if (interval > 1) return Math.floor(interval) + ' hours ago';
    interval = seconds / 60;
    if (interval > 1) return Math.floor(interval) + ' minutes ago';
    return 'just now';
  }

  // --- Invoices Table Rendering ---
  renderInvoices() {
    const invoices = this.store.getInvoices();
    const currency = this.store.getSettings().currencySymbol;
    
    const tableBody = document.getElementById('invoices-table-body');
    tableBody.innerHTML = '';

    // Filter controls
    const searchVal = document.getElementById('invoice-search').value.toLowerCase();
    const statusFilter = document.getElementById('invoice-filter-status').value;
    const clientFilter = document.getElementById('invoice-filter-client').value;

    // Populate Clients filter dynamically if empty
    const filterClientDropdown = document.getElementById('invoice-filter-client');
    if (filterClientDropdown.options.length <= 1) {
      const clients = this.store.getClients();
      clients.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.companyName;
        filterClientDropdown.appendChild(opt);
      });
    }

    const filtered = invoices.filter(inv => {
      const client = this.store.getClientById(inv.clientId);
      const clientName = client ? client.companyName.toLowerCase() : '';
      
      const matchesSearch = inv.number.toLowerCase().includes(searchVal) || 
                            clientName.includes(searchVal);
                            
      const matchesStatus = statusFilter === 'all' || inv.status === statusFilter;
      const matchesClient = clientFilter === 'all' || inv.clientId === clientFilter;
      
      return matchesSearch && matchesStatus && matchesClient;
    });

    if (filtered.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center py-8 text-muted">
            No invoices found matching the filters.
          </td>
        </tr>
      `;
      return;
    }

    filtered.forEach(inv => {
      const client = this.store.getClientById(inv.clientId);
      const clientName = client ? client.companyName : 'Unknown Client';
      
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="font-bold">${inv.number}</td>
        <td>${clientName}</td>
        <td>${formatDate(inv.issueDate)}</td>
        <td>${formatDate(inv.dueDate)}</td>
        <td><span class="status-badge status-${inv.status.toLowerCase()}">${inv.status}</span></td>
        <td class="font-bold text-right">${formatCurrency(inv.total, currency)}</td>
        <td>
          <div style="display:flex; gap:6px; justify-content:center;">
            <button class="btn btn-sm btn-secondary btn-icon view-btn" title="View Details">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
            </button>
            <button class="btn btn-sm btn-secondary btn-icon edit-btn" title="Edit Invoice">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
            </button>
            <button class="btn btn-sm btn-secondary btn-icon delete-btn" title="Delete Invoice">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
            </button>
          </div>
        </td>
      `;

      tr.querySelector('.view-btn').addEventListener('click', () => this.app.viewInvoiceDetails(inv.id));
      tr.querySelector('.edit-btn').addEventListener('click', () => this.app.openInvoiceEditor(inv.id));
      tr.querySelector('.delete-btn').addEventListener('click', () => {
        if (confirm(`Are you sure you want to delete Invoice ${inv.number}?`)) {
          this.store.deleteInvoice(inv.id);
          this.renderInvoices();
        }
      });

      tableBody.appendChild(tr);
    });
  }

  // --- Clients List Rendering ---
  renderClients() {
    const clients = this.store.getClients();
    const invoices = this.store.getInvoices();
    const currency = this.store.getSettings().currencySymbol;
    const container = document.getElementById('clients-grid');
    container.innerHTML = '';

    if (clients.length === 0) {
      container.innerHTML = `
        <div class="card" style="grid-column: 1 / -1; padding: 40px; text-align: center;">
          <div class="text-muted mb-4">No clients added to your directory yet.</div>
          <button class="btn btn-primary" onclick="document.getElementById('client-modal').showModal()">Add Client</button>
        </div>
      `;
      return;
    }

    clients.forEach(c => {
      // Calculate specific client analytics
      let totalBilled = 0;
      let totalOutstanding = 0;
      
      invoices.forEach(inv => {
        if (inv.clientId === c.id && inv.status !== 'Cancelled') {
          totalBilled += parseFloat(inv.total || 0);
          const paid = (inv.payments || []).reduce((sum, p) => sum + parseFloat(p.amount || 0), 0);
          totalOutstanding += Math.max(0, parseFloat(inv.total || 0) - paid);
        }
      });

      const card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = `
        <div class="card-header">
          <strong class="card-title">${c.companyName}</strong>
          <div style="display:flex; gap: 8px;">
            <button class="btn btn-icon btn-secondary btn-xs edit-c-btn" title="Edit Contact">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
            </button>
            <button class="btn btn-icon btn-secondary btn-xs delete-c-btn" title="Delete Contact">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
            </button>
          </div>
        </div>
        <div class="card-body" style="display:flex; flex-direction:column; gap:16px;">
          <div style="font-size: 13px; color:var(--color-text-darker);">
            ${c.contactPerson ? `<div class="mb-4"><strong>Contact:</strong> ${c.contactPerson}</div>` : ''}
            ${c.email ? `<div class="mb-4"><strong>Email:</strong> <a href="mailto:${c.email}">${c.email}</a></div>` : ''}
            ${c.phone ? `<div class="mb-4"><strong>Phone:</strong> ${c.phone}</div>` : ''}
            ${c.taxId ? `<div class="mb-4"><strong>Tax ID:</strong> ${c.taxId}</div>` : ''}
          </div>
          
          <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; padding-top:12px; border-top:1px solid var(--color-border); text-align:center;">
            <div>
              <div style="font-size:10px; color:var(--color-text-muted); text-transform:uppercase;">Total Billed</div>
              <strong style="font-size:14px; color:var(--color-text-main); font-family:var(--font-heading);">${formatCurrency(totalBilled, currency)}</strong>
            </div>
            <div>
              <div style="font-size:10px; color:var(--color-text-muted); text-transform:uppercase;">Outstanding</div>
              <strong style="font-size:14px; color:var(--color-danger); font-family:var(--font-heading);">${formatCurrency(totalOutstanding, currency)}</strong>
            </div>
          </div>
        </div>
      `;

      card.querySelector('.edit-c-btn').addEventListener('click', () => this.app.openClientModal(c.id));
      card.querySelector('.delete-c-btn').addEventListener('click', () => {
        try {
          if (confirm(`Are you sure you want to delete ${c.companyName}?`)) {
            this.store.deleteClient(c.id);
            this.renderClients();
          }
        } catch (err) {
          alert(err.message);
        }
      });

      container.appendChild(card);
    });
  }

  // --- Product Catalog Rendering ---
  renderProducts() {
    const products = this.store.getProducts();
    const currency = this.store.getSettings().currencySymbol;
    const tableBody = document.getElementById('products-table-body');
    tableBody.innerHTML = '';

    if (products.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="5" class="text-center py-8 text-muted">
            No items in your product/service catalog yet.
          </td>
        </tr>
      `;
      return;
    }

    products.forEach(p => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="font-bold">${p.name}</td>
        <td style="max-width:300px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${p.description || '-'}</td>
        <td class="font-bold text-right">${formatCurrency(p.price, currency)}</td>
        <td class="text-right">${p.taxRate}%</td>
        <td>
          <div style="display:flex; gap:6px; justify-content:center;">
            <button class="btn btn-sm btn-secondary btn-icon edit-p-btn" title="Edit Item">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 1 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>
            </button>
            <button class="btn btn-sm btn-secondary btn-icon delete-p-btn" title="Delete Item">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
            </button>
          </div>
        </td>
      `;

      tr.querySelector('.edit-p-btn').addEventListener('click', () => this.app.openProductModal(p.id));
      tr.querySelector('.delete-p-btn').addEventListener('click', () => {
        if (confirm(`Are you sure you want to delete product "${p.name}"?`)) {
          this.store.deleteProduct(p.id);
          this.renderProducts();
        }
      });

      tableBody.appendChild(tr);
    });
  }

  // --- Settings View Rendering ---
  renderSettings() {
    const settings = this.store.getSettings();

    document.getElementById('settings-company-name').value = settings.companyName || '';
    document.getElementById('settings-email').value = settings.email || '';
    document.getElementById('settings-phone').value = settings.phone || '';
    document.getElementById('settings-website').value = settings.website || '';
    document.getElementById('settings-address').value = settings.address || '';
    document.getElementById('settings-tax-id').value = settings.taxId || '';
    document.getElementById('settings-currency').value = settings.currency || 'USD';
    document.getElementById('settings-prefix').value = settings.invoicePrefix || '';
    document.getElementById('settings-next-number').value = settings.nextInvoiceNumber || 1001;
    document.getElementById('settings-terms').value = settings.defaultTerms || 'Net 30';
    document.getElementById('settings-notes').value = settings.defaultNotes || '';

    const logoPreview = document.getElementById('settings-logo-preview');
    const logoUploadText = document.getElementById('logo-upload-text');
    
    if (settings.logo) {
      logoPreview.src = settings.logo;
      logoPreview.style.display = 'inline-block';
      logoUploadText.style.display = 'none';
    } else {
      logoPreview.style.display = 'none';
      logoUploadText.style.display = 'block';
    }

    // Set file upload triggers inside settings
    const fileInput = document.getElementById('settings-logo-file');
    const uploadBox = document.getElementById('settings-logo-box');
    
    // Unbind previous to avoid multiple triggers
    uploadBox.onclick = () => fileInput.click();
    
    fileInput.onchange = async (e) => {
      const file = e.target.files[0];
      if (file) {
        try {
          const base64 = await fileToBase64(file);
          // Set in memory & update view
          logoPreview.src = base64;
          logoPreview.style.display = 'inline-block';
          logoUploadText.style.display = 'none';
          
          // Save immediately
          this.store.saveSettings({ logo: base64 });
        } catch (err) {
          console.error(err);
          alert('Failed to read logo image file.');
        }
      }
    };
  }
}

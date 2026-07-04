// js/app.js
import { Store } from './store.js';
import { UI } from './ui.js';
import { initInvoiceEditor } from './editor.js';
import { renderInvoicePDF } from './pdf-generator.js';
import { formatCurrency, downloadFile, exportToCSV } from './utils.js';

class App {
  constructor() {
    this.store = new Store();
    this.ui = new UI(this);
    
    this.currentView = 'dashboard';
    this.activeInvoiceId = null;
    this.invoiceEditorInstance = null;

    this.init();
  }

  init() {
    this.setupAuth();
    this.store.updateAllOverdueStatuses();
    this.setupTheme();
    this.setupNavigation();
    this.setupModalEvents();
    this.setupInvoiceEditorListeners();
    this.setupSettingsListeners();
    this.setupCSVListeners();
    
    // Check hash for initial route, default to dashboard
    const hash = window.location.hash.replace('#/', '');
    const validViews = ['dashboard', 'invoices', 'clients', 'products', 'settings'];
    if (validViews.includes(hash)) {
      this.ui.navigateTo(hash);
    } else {
      this.ui.navigateTo('dashboard');
    }
    
    // Setup light dismiss fallback for dialogs without closedby native support
    this.setupDialogLightDismissFallbacks();
  }

  setupTheme() {
    const settings = this.store.getSettings();
    const isLight = localStorage.getItem('invoice_tracker_theme') === 'light';
    
    if (isLight) {
      document.body.classList.add('light-theme');
    }

    const themeBtn = document.getElementById('theme-toggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const currentlyLight = document.body.classList.contains('light-theme');
        if (currentlyLight) {
          document.body.classList.remove('light-theme');
          localStorage.setItem('invoice_tracker_theme', 'dark');
        } else {
          document.body.classList.add('light-theme');
          localStorage.setItem('invoice_tracker_theme', 'light');
        }
      });
    }
  }

  setupNavigation() {
    // Hash router listener
    window.addEventListener('hashchange', () => {
      const hash = window.location.hash.replace('#/', '');
      const validViews = ['dashboard', 'invoices', 'clients', 'products', 'settings'];
      if (validViews.includes(hash)) {
        this.ui.navigateTo(hash);
      }
    });

    // Sidebar links
    document.querySelectorAll('.menu-item-link').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const viewId = link.dataset.view;
        window.location.hash = `#/${viewId}`;
      });
    });

    // Logo click returns to dashboard
    const logoLink = document.querySelector('.sidebar-header');
    if (logoLink) {
      logoLink.addEventListener('click', () => {
        window.location.hash = '#/dashboard';
      });
    }
  }

  // Set up click triggers for dialog overlays to close on backdrop click (Light Dismiss Fallback)
  setupDialogLightDismissFallbacks() {
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      document.querySelectorAll('dialog').forEach(dialog => {
        dialog.addEventListener('click', (event) => {
          if (event.target !== dialog) return;
          const rect = dialog.getBoundingClientRect();
          const isDialogContent = (
            rect.top <= event.clientY &&
            event.clientY <= rect.top + rect.height &&
            rect.left <= event.clientX &&
            event.clientX <= rect.left + rect.width
          );
          if (!isDialogContent) {
            dialog.close();
          }
        });
      });
    }
  }

  setupModalEvents() {
    // --- CLIENT MODAL ---
    const clientModal = document.getElementById('client-modal');
    const clientForm = document.getElementById('client-form');
    
    // Add Client Trigger
    const addClientBtn = document.getElementById('add-client-btn');
    if (addClientBtn) {
      addClientBtn.onclick = () => {
        clientForm.reset();
        clientForm.removeAttribute('data-client-id');
        document.getElementById('client-modal-title').textContent = 'Add Client Contact';
        clientModal.showModal();
      };
    }

    clientForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const clientId = clientForm.dataset.clientId;
      const client = {
        companyName: document.getElementById('c-company-name').value,
        contactPerson: document.getElementById('c-contact-person').value,
        email: document.getElementById('c-email').value,
        phone: document.getElementById('c-phone').value,
        address: document.getElementById('c-address').value,
        taxId: document.getElementById('c-tax-id').value
      };
      if (clientId) client.id = clientId;

      const saved = this.store.saveClient(client);
      clientModal.close();
      
      // If we are currently editing an invoice, reload clients list in select
      if (this.currentView === 'invoiceEdit') {
        if (this.invoiceEditorInstance) {
          this.invoiceEditorInstance.populateClients(saved.id);
        }
      } else {
        this.ui.renderClients();
      }
    });

    // --- PRODUCT MODAL ---
    const productModal = document.getElementById('product-modal');
    const productForm = document.getElementById('product-form');

    // Add Product Trigger
    const addProductBtn = document.getElementById('add-product-btn');
    if (addProductBtn) {
      addProductBtn.onclick = () => {
        productForm.reset();
        productForm.removeAttribute('data-product-id');
        document.getElementById('product-modal-title').textContent = 'Add Service Catalog Item';
        productModal.showModal();
      };
    }

    productForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const prodId = productForm.dataset.productId;
      const product = {
        name: document.getElementById('p-name').value,
        description: document.getElementById('p-desc').value,
        price: parseFloat(document.getElementById('p-price').value) || 0,
        taxRate: parseFloat(document.getElementById('p-tax').value) || 0
      };
      if (prodId) product.id = prodId;

      this.store.saveProduct(product);
      productModal.close();
      this.ui.renderProducts();
    });

    // --- PAYMENT MODAL ---
    const paymentModal = document.getElementById('payment-modal');
    const paymentForm = document.getElementById('payment-form');

    paymentForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!this.activeInvoiceId) return;

      const payment = {
        date: document.getElementById('pay-date').value,
        amount: parseFloat(document.getElementById('pay-amount').value) || 0,
        method: document.getElementById('pay-method').value,
        reference: document.getElementById('pay-ref').value
      };

      this.store.addPayment(this.activeInvoiceId, payment);
      paymentModal.close();
      this.viewInvoiceDetails(this.activeInvoiceId);
    });

    // Set default pay date to today
    document.getElementById('pay-date').value = new Date().toISOString().split('T')[0];
  }

  // --- CLIENT PORTAL & PAYMENTS SYSTEM ---
  setupClientPortalEvents(invoice) {
    const portal = this.views.clientPortal;
    const currency = this.store.getSettings().currencySymbol;

    // Timeline calculations
    const stepCreated = portal.querySelector('#step-created');
    const stepViewed = portal.querySelector('#step-viewed');
    const stepPaid = portal.querySelector('#step-paid');

    // Status classes reset
    stepCreated.classList.add('active');
    stepViewed.classList.add('active'); // It is viewed because we are opening the portal
    stepPaid.classList.remove('active');

    if (invoice.status === 'Paid') {
      stepPaid.classList.add('active');
    }

    // Embed invoice document inside portal container
    const innerContainer = portal.querySelector('#portal-pdf-container');
    renderInvoicePDF(invoice, this.store, innerContainer);

    // Pay invoice button action
    const payBtn = portal.querySelector('#portal-pay-btn');
    if (invoice.status === 'Paid' || invoice.status === 'Cancelled') {
      payBtn.style.display = 'none';
    } else {
      payBtn.style.display = 'inline-flex';
      
      // Outstanding balance amount
      const totalPaid = (invoice.payments || []).reduce((sum, p) => sum + parseFloat(p.amount || 0), 0);
      const outstanding = Math.max(0, invoice.total - totalPaid);

      payBtn.onclick = () => {
        // Open credit card overlay modal
        const portalPayModal = document.getElementById('portal-payment-modal');
        document.getElementById('portal-pay-amount').value = outstanding.toFixed(2);
        document.getElementById('portal-pay-invoice-no').textContent = invoice.number;
        portalPayModal.showModal();
        
        const cardForm = document.getElementById('portal-card-form');
        cardForm.onsubmit = (e) => {
          e.preventDefault();
          
          // Log simulated payment
          const payAmt = parseFloat(document.getElementById('portal-pay-amount').value) || outstanding;
          const newPayment = {
            date: new Date().toISOString().split('T')[0],
            amount: payAmt,
            method: 'Simulated Card',
            reference: 'SIM-CC-' + Math.floor(Math.random() * 900000 + 100000)
          };
          
          const updated = this.store.addPayment(invoice.id, newPayment);
          portalPayModal.close();
          
          alert(`Simulated payment of ${formatCurrency(payAmt, currency)} succeeded! Thank you.`);
          
          // Refresh client portal view
          this.setupClientPortalEvents(updated);
        };
      };
    }
  }

  // --- OPEN MODAL SHORTCUTS (from UI list triggers) ---
  openClientModal(clientId = null) {
    const client = this.store.getClientById(clientId);
    const form = document.getElementById('client-form');
    form.reset();

    if (client) {
      form.dataset.clientId = client.id;
      document.getElementById('c-company-name').value = client.companyName;
      document.getElementById('c-contact-person').value = client.contactPerson || '';
      document.getElementById('c-email').value = client.email || '';
      document.getElementById('c-phone').value = client.phone || '';
      document.getElementById('c-address').value = client.address || '';
      document.getElementById('c-tax-id').value = client.taxId || '';
      document.getElementById('client-modal-title').textContent = 'Edit Client Contact';
    } else {
      form.removeAttribute('data-client-id');
      document.getElementById('client-modal-title').textContent = 'Add Client Contact';
    }

    document.getElementById('client-modal').showModal();
  }

  openProductModal(prodId = null) {
    const product = this.store.getProductById(prodId);
    const form = document.getElementById('product-form');
    form.reset();

    if (product) {
      form.dataset.productId = product.id;
      document.getElementById('p-name').value = product.name;
      document.getElementById('p-desc').value = product.description || '';
      document.getElementById('p-price').value = product.price.toFixed(2);
      document.getElementById('p-tax').value = product.taxRate;
      document.getElementById('product-modal-title').textContent = 'Edit Catalog Item';
    } else {
      form.removeAttribute('data-product-id');
      document.getElementById('product-modal-title').textContent = 'Add Catalog Item';
    }

    document.getElementById('product-modal').showModal();
  }

  // --- INVOICE VIEW & EDITOR EVENTS ---
  setupInvoiceEditorListeners() {
    const editorSection = this.views.invoiceEdit;
    
    // Save invoice callback
    const onSave = (savedInvoice) => {
      this.viewInvoiceDetails(savedInvoice.id);
    };

    // Instantiate Editor bindings
    this.invoiceEditorInstance = initInvoiceEditor(editorSection, this.store, onSave);

    // Cancel Button returns to invoices
    editorSection.querySelector('#cancel-invoice-edit').onclick = () => {
      window.location.hash = '#/invoices';
    };

    // Client modal shortcut inside editor select header
    editorSection.querySelector('#editor-quick-add-client-btn').onclick = () => {
      this.openClientModal();
    };

    // Global trigger for Create Invoice
    const createInvBtn = document.getElementById('create-invoice-btn');
    if (createInvBtn) {
      createInvBtn.onclick = () => {
        this.openInvoiceEditor();
      };
    }
  }

  openInvoiceEditor(invoiceId = null) {
    this.currentView = 'invoiceEdit';
    
    // Show view shell
    Object.keys(this.views).forEach(key => {
      this.views[key].classList.remove('active-view');
    });
    this.views.invoiceEdit.classList.add('active-view');

    const form = this.views.invoiceEdit.querySelector('#invoice-form');
    
    if (invoiceId) {
      const invoice = this.store.getInvoiceById(invoiceId);
      form.dataset.invoiceId = invoice.id;
      form.dataset.invoiceNumber = invoice.number;
      document.getElementById('editor-view-title').textContent = `Edit Invoice ${invoice.number}`;
      this.invoiceEditorInstance.loadInvoiceData(invoice);
    } else {
      form.removeAttribute('data-invoice-id');
      form.removeAttribute('data-invoice-number');
      document.getElementById('editor-view-title').textContent = 'Create Invoice';
      this.invoiceEditorInstance.loadInvoiceData(null);
    }
  }

  viewInvoiceDetails(invoiceId) {
    this.currentView = 'invoiceDetail';
    this.activeInvoiceId = invoiceId;
    
    // Show view shell
    Object.keys(this.views).forEach(key => {
      this.views[key].classList.remove('active-view');
    });
    this.views.invoiceDetail.classList.add('active-view');

    const invoice = this.store.getInvoiceById(invoiceId);
    const currency = this.store.getSettings().currencySymbol;

    // Render print template
    const pdfContainer = document.getElementById('invoice-pdf-container');
    renderInvoicePDF(invoice, this.store, pdfContainer);

    // Toggle control buttons depending on status
    const payBtn = document.getElementById('detail-pay-btn');
    const sentBtn = document.getElementById('detail-sent-btn');
    const cancelBtn = document.getElementById('detail-cancel-btn');
    
    payBtn.style.display = invoice.status === 'Paid' || invoice.status === 'Cancelled' ? 'none' : 'inline-flex';
    sentBtn.style.display = invoice.status === 'Draft' ? 'inline-flex' : 'none';
    cancelBtn.style.display = invoice.status === 'Cancelled' || invoice.status === 'Paid' ? 'none' : 'inline-flex';

    // Hook View Action Buttons
    document.getElementById('detail-back-btn').onclick = () => {
      window.location.hash = '#/invoices';
    };

    document.getElementById('detail-edit-btn').onclick = () => {
      this.openInvoiceEditor(invoiceId);
    };

    // Print
    document.getElementById('detail-print-btn').onclick = () => {
      window.print();
    };

    // Mark as Sent
    sentBtn.onclick = () => {
      invoice.status = 'Sent';
      this.store.saveInvoice(invoice);
      this.viewInvoiceDetails(invoiceId);
    };

    // Log Payment Modal trigger
    payBtn.onclick = () => {
      const payments = invoice.payments || [];
      const paid = payments.reduce((sum, p) => sum + parseFloat(p.amount || 0), 0);
      const remaining = Math.max(0, invoice.total - paid);

      document.getElementById('pay-amount').value = remaining.toFixed(2);
      document.getElementById('pay-amount').max = remaining;
      document.getElementById('payment-modal-inv-no').textContent = invoice.number;
      
      document.getElementById('payment-modal').showModal();
    };

    // Cancel Invoice trigger
    cancelBtn.onclick = () => {
      if (confirm('Are you sure you want to cancel this invoice? This will zero out outstanding totals.')) {
        invoice.status = 'Cancelled';
        this.store.saveInvoice(invoice);
        this.viewInvoiceDetails(invoiceId);
      }
    };

    // Customer View simulator link
    document.getElementById('detail-portal-btn').onclick = () => {
      this.currentView = 'clientPortal';
      Object.keys(this.views).forEach(key => {
        this.views[key].classList.remove('active-view');
      });
      this.views.clientPortal.classList.add('active-view');
      this.setupClientPortalEvents(invoice);
    };

    // Portal Exit
    this.views.clientPortal.querySelector('#portal-back-btn').onclick = () => {
      this.viewInvoiceDetails(invoiceId);
    };

    // Email Preview Modal trigger
    document.getElementById('detail-email-btn').onclick = () => {
      this.openEmailPreviewModal(invoice);
    };
  }

  // --- EMAIL PREVIEW MODAL ---
  openEmailPreviewModal(invoice) {
    const settings = this.store.getSettings();
    const client = this.store.getClientById(invoice.clientId);
    const currency = settings.currencySymbol;
    const emailModal = document.getElementById('email-modal');

    const subject = `Invoice ${invoice.number} from ${settings.companyName}`;
    const body = `Dear ${client.contactPerson || 'Finance Team'},\n\nWe hope you are well. Please find attached invoice ${invoice.number} for services rendered, due on ${formatDate(invoice.dueDate)}.\n\nTotal Due: ${formatCurrency(invoice.total, settings.currencySymbol)}\n\nYou can view and pay your invoice online via our client portal.\n\nBest regards,\n${settings.companyName}\n${settings.email || ''}`;

    document.getElementById('email-to').value = client.email || '';
    document.getElementById('email-subject').value = subject;
    document.getElementById('email-body').value = body;
    
    // Mailto link trigger
    document.getElementById('email-send-mailto-btn').onclick = () => {
      const mailto = `mailto:${encodeURIComponent(client.email || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      window.open(mailto, '_blank');
      emailModal.close();
    };

    emailModal.showModal();
  }

  // --- SETTINGS VIEW ACTIONS ---
  setupSettingsListeners() {
    const form = document.getElementById('settings-form');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      
      const settings = {
        companyName: document.getElementById('settings-company-name').value,
        email: document.getElementById('settings-email').value,
        phone: document.getElementById('settings-phone').value,
        website: document.getElementById('settings-website').value,
        address: document.getElementById('settings-address').value,
        taxId: document.getElementById('settings-tax-id').value,
        currency: document.getElementById('settings-currency').value,
        currencySymbol: this.getCurrencySymbol(document.getElementById('settings-currency').value),
        invoicePrefix: document.getElementById('settings-prefix').value,
        nextInvoiceNumber: parseInt(document.getElementById('settings-next-number').value, 10) || 1001,
        defaultTerms: document.getElementById('settings-terms').value,
        defaultNotes: document.getElementById('settings-notes').value
      };

      this.store.saveSettings(settings);
      alert('Settings saved successfully!');
    });

    // --- DATA BACKUP & RESTORE ---
    document.getElementById('btn-backup-db').onclick = () => {
      const backupStr = this.store.exportJSON();
      const filename = `invoice_tracker_backup_${new Date().toISOString().split('T')[0]}.json`;
      downloadFile(backupStr, filename, 'application/json');
    };

    const importInput = document.getElementById('import-db-file');
    document.getElementById('btn-restore-db').onclick = () => importInput.click();
    
    importInput.onchange = (e) => {
      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
          try {
            const success = this.store.importJSON(event.target.result);
            if (success) {
              alert('Database restored successfully!');
              this.refreshCurrentView();
            }
          } catch (err) {
            alert('Failed to restore database. Please check file format: ' + err.message);
          }
        };
        reader.readAsText(file);
      }
    };

    // Reset database trigger
    document.getElementById('btn-reset-db').onclick = () => {
      if (confirm('WARNING: This will delete all custom settings, clients, products, and invoices. Are you sure you want to restore factory default mock data?')) {
        this.store.resetToMockData();
        this.refreshCurrentView();
        alert('Database restored to default mock data!');
      }
    };
  }

  getCurrencySymbol(currencyCode) {
    const currencyMap = {
      USD: '$',
      EUR: '€',
      GBP: '£',
      JPY: '¥',
      CAD: 'CA$',
      AUD: 'A$',
      INR: '₹'
    };
    return currencyMap[currencyCode] || '$';
  }

  // --- CSV SPREADSHEET EXPORTS ---
  setupCSVListeners() {
    // Export Invoices CSV
    const exportInvBtn = document.getElementById('export-invoices-csv-btn');
    if (exportInvBtn) {
      exportInvBtn.onclick = () => {
        const invoices = this.store.getInvoices();
        const rows = invoices.map(inv => {
          const client = this.store.getClientById(inv.clientId);
          const payments = inv.payments || [];
          const paid = payments.reduce((sum, p) => sum + parseFloat(p.amount || 0), 0);
          
          return {
            InvoiceNumber: inv.number,
            Client: client ? client.companyName : 'N/A',
            IssueDate: inv.issueDate,
            DueDate: inv.dueDate,
            PO_Number: inv.poNumber || '',
            Status: inv.status,
            Subtotal: inv.subtotal.toFixed(2),
            Tax: inv.tax.toFixed(2),
            Total: inv.total.toFixed(2),
            Paid: paid.toFixed(2),
            Balance: Math.max(0, inv.total - paid).toFixed(2)
          };
        });

        const headers = ['Invoice #', 'Client', 'Issue Date', 'Due Date', 'PO Number', 'Status', 'Subtotal', 'Tax', 'Total Billed', 'Amount Paid', 'Balance Due'];
        const keys = ['InvoiceNumber', 'Client', 'IssueDate', 'DueDate', 'PO_Number', 'Status', 'Subtotal', 'Tax', 'Total', 'Paid', 'Balance'];
        
        exportToCSV(rows, headers, keys, `invoice_ledger_${new Date().toISOString().split('T')[0]}.csv`);
      };
    }

    // Export Clients CSV
    const exportClientsBtn = document.getElementById('export-clients-csv-btn');
    if (exportClientsBtn) {
      exportClientsBtn.onclick = () => {
        const clients = this.store.getClients();
        const headers = ['Company Name', 'Contact Person', 'Email', 'Phone', 'Address', 'Tax ID / VAT'];
        const keys = ['companyName', 'contactPerson', 'email', 'phone', 'address', 'taxId'];
        
        exportToCSV(clients, headers, keys, `client_directory_${new Date().toISOString().split('T')[0]}.csv`);
      };
    }
  }

  setupAuth() {
    const token = localStorage.getItem('invoice_tracker_user_token');
    const authScreen = document.getElementById('auth-screen');
    const appContainer = document.querySelector('.app-container');

    if (!token) {
      authScreen.style.display = 'flex';
      appContainer.style.display = 'none';
      this.setupAuthForms();
    } else {
      authScreen.style.display = 'none';
      appContainer.style.display = 'flex';
      this.store.syncWithBackend();
    }

    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        localStorage.removeItem('invoice_tracker_user_token');
        localStorage.removeItem('invoice_tracker_user_email');
        localStorage.removeItem('business_invoice_tracker_db');
        window.location.reload();
      });
    }
  }

  setupAuthForms() {
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const errorMsg = document.getElementById('auth-error-msg');
    
    const goToRegister = document.getElementById('go-to-register');
    const goToLogin = document.getElementById('go-to-login');
    const subtitle = document.getElementById('auth-subtitle');

    goToRegister.addEventListener('click', (e) => {
      e.preventDefault();
      loginForm.style.display = 'none';
      registerForm.style.display = 'block';
      subtitle.textContent = 'Create an account to start billing';
      errorMsg.style.display = 'none';
    });

    goToLogin.addEventListener('click', (e) => {
      e.preventDefault();
      registerForm.style.display = 'none';
      loginForm.style.display = 'block';
      subtitle.textContent = 'Sign in to manage your professional invoices';
      errorMsg.style.display = 'none';
    });

    loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = document.getElementById('login-email').value;
      const password = document.getElementById('login-password').value;

      fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      })
      .then(res => {
        if (!res.ok) {
          return res.json().then(data => { throw new Error(data.error || 'Login failed') });
        }
        return res.json();
      })
      .then(data => {
        localStorage.setItem('invoice_tracker_user_token', data.token);
        localStorage.setItem('invoice_tracker_user_email', data.email);
        localStorage.removeItem('business_invoice_tracker_db');
        window.location.reload();
      })
      .catch(err => {
        errorMsg.textContent = err.message;
        errorMsg.style.display = 'block';
      });
    });

    registerForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = document.getElementById('register-email').value;
      const password = document.getElementById('register-password').value;
      const confirm = document.getElementById('register-confirm').value;

      if (password !== confirm) {
        errorMsg.textContent = 'Passwords do not match';
        errorMsg.style.display = 'block';
        return;
      }

      fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      })
      .then(res => {
        if (!res.ok) {
          return res.json().then(data => { throw new Error(data.error || 'Registration failed') });
        }
        return res.json();
      })
      .then(data => {
        localStorage.setItem('invoice_tracker_user_token', data.token);
        localStorage.setItem('invoice_tracker_user_email', data.email);
        localStorage.removeItem('business_invoice_tracker_db');
        window.location.reload();
      })
      .catch(err => {
        errorMsg.textContent = err.message;
        errorMsg.style.display = 'block';
      });
    });
  }
}

// Bootstrap Application
document.addEventListener('DOMContentLoaded', () => {
  window.invoiceApp = new App();
});

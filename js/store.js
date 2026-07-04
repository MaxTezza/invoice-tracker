// js/store.js

const STORE_KEY = 'business_invoice_tracker_db';

const DEFAULT_SETTINGS = {
  companyName: 'Apex Tech Solutions',
  email: 'billing@apextech.io',
  phone: '+1 (555) 234-5678',
  website: 'www.apextech.io',
  address: '456 Innovation Way, Suite 300\nSan Francisco, CA 94107',
  taxId: 'US-883192031',
  logo: '',
  currency: 'USD',
  currencySymbol: '$',
  defaultTerms: 'Net 30',
  defaultNotes: 'Thank you for your business! Remit payment to Chase Bank, Acc: XXXXXX-9876, Routing: XXXXXXX.',
  nextInvoiceNumber: 1001,
  invoicePrefix: 'INV-'
};

const MOCK_CLIENTS = [
  {
    id: 'c_1',
    companyName: 'Acme Corporation',
    contactPerson: 'John Wile',
    email: 'accounts@acme.com',
    phone: '+1 (555) 901-2345',
    address: '101 Desert Road\nPhoenix, AZ 85001',
    taxId: 'US-123456789'
  },
  {
    id: 'c_2',
    companyName: 'Stark Industries',
    contactPerson: 'Pepper Potts',
    email: 'finance@stark.com',
    phone: '+1 (212) 555-0199',
    address: '10880 Malibu Point\nMalibu, CA 90265',
    taxId: 'US-998877665'
  },
  {
    id: 'c_3',
    companyName: 'Wayne Enterprises',
    contactPerson: 'Lucius Fox',
    email: 'treasury@wayne.com',
    phone: '+1 (312) 555-0144',
    address: '1007 Mountain Drive\nGotham City, NJ 07001',
    taxId: 'US-554433221'
  }
];

const MOCK_PRODUCTS = [
  {
    id: 'p_1',
    name: 'Cloud Infrastructure Consulting',
    description: 'High-availability AWS/GCP architecture design, setup, and deployment orchestration.',
    price: 180.00,
    taxRate: 8.25
  },
  {
    id: 'p_2',
    name: 'Frontend Development Services',
    description: 'Responsive, accessible SPA implementation using modern technologies.',
    price: 140.00,
    taxRate: 8.25
  },
  {
    id: 'p_3',
    name: 'Security Vulnerability Audit',
    description: 'Full penetration testing, security auditing, and remediation reports.',
    price: 2500.00,
    taxRate: 0.00
  },
  {
    id: 'p_4',
    name: 'SaaS Monthly Maintenance Subscription',
    description: 'Ongoing server updates, bug fixes, backups, and security patches.',
    price: 499.00,
    taxRate: 5.00
  }
];

const MOCK_INVOICES = [
  {
    id: 'inv_1',
    number: 'INV-1001',
    clientId: 'c_1',
    issueDate: '2026-05-10',
    dueDate: '2026-06-09',
    poNumber: 'PO-2026-081',
    status: 'Paid',
    items: [
      {
        description: 'Cloud Infrastructure Consulting - Kubernetes Setup',
        quantity: 30,
        price: 180.00,
        taxRate: 8.25,
        discount: 0
      },
      {
        description: 'SaaS Monthly Maintenance Subscription - May 2026',
        quantity: 1,
        price: 499.00,
        taxRate: 5.00,
        discount: 10
      }
    ],
    discount: 5,
    tax: 467.43,
    subtotal: 5849.10,
    total: 6023.08,
    notes: 'Thank you for your business!',
    payments: [
      {
        id: 'pay_1',
        date: '2026-05-25',
        amount: 6023.08,
        method: 'Bank Transfer',
        reference: 'TXN-9028103'
      }
    ]
  },
  {
    id: 'inv_2',
    number: 'INV-1002',
    clientId: 'c_2',
    issueDate: '2026-05-20',
    dueDate: '2026-06-19',
    poNumber: 'PO-STARK-02',
    status: 'Sent',
    items: [
      {
        description: 'Security Vulnerability Audit - Core Platforms',
        quantity: 1,
        price: 2500.00,
        taxRate: 0.00,
        discount: 0
      },
      {
        description: 'Frontend Development Services - Iron Man HUD updates',
        quantity: 15,
        price: 140.00,
        taxRate: 8.25,
        discount: 0
      }
    ],
    discount: 0,
    tax: 173.25,
    subtotal: 4600.00,
    total: 4773.25,
    notes: 'Due in 30 days. Payments via wire transfer preferred.',
    payments: []
  },
  {
    id: 'inv_3',
    number: 'INV-1003',
    clientId: 'c_3',
    issueDate: '2026-04-15',
    dueDate: '2026-05-15',
    poNumber: 'PO-BAT-99',
    status: 'Overdue',
    items: [
      {
        description: 'Cloud Infrastructure Consulting - Batcave Server Migration',
        quantity: 50,
        price: 180.00,
        taxRate: 8.25,
        discount: 10
      }
    ],
    discount: 0,
    tax: 668.25,
    subtotal: 8100.00,
    total: 8768.25,
    notes: 'Please pay immediately. Overdue fees may apply.',
    payments: [
      {
        id: 'pay_2',
        date: '2026-05-01',
        amount: 3000.00,
        method: 'Credit Card',
        reference: 'CC-829103'
      }
    ]
  },
  {
    id: 'inv_4',
    number: 'INV-1004',
    clientId: 'c_2',
    issueDate: '2026-06-05',
    dueDate: '2026-07-05',
    poNumber: '',
    status: 'Draft',
    items: [
      {
        description: 'Frontend Development Services - Jarvis Web Interface',
        quantity: 8,
        price: 140.00,
        taxRate: 8.25,
        discount: 0
      }
    ],
    discount: 0,
    tax: 92.40,
    subtotal: 1120.00,
    total: 1212.40,
    notes: 'Draft invoice for pepper potts review.',
    payments: []
  }
];

export class Store {
  constructor() {
    this.data = {
      settings: { ...DEFAULT_SETTINGS },
      clients: [],
      products: [],
      invoices: []
    };
    this.loadFromLocalStorage();
  }

  loadFromLocalStorage() {
    try {
      const stored = localStorage.getItem(STORE_KEY);
      if (stored) {
        this.data = JSON.parse(stored);
        this.data.settings = { ...DEFAULT_SETTINGS, ...this.data.settings };
      } else {
        this.resetToMockData();
      }
    } catch (e) {
      console.error('Error loading data from LocalStorage', e);
      this.resetToMockData();
    }
    this.syncWithBackend();
  }

  syncWithBackend() {
    const token = localStorage.getItem('invoice_tracker_user_token');
    if (!token) return;

    fetch('/api/db', {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    })
      .then(res => {
        if (!res.ok) throw new Error('Network response not ok');
        return res.json();
      })
      .then(serverData => {
        if (serverData && typeof serverData === 'object' && Object.keys(serverData).length > 0) {
          this.data = serverData;
          localStorage.setItem(STORE_KEY, JSON.stringify(this.data));
          window.dispatchEvent(new CustomEvent('invoiceStoreUpdated'));
        }
      })
      .catch(err => {
        console.warn('Backend sync failed, using offline LocalStorage state:', err);
      });
  }

  saveToLocalStorage() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(this.data));
      window.dispatchEvent(new CustomEvent('invoiceStoreUpdated'));
    } catch (e) {
      console.error('Error saving data to LocalStorage', e);
    }
    this.pushToBackend();
  }

  pushToBackend() {
    const token = localStorage.getItem('invoice_tracker_user_token');
    if (!token) return;

    fetch('/api/db', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(this.data)
    })
    .catch(err => {
      console.error('Failed to sync changes to backend database:', err);
    });
  }

  resetToMockData() {
    this.data = {
      settings: { ...DEFAULT_SETTINGS },
      clients: [...MOCK_CLIENTS],
      products: [...MOCK_PRODUCTS],
      invoices: [...MOCK_INVOICES]
    };
    this.saveToLocalStorage();
  }

  getSettings() {
    return this.data.settings;
  }

  saveSettings(newSettings) {
    this.data.settings = { ...this.data.settings, ...newSettings };
    this.saveToLocalStorage();
  }

  getClients() {
    return this.data.clients;
  }

  getClientById(id) {
    return this.data.clients.find(c => c.id === id);
  }

  saveClient(client) {
    if (!client.id) {
      client.id = 'c_' + Date.now();
      this.data.clients.push(client);
    } else {
      const idx = this.data.clients.findIndex(c => c.id === client.id);
      if (idx !== -1) {
        this.data.clients[idx] = client;
      }
    }
    this.saveToLocalStorage();
    return client;
  }

  deleteClient(id) {
    const isUsed = this.data.invoices.some(inv => inv.clientId === id);
    if (isUsed) {
      throw new Error('Cannot delete client as they have associated invoices.');
    }
    this.data.clients = this.data.clients.filter(c => c.id !== id);
    this.saveToLocalStorage();
  }

  getProducts() {
    return this.data.products;
  }

  getProductById(id) {
    return this.data.products.find(p => p.id === id);
  }

  saveProduct(product) {
    if (!product.id) {
      product.id = 'p_' + Date.now();
      this.data.products.push(product);
    } else {
      const idx = this.data.products.findIndex(p => p.id === product.id);
      if (idx !== -1) {
        this.data.products[idx] = product;
      }
    }
    this.saveToLocalStorage();
    return product;
  }

  deleteProduct(id) {
    this.data.products = this.data.products.filter(p => p.id !== id);
    this.saveToLocalStorage();
  }

  getInvoices() {
    return this.data.invoices;
  }

  getInvoiceById(id) {
    return this.data.invoices.find(inv => inv.id === id);
  }

  saveInvoice(invoice) {
    if (!invoice.id) {
      invoice.id = 'inv_' + Date.now();
      const currentPrefix = this.data.settings.invoicePrefix || '';
      const currentNext = parseInt(this.data.settings.nextInvoiceNumber || 1001, 10);
      invoice.number = `${currentPrefix}${currentNext}`;
      
      this.data.settings.nextInvoiceNumber = currentNext + 1;
      this.data.invoices.push(invoice);
    } else {
      const idx = this.data.invoices.findIndex(inv => inv.id === invoice.id);
      if (idx !== -1) {
        if (!invoice.payments) {
          invoice.payments = this.data.invoices[idx].payments || [];
        }
        this.data.invoices[idx] = invoice;
      }
    }
    
    this.checkInvoiceOverdueStatus(invoice);
    this.saveToLocalStorage();
    return invoice;
  }

  checkInvoiceOverdueStatus(invoice) {
    if (invoice.status === 'Sent') {
      const todayStr = new Date().toISOString().split('T')[0];
      if (invoice.dueDate < todayStr) {
        invoice.status = 'Overdue';
      }
    }
  }

  updateAllOverdueStatuses() {
    const todayStr = new Date().toISOString().split('T')[0];
    let changed = false;
    this.data.invoices.forEach(inv => {
      if (inv.status === 'Sent' && inv.dueDate < todayStr) {
        inv.status = 'Overdue';
        changed = true;
      }
    });
    if (changed) {
      this.saveToLocalStorage();
    }
  }

  deleteInvoice(id) {
    this.data.invoices = this.data.invoices.filter(inv => inv.id !== id);
    this.saveToLocalStorage();
  }

  addPayment(invoiceId, payment) {
    const invoice = this.getInvoiceById(invoiceId);
    if (!invoice) throw new Error('Invoice not found');

    if (!invoice.payments) invoice.payments = [];
    payment.id = 'pay_' + Date.now();
    invoice.payments.push(payment);

    const totalPaid = invoice.payments.reduce((sum, p) => sum + parseFloat(p.amount), 0);
    if (totalPaid >= invoice.total) {
      invoice.status = 'Paid';
    }

    this.saveToLocalStorage();
    return invoice;
  }

  deletePayment(invoiceId, paymentId) {
    const invoice = this.getInvoiceById(invoiceId);
    if (!invoice) throw new Error('Invoice not found');

    invoice.payments = invoice.payments.filter(p => p.id !== paymentId);

    const totalPaid = invoice.payments.reduce((sum, p) => sum + parseFloat(p.amount), 0);
    if (totalPaid < invoice.total) {
      const todayStr = new Date().toISOString().split('T')[0];
      invoice.status = invoice.dueDate < todayStr ? 'Overdue' : 'Sent';
    }

    this.saveToLocalStorage();
    return invoice;
  }

  exportJSON() {
    return JSON.stringify(this.data, null, 2);
  }

  importJSON(jsonString) {
    try {
      const parsed = JSON.parse(jsonString);
      if (!parsed.settings || !Array.isArray(parsed.clients) || !Array.isArray(parsed.products) || !Array.isArray(parsed.invoices)) {
        throw new Error('Invalid database format. Missing required fields.');
      }
      this.data = parsed;
      this.saveToLocalStorage();
      return true;
    } catch (e) {
      console.error('Import failed', e);
      throw e;
    }
  }
}

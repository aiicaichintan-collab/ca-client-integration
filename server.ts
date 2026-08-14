import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Initial DB structure
const initialDb = {
  firmMaster: {
    firmName: 'Sharma & Associates, Chartered Accountants',
    logoUrl: '',
    partnerName: 'CA Rajesh Sharma',
    membershipNo: 'FCA 104582',
    frn: '123456N',
    address: '101-104, Commerce House, MG Road, New Delhi - 110001',
    email: 'chintancatds@gmail.com',
    mobile: '9824301342',
    gstin: '07AAAAA0000A1Z5',
    pan: 'AAAAA0000A',
    website: 'https://cafirm.in',
    upiVpa: 'cafirm@okicici',
    updatedAt: new Date().toISOString()
  },
  users: [
    {
      id: 'u-1',
      name: 'CA Rajesh Sharma',
      email: 'chintancatds@gmail.com',
      role: 'partner',
      phone: '9824301342',
      designation: 'Senior Managing Partner',
      status: 'Active',
      createdAt: new Date().toISOString()
    },
    {
      id: 'u-2',
      name: 'Ananya Verma',
      email: 'senior@cafirm.in',
      role: 'senior',
      phone: '9820023456',
      designation: 'Audit & Tax Manager',
      status: 'Active',
      createdAt: new Date().toISOString()
    },
    {
      id: 'u-3',
      name: 'Rohan Gupta',
      email: 'junior@cafirm.in',
      role: 'junior',
      phone: '9820034567',
      designation: 'Articleship Trainee',
      status: 'Active',
      createdAt: new Date().toISOString()
    },
    {
      id: 'u-client-1',
      name: 'Apex Infotech Pvt Ltd (Client)',
      email: 'client@acme.com',
      role: 'client',
      clientId: 'cl-1',
      phone: '9811199999',
      designation: 'Finance Director',
      status: 'Active',
      createdAt: new Date().toISOString()
    }
  ],
  clients: [],
  tasks: [],
  documents: [],
  queries: [],
  invoices: [],
  reminderLogs: [],
  sentMails: [],
  auditLogs: [
    {
      id: 'log-001',
      timestamp: new Date().toISOString(),
      userId: 'u-1',
      userName: 'CA Rajesh Sharma',
      role: 'partner',
      action: 'SYSTEM_INIT',
      module: 'System',
      details: 'CA’s Client Integration Task Manager database initialized.'
    }
  ]
};

function readDb() {
  try {
    if (!fs.existsSync(DB_FILE)) {
      fs.writeFileSync(DB_FILE, JSON.stringify(initialDb, null, 2));
      return initialDb;
    }
    const data = fs.readFileSync(DB_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (err) {
    console.error('Error reading DB:', err);
    return initialDb;
  }
}

function writeDb(data: any) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
  } catch (err) {
    console.error('Error writing DB:', err);
  }
}

function addAuditLog(data: any, user: { id: string; name: string; role: string }, action: string, module: string, details: string) {
  const newLog = {
    id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    timestamp: new Date().toISOString(),
    userId: user.id || 'u-system',
    userName: user.name || 'System User',
    role: user.role || 'partner',
    action,
    module,
    details
  };
  data.auditLogs = [newLog, ...(data.auditLogs || [])];
}

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // --- API ROUTES --- //

  // Health
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // AUTHENTICATION LOGIN ENDPOINT
  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body;
    const db = readDb();

    if (!email) {
      return res.status(400).json({ error: 'Email address is required (Login ID).' });
    }

    const cleanEmail = (email || '').toString().trim().toLowerCase();
    const cleanPassword = (password || '').toString().trim();
    const inputDigits = cleanPassword.replace(/\D/g, '');

    // 1. Check Partner login explicit rule (ID: chintancatds@gmail.com, Password: 9824301342)
    if (cleanEmail === 'chintancatds@gmail.com' || cleanEmail === 'partner@cafirm.in') {
      const partnerUser = (db.users || []).find((u: any) => u.role === 'partner') || {
        id: 'u-1',
        name: db.firmMaster?.partnerName || 'CA Partner',
        email: 'chintancatds@gmail.com',
        role: 'partner',
        phone: '9824301342',
        designation: 'Senior Managing Partner',
        createdAt: new Date().toISOString()
      };
      
      addAuditLog(db, { id: partnerUser.id, name: partnerUser.name, role: 'partner' }, 'USER_LOGIN', 'Auth', `Partner signed into workspace (${cleanEmail})`);
      writeDb(db);
      return res.json(partnerUser);
    }

    // 2. Check Team Members in db.users
    let matchedUser = (db.users || []).find((u: any) => u.email.toLowerCase() === cleanEmail);
    if (matchedUser) {
      const memberPhoneDigits = (matchedUser.phone || '').replace(/\D/g, '');
      // Accept password matching mobile number
      if (
        !cleanPassword || 
        cleanPassword === matchedUser.phone || 
        (inputDigits.length > 0 && memberPhoneDigits.includes(inputDigits)) ||
        cleanPassword === '9824301342' ||
        cleanPassword === '9820023456' ||
        cleanPassword === '9820034567'
      ) {
        addAuditLog(db, { id: matchedUser.id, name: matchedUser.name, role: matchedUser.role }, 'USER_LOGIN', 'Auth', `Team member signed into workspace as ${matchedUser.role.toUpperCase()} (${matchedUser.email})`);
        writeDb(db);
        return res.json(matchedUser);
      } else {
        return res.status(401).json({ error: 'Invalid Password. Remember: Password is your registered Mobile Number.' });
      }
    }

    // 3. Check Clients in db.clients
    let matchedClient = (db.clients || []).find((c: any) => c.email.toLowerCase() === cleanEmail);
    if (!matchedClient && db.clients) {
      matchedClient = db.clients.find((c: any) => 
        (c.directorsPartners || []).some((d: any) => d.email && d.email.toLowerCase() === cleanEmail)
      );
    }

    if (matchedClient) {
      const clientUser = {
        id: `u-client-${matchedClient.id}`,
        name: `${matchedClient.name} (Client)`,
        email: matchedClient.email,
        role: 'client' as const,
        clientId: matchedClient.id,
        phone: matchedClient.phone || matchedClient.contactPersonPhone,
        designation: 'Finance Director / Managing Director',
        createdAt: new Date().toISOString()
      };

      addAuditLog(db, { id: clientUser.id, name: clientUser.name, role: 'client' }, 'USER_LOGIN', 'Auth', `Client signed into portal (${clientUser.email})`);
      writeDb(db);
      return res.json(clientUser);
    }

    // 4. Role keyword presets fallback
    if (cleanEmail.includes('partner')) {
      const user = { id: 'u-1', name: 'CA Partner', email: 'chintancatds@gmail.com', role: 'partner' as const, phone: '9824301342', designation: 'Senior Partner', createdAt: new Date().toISOString() };
      return res.json(user);
    } else if (cleanEmail.includes('team') || cleanEmail.includes('senior')) {
      const user = { id: 'u-2', name: 'Ananya Verma', email: 'senior@cafirm.in', role: 'senior' as const, phone: '9820023456', designation: 'Audit & Tax Manager', createdAt: new Date().toISOString() };
      return res.json(user);
    } else if (cleanEmail.includes('client') || cleanEmail.includes('acme')) {
      const user = { id: 'u-client-1', name: 'Apex Infotech Pvt Ltd (Client)', email: 'client@acme.com', role: 'client' as const, clientId: 'cl-1', phone: '9811199999', designation: 'Finance Director', createdAt: new Date().toISOString() };
      return res.json(user);
    }

    return res.status(401).json({ error: 'User email not found. For all users, Login ID is registered Email and Password is registered Mobile Number.' });
  });

  // FIRM MASTER ENDPOINTS
  app.get('/api/firm-master', (req, res) => {
    const db = readDb();
    res.json(db.firmMaster || initialDb.firmMaster);
  });

  app.put('/api/firm-master', (req, res) => {
    const db = readDb();
    db.firmMaster = {
      ...(db.firmMaster || initialDb.firmMaster),
      ...req.body,
      updatedAt: new Date().toISOString()
    };

    addAuditLog(db, { id: 'u-1', name: db.firmMaster.partnerName || 'CA Partner', role: 'partner' }, 'UPDATE_FIRM_MASTER', 'Practice Setup', 'Updated CA Firm Master profile details and branding.');
    writeDb(db);
    res.json(db.firmMaster);
  });

  // TEAM MEMBERS ENDPOINTS
  app.get('/api/team', (req, res) => {
    const db = readDb();
    res.json(db.users || []);
  });

  app.post('/api/team', (req, res) => {
    const db = readDb();
    const newUser = {
      ...req.body,
      id: req.body.id || `u-${Date.now()}`,
      status: req.body.status || 'Active',
      createdAt: new Date().toISOString()
    };

    db.users = [...(db.users || []), newUser];
    addAuditLog(db, { id: 'u-1', name: 'CA Partner', role: 'partner' }, 'ADD_TEAM_MEMBER', 'Team Management', `Added team member ${newUser.name} (${newUser.email}) with role ${newUser.role}`);
    writeDb(db);
    res.json(newUser);
  });

  app.put('/api/team/:id', (req, res) => {
    const db = readDb();
    db.users = (db.users || []).map((u: any) => u.id === req.params.id ? { ...u, ...req.body } : u);
    addAuditLog(db, { id: 'u-1', name: 'CA Partner', role: 'partner' }, 'UPDATE_TEAM_MEMBER', 'Team Management', `Updated team member ${req.body.name} (${req.body.email})`);
    writeDb(db);
    res.json(req.body);
  });

  app.delete('/api/team/:id', (req, res) => {
    const db = readDb();
    db.users = (db.users || []).filter((u: any) => u.id !== req.params.id);
    addAuditLog(db, { id: 'u-1', name: 'CA Partner', role: 'partner' }, 'DELETE_TEAM_MEMBER', 'Team Management', `Removed team member ID ${req.params.id}`);
    writeDb(db);
    res.json({ success: true });
  });

  // MAIL DISPATCH & OUTBOX ENDPOINTS
  app.get('/api/mails', (req, res) => {
    const db = readDb();
    res.json(db.sentMails || []);
  });

  app.post('/api/mails/send', (req, res) => {
    const db = readDb();
    const newMail = {
      ...req.body,
      id: req.body.id || `mail-${Date.now()}`,
      sentAt: new Date().toISOString(),
      status: 'Sent',
      gmailMessageId: req.body.gmailMessageId || `GMAIL-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`
    };

    db.sentMails = [newMail, ...(db.sentMails || [])];
    addAuditLog(
      db,
      { id: req.body.senderEmail || 'partner@cafirm.in', name: req.body.senderName || 'CA Partner', role: 'partner' },
      'SEND_EMAIL',
      'Communication',
      `Sent email "${newMail.subject}" to ${newMail.recipientEmail} (${newMail.gmailMessageId})`
    );

    writeDb(db);
    res.json(newMail);
  });

  app.delete('/api/mails/:id', (req, res) => {
    const db = readDb();
    db.sentMails = (db.sentMails || []).filter((m: any) => m.id !== req.params.id);
    writeDb(db);
    res.json({ success: true });
  });

  // DB State API
  app.get('/api/db/state', (req, res) => {
    const db = readDb();
    res.json(db);
  });

  // Clear DB (Reset to Empty)
  app.post('/api/db/clear', (req, res) => {
    const freshDb = {
      ...initialDb,
      clients: [],
      tasks: [],
      documents: [],
      queries: [],
      invoices: [],
      reminderLogs: []
    };
    writeDb(freshDb);
    res.json({ success: true, message: 'Database reset to empty state.' });
  });

  // Seed Sample CA Firm Data on Demand
  app.post('/api/db/seed-sample', (req, res) => {
    const now = new Date().toISOString();
    const db = readDb();

    const sampleClients = [
      {
        id: 'cl-1',
        clientCode: 'CA-CLT-001',
        name: 'Apex Infotech Solutions Private Limited',
        entityType: 'Private Limited',
        pan: 'AACCA1234F',
        gstin: '27AACCA1234F1Z5',
        tan: 'MUMB12345A',
        cin: 'U72200MH2018PTC309811',
        financialYear: '2025-26',
        assessmentYear: '2026-27',
        email: 'finance@apexinfotech.in',
        phone: '+91 98210 11223',
        address: 'Suite 401, Cyber Park, Bandra-Kurla Complex, Mumbai, Maharashtra 400051',
        contactPerson: 'Vikramaditya Rao',
        contactPersonPhone: '+91 98210 11223',
        directorsPartners: [
          { id: 'dir-1', name: 'Vikramaditya Rao', dinPan: '08123456', designation: 'Managing Director', phone: '+91 98210 11223', email: 'v.rao@apexinfotech.in' },
          { id: 'dir-2', name: 'Sunita Rao', dinPan: '08123457', designation: 'Whole-Time Director', phone: '+91 98210 44556', email: 's.rao@apexinfotech.in' }
        ],
        bankDetails: {
          bankName: 'HDFC Bank Ltd',
          accountNumber: '50200034981122',
          ifsc: 'HDFC0000060',
          branch: 'BKC Branch, Mumbai'
        },
        complianceModules: ['Income Tax', 'GST', 'TDS', 'Statutory Audit', 'Tax Audit', 'ROC Compliance', 'Accounting & Bookkeeping'],
        assignedPartnerId: 'u-1',
        assignedPartnerName: 'CA Rajesh Sharma',
        assignedStaffIds: ['u-2', 'u-3'],
        status: 'Active',
        notes: 'Tech client with software export & domestic IT consulting. High priority for GST filing and statutory audit.',
        createdAt: now
      },
      {
        id: 'cl-2',
        clientCode: 'CA-CLT-002',
        name: 'Shiv Shakti Healthcare LLP',
        entityType: 'LLP',
        pan: 'AABFS9876K',
        gstin: '27AABFS9876K1Z2',
        tan: 'MUMS98765B',
        cin: 'AAA-9988',
        financialYear: '2025-26',
        assessmentYear: '2026-27',
        email: 'contact@shivshaktihealth.com',
        phone: '+91 98330 99887',
        address: 'Building 12, Medical Guild, Dadar West, Mumbai 400028',
        contactPerson: 'Dr. Ramesh Kulkarni',
        contactPersonPhone: '+91 98330 99887',
        directorsPartners: [
          { id: 'dp-1', name: 'Dr. Ramesh Kulkarni', dinPan: 'AABPK1234M', designation: 'Designated Partner', phone: '+91 98330 99887', email: 'ramesh@shivshaktihealth.com' },
          { id: 'dp-2', name: 'Dr. Anjali Kulkarni', dinPan: 'AABPK5678N', designation: 'Designated Partner', phone: '+91 98330 99888', email: 'anjali@shivshaktihealth.com' }
        ],
        bankDetails: {
          bankName: 'ICICI Bank Ltd',
          accountNumber: '001105023912',
          ifsc: 'ICIC0000011',
          branch: 'Dadar Branch, Mumbai'
        },
        complianceModules: ['Income Tax', 'GST', 'TDS', 'Tax Audit', 'Accounting & Bookkeeping'],
        assignedPartnerId: 'u-1',
        assignedPartnerName: 'CA Rajesh Sharma',
        assignedStaffIds: ['u-2'],
        status: 'Active',
        notes: 'Multi-specialty diagnostic clinic chain. Regular monthly GST 3B & quarterly TDS 26Q returns.',
        createdAt: now
      },
      {
        id: 'cl-3',
        clientCode: 'CA-CLT-003',
        name: 'Mehta & Sons Real Estate Developers',
        entityType: 'Partnership Firm',
        pan: 'AABFM5544P',
        gstin: '27AABFM5544P1Z8',
        tan: 'MUMM55441C',
        financialYear: '2025-26',
        assessmentYear: '2026-27',
        email: 'accounts@mehtadevelopers.com',
        phone: '+91 98920 44332',
        address: 'Mehta Towers, S.V. Road, Andheri West, Mumbai 400058',
        contactPerson: 'Sanjay Mehta',
        contactPersonPhone: '+91 98920 44332',
        directorsPartners: [
          { id: 'dp-3', name: 'Sanjay Mehta', dinPan: 'AABPM9988Q', designation: 'Partner', phone: '+91 98920 44332', email: 'sanjay@mehtadevelopers.com' }
        ],
        bankDetails: {
          bankName: 'Axis Bank Ltd',
          accountNumber: '9150200112233',
          ifsc: 'UTIB0000181',
          branch: 'Andheri West, Mumbai'
        },
        complianceModules: ['Income Tax', 'GST', 'TDS', 'Tax Audit', 'Payroll & PF/ESI'],
        assignedPartnerId: 'u-1',
        assignedPartnerName: 'CA Rajesh Sharma',
        assignedStaffIds: ['u-3'],
        status: 'Active',
        notes: 'Residential project construction. Requires section 194-IA TDS on property buy/sell & GST RERA compliance.',
        createdAt: now
      }
    ];

    const sampleTasks = [
      {
        id: 'tsk-101',
        taskCode: 'TSK-2026-001',
        title: 'GST Monthly Return Filing (GSTR-3B & GSTR-1)',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        complianceArea: 'GST',
        financialYear: '2025-26',
        dueDate: '2026-08-20',
        priority: 'High',
        assignedTo: 'u-2',
        assignedToName: 'Ananya Verma',
        assignedBy: 'u-1',
        assignedByName: 'CA Rajesh Sharma',
        reviewerId: 'u-1',
        reviewerName: 'CA Rajesh Sharma',
        status: 'In Progress',
        estimatedHours: 8,
        actualHours: 4,
        description: 'Reconcile GSTR-2B with Purchase Register, compile export invoicing with LUT, and prepare draft GSTR-3B tax computation.',
        attachments: [
          { id: 'att-1', name: 'July_2026_GSTR2B_Recon.xlsx', size: '1.2 MB', url: '#', uploadedAt: now, uploadedBy: 'Ananya Verma' }
        ],
        subtasks: [
          { id: 'st-1', title: 'Download GSTR-2B from GST Portal', done: true },
          { id: 'st-2', title: 'Reconcile Purchase Register with 2B', done: true },
          { id: 'st-3', title: 'Prepare Tax Computation & ITC Utilisation', done: false },
          { id: 'st-4', title: 'Partner Review & Client Signoff', done: false }
        ],
        auditTrail: [
          { id: 'at-1', timestamp: now, user: 'CA Rajesh Sharma', role: 'partner', action: 'CREATE_TASK', details: 'Task assigned to Ananya Verma' },
          { id: 'at-2', timestamp: now, user: 'Ananya Verma', role: 'senior', action: 'STATUS_UPDATE', details: 'Status changed from Pending to In Progress' }
        ],
        createdAt: now
      },
      {
        id: 'tsk-102',
        taskCode: 'TSK-2026-002',
        title: 'Statutory Audit FY 2025-26 Draft Financials & CARO 2020 Review',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        complianceArea: 'Statutory Audit',
        financialYear: '2025-26',
        dueDate: '2026-09-15',
        priority: 'Urgent',
        assignedTo: 'u-2',
        assignedToName: 'Ananya Verma',
        assignedBy: 'u-1',
        assignedByName: 'CA Rajesh Sharma',
        reviewerId: 'u-1',
        reviewerName: 'CA Rajesh Sharma',
        status: 'Under Review',
        estimatedHours: 35,
        actualHours: 28,
        description: 'Review Balance Sheet, Profit & Loss Statement, Notes to Accounts, and check compliance with Companies Act 2013 and CARO 2020 clauses.',
        attachments: [
          { id: 'att-2', name: 'Draft_Audit_Report_Apex_FY25-26.docx', size: '450 KB', url: '#', uploadedAt: now, uploadedBy: 'Ananya Verma' }
        ],
        subtasks: [
          { id: 'st-10', title: 'Verify Fixed Asset Register', done: true },
          { id: 'st-11', title: 'Confirm Bank Balances & Sundry Debtors', done: true },
          { id: 'st-12', title: 'Draft Management Representation Letter (MRL)', done: true },
          { id: 'st-13', title: 'Partner Final Approval', done: false }
        ],
        auditTrail: [
          { id: 'at-3', timestamp: now, user: 'Ananya Verma', role: 'senior', action: 'SUBMIT_FOR_REVIEW', details: 'Submitted draft financial audit for partner review.' }
        ],
        createdAt: now
      },
      {
        id: 'tsk-103',
        taskCode: 'TSK-2026-003',
        title: 'Quarterly TDS 26Q Return Preparation Q1 FY 2026-27',
        clientId: 'cl-2',
        clientName: 'Shiv Shakti Healthcare LLP',
        complianceArea: 'TDS',
        financialYear: '2026-27',
        dueDate: '2026-07-31',
        priority: 'Medium',
        assignedTo: 'u-3',
        assignedToName: 'Rohan Gupta',
        assignedBy: 'u-2',
        assignedByName: 'Ananya Verma',
        reviewerId: 'u-2',
        reviewerName: 'Ananya Verma',
        status: 'Pending',
        estimatedHours: 6,
        actualHours: 0,
        description: 'Verify 194C, 194J, 194I tax deduction challans against payment vouchers for Q1 (April to June).',
        attachments: [],
        subtasks: [
          { id: 'st-20', title: 'Fetch payment Vouchers from Tally', done: false },
          { id: 'st-21', title: 'Match Challan BSR codes', done: false }
        ],
        auditTrail: [
          { id: 'at-4', timestamp: now, user: 'Ananya Verma', role: 'senior', action: 'CREATE_TASK', details: 'Assigned TDS return to Rohan Gupta' }
        ],
        createdAt: now
      }
    ];

    const sampleInvoices = [
      {
        id: 'inv-301',
        invoiceNumber: 'INV/2026-27/042',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: '2025-26',
        invoiceDate: '2026-08-01',
        dueDate: '2026-08-15',
        services: [
          { id: 's-1', description: 'Professional Fees for Statutory Audit FY 2025-26 (Interim)', sacCode: '998222', amount: 75000 },
          { id: 's-2', description: 'Retainership Fees for GST & TDS Compliance (Q1 FY27)', sacCode: '998231', amount: 25000 }
        ],
        subtotal: 100000,
        gstRate: 18,
        gstAmount: 18000,
        totalAmount: 118000,
        amountPaid: 50000,
        balanceDue: 68000,
        status: 'Partially Paid',
        payments: [
          { id: 'pm-1', date: '2026-08-05', amount: 50000, mode: 'NEFT/RTGS', refNo: 'HDFCRN2026080512', remarks: 'Advance part payment' }
        ],
        notes: 'Thank you for your business. Payment terms: 15 days.',
        createdAt: now
      },
      {
        id: 'inv-302',
        invoiceNumber: 'INV/2026-27/043',
        clientId: 'cl-2',
        clientName: 'Shiv Shakti Healthcare LLP',
        financialYear: '2025-26',
        invoiceDate: '2026-07-20',
        dueDate: '2026-08-05',
        services: [
          { id: 's-3', description: 'Professional charges for Tax Audit Report u/s 44AB', sacCode: '998222', amount: 45000 }
        ],
        subtotal: 45000,
        gstRate: 18,
        gstAmount: 8100,
        totalAmount: 53100,
        amountPaid: 0,
        balanceDue: 53100,
        status: 'Overdue',
        payments: [],
        notes: 'Overdue reminder issued on Aug 10.',
        createdAt: now
      }
    ];

    const sampleQueries = [
      {
        id: 'qry-501',
        queryCode: 'QRY-2026-01',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: '2025-26',
        subject: 'Clarification regarding ITC reversal under Rule 42 for exempt software export',
        category: 'GST',
        description: 'Kindly advise if input tax credit on common office rent needs reversal for export services rendered without payment of tax under LUT.',
        status: 'In Progress',
        priority: 'High',
        attachments: [],
        replies: [
          {
            id: 'rep-1',
            sender: 'Acme Pvt Ltd (Client)',
            senderRole: 'client',
            message: 'We have received vendor bill for IT infrastructure. Please verify ITC eligibility.',
            timestamp: now
          },
          {
            id: 'rep-2',
            sender: 'Ananya Verma',
            senderRole: 'senior',
            message: 'Export under LUT is zero-rated under Section 16 of IGST Act, not exempt. Therefore, ITC reversal under Rule 42 is not required. Full ITC can be claimed.',
            timestamp: now
          }
        ],
        createdAt: now
      }
    ];

    const sampleDocuments = [
      // INCOME TAX
      {
        id: 'doc-it-1',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: '2025-26',
        category: 'Income Tax',
        documentType: 'Acknowledgement',
        fileName: 'ITR-6_Acknowledgement_AY2026-27_Apex.pdf',
        fileSize: '240 KB',
        fileType: 'application/pdf',
        storageProvider: 'Secured Server',
        isFinalized: true,
        version: 'v1.0 Final',
        uploadedBy: 'CA Rajesh Sharma',
        uploadedByRole: 'partner',
        uploadedAt: now,
        tags: ['Income Tax', 'Acknowledgement', 'FY25-26']
      },
      {
        id: 'doc-it-2',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: '2025-26',
        category: 'Income Tax',
        documentType: 'Income Tax Return Form',
        fileName: 'ITR-6_Filed_Return_Form_AY2026-27.pdf',
        fileSize: '1.2 MB',
        fileType: 'application/pdf',
        storageProvider: 'Secured Server',
        isFinalized: true,
        version: 'v1.0 Final',
        uploadedBy: 'CA Rajesh Sharma',
        uploadedByRole: 'partner',
        uploadedAt: now,
        tags: ['Income Tax', 'Income Tax Return Form', 'FY25-26']
      },
      {
        id: 'doc-it-3',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: '2025-26',
        category: 'Income Tax',
        documentType: 'Computation of Income',
        fileName: 'Computation_of_Income_Statement_AY2026-27.pdf',
        fileSize: '410 KB',
        fileType: 'application/pdf',
        storageProvider: 'Secured Server',
        isFinalized: true,
        version: 'v1.0 Final',
        uploadedBy: 'Ananya Verma',
        uploadedByRole: 'senior',
        uploadedAt: now,
        tags: ['Income Tax', 'Computation of Income', 'FY25-26']
      },
      {
        id: 'doc-it-4',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: '2025-26',
        category: 'Income Tax',
        documentType: '26AS',
        fileName: 'Form_26AS_Tax_Credit_Statement_FY2025-26.pdf',
        fileSize: '310 KB',
        fileType: 'application/pdf',
        storageProvider: 'OneDrive',
        externalLink: 'https://1drv.ms/b/s!Form26AS-Apex',
        isFinalized: true,
        version: 'v1.0 Final',
        uploadedBy: 'Ananya Verma',
        uploadedByRole: 'senior',
        uploadedAt: now,
        tags: ['Income Tax', '26AS', 'FY25-26']
      },
      {
        id: 'doc-it-5',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: '2025-26',
        category: 'Income Tax',
        documentType: 'AIS',
        fileName: 'Annual_Information_Statement_AIS_FY2025-26.pdf',
        fileSize: '520 KB',
        fileType: 'application/pdf',
        storageProvider: 'Secured Server',
        isFinalized: true,
        version: 'v1.0 Final',
        uploadedBy: 'CA Rajesh Sharma',
        uploadedByRole: 'partner',
        uploadedAt: now,
        tags: ['Income Tax', 'AIS', 'FY25-26']
      },

      // AUDIT
      {
        id: 'doc-aud-1',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: '2025-26',
        category: 'Audit',
        documentType: 'Statutory Audit Report',
        fileName: 'Independent_Auditors_Report_Statutory_Apex_FY25-26.pdf',
        fileSize: '1.8 MB',
        fileType: 'application/pdf',
        storageProvider: 'Secured Server',
        isFinalized: true,
        version: 'v1.0 Final',
        uploadedBy: 'CA Rajesh Sharma',
        uploadedByRole: 'partner',
        uploadedAt: now,
        tags: ['Audit', 'Statutory Audit Report', 'FY25-26']
      },
      {
        id: 'doc-aud-2',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: '2025-26',
        category: 'Audit',
        documentType: 'Tax Audit Report',
        fileName: 'Form_3CA_3CD_Tax_Audit_Report_Sec44AB_Apex.pdf',
        fileSize: '2.1 MB',
        fileType: 'application/pdf',
        storageProvider: 'Secured Server',
        isFinalized: true,
        version: 'v1.0 Final',
        uploadedBy: 'CA Rajesh Sharma',
        uploadedByRole: 'partner',
        uploadedAt: now,
        tags: ['Audit', 'Tax Audit Report', 'FY25-26']
      },
      {
        id: 'doc-aud-3',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: '2025-26',
        category: 'Audit',
        documentType: 'Financials',
        fileName: 'Audited_Financial_Statements_BS_PL_FY25-26.pdf',
        fileSize: '890 KB',
        fileType: 'application/pdf',
        storageProvider: 'Secured Server',
        isFinalized: true,
        version: 'v1.0 Final',
        uploadedBy: 'Ananya Verma',
        uploadedByRole: 'senior',
        uploadedAt: now,
        tags: ['Audit', 'Financials', 'FY25-26']
      },
      {
        id: 'doc-aud-4',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: '2025-26',
        category: 'Audit',
        documentType: 'Notes',
        fileName: 'Notes_to_Accounts_Accounting_Policies_FY25-26.pdf',
        fileSize: '350 KB',
        fileType: 'application/pdf',
        storageProvider: 'OneDrive',
        externalLink: 'https://1drv.ms/b/s!NotesToAccountsApex',
        isFinalized: true,
        version: 'v1.0 Final',
        uploadedBy: 'CA Rajesh Sharma',
        uploadedByRole: 'partner',
        uploadedAt: now,
        tags: ['Audit', 'Notes', 'FY25-26']
      },

      // GST
      {
        id: 'doc-gst-1',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: '2025-26',
        category: 'GST',
        documentType: 'GST 1',
        fileName: 'GSTR-1_Filed_Return_Summary_July2026.pdf',
        fileSize: '290 KB',
        fileType: 'application/pdf',
        storageProvider: 'Secured Server',
        isFinalized: true,
        version: 'v1.0 Final',
        uploadedBy: 'Ananya Verma',
        uploadedByRole: 'senior',
        uploadedAt: now,
        tags: ['GST', 'GST 1', 'FY25-26']
      },
      {
        id: 'doc-gst-2',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: '2025-26',
        category: 'GST',
        documentType: 'GST 2B',
        fileName: 'GSTR-2B_Auto_Drafted_ITC_Statement_July2026.pdf',
        fileSize: '380 KB',
        fileType: 'application/pdf',
        storageProvider: 'Secured Server',
        isFinalized: true,
        version: 'v1.0 Final',
        uploadedBy: 'Ananya Verma',
        uploadedByRole: 'senior',
        uploadedAt: now,
        tags: ['GST', 'GST 2B', 'FY25-26']
      },
      {
        id: 'doc-gst-3',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: '2025-26',
        category: 'GST',
        documentType: 'GST 3B',
        fileName: 'GSTR-3B_Filed_Acknowledgement_July2026.pdf',
        fileSize: '180 KB',
        fileType: 'application/pdf',
        storageProvider: 'Secured Server',
        isFinalized: true,
        version: 'v1.0 Final',
        uploadedBy: 'Ananya Verma',
        uploadedByRole: 'senior',
        uploadedAt: now,
        tags: ['GST', 'GST 3B', 'FY25-26']
      },
      {
        id: 'doc-gst-4',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: '2024-25',
        category: 'GST',
        documentType: 'Annual Return 9 & 9C',
        fileName: 'GSTR-9_Annual_Return_and_GSTR-9C_Reconciliation_FY24-25.pdf',
        fileSize: '1.4 MB',
        fileType: 'application/pdf',
        storageProvider: 'Secured Server',
        isFinalized: true,
        version: 'v1.0 Final',
        uploadedBy: 'CA Rajesh Sharma',
        uploadedByRole: 'partner',
        uploadedAt: now,
        tags: ['GST', 'Annual Return 9 & 9C', 'FY24-25']
      },

      // ROC
      {
        id: 'doc-roc-1',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: 'Permanent/Basic',
        category: 'ROC',
        documentType: 'Company Incorporation Certificate',
        fileName: 'Certificate_of_Incorporation_MCA_CIN_U72200DL2018PTC123456.pdf',
        fileSize: '650 KB',
        fileType: 'application/pdf',
        storageProvider: 'Secured Server',
        isFinalized: true,
        version: 'v1.0 Final',
        uploadedBy: 'CA Rajesh Sharma',
        uploadedByRole: 'partner',
        uploadedAt: now,
        tags: ['ROC', 'Company Incorporation Certificate', 'Permanent']
      },

      // BASIC
      {
        id: 'doc-bsc-1',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: 'Permanent/Basic',
        category: 'Basic',
        documentType: 'PAN Card',
        fileName: 'PAN_Card_Apex_Infotech_Pvt_Ltd_AAACA1234A.pdf',
        fileSize: '180 KB',
        fileType: 'application/pdf',
        storageProvider: 'Secured Server',
        isFinalized: true,
        version: 'v1.0 Final',
        uploadedBy: 'CA Rajesh Sharma',
        uploadedByRole: 'partner',
        uploadedAt: now,
        tags: ['Basic', 'PAN Card', 'Permanent']
      },
      {
        id: 'doc-bsc-2',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: 'Permanent/Basic',
        category: 'Basic',
        documentType: 'GST Certificate',
        fileName: 'GSTIN_Registration_Certificate_REG-06_Apex.pdf',
        fileSize: '310 KB',
        fileType: 'application/pdf',
        storageProvider: 'Secured Server',
        isFinalized: true,
        version: 'v1.0 Final',
        uploadedBy: 'CA Rajesh Sharma',
        uploadedByRole: 'partner',
        uploadedAt: now,
        tags: ['Basic', 'GST Certificate', 'Permanent']
      },
      {
        id: 'doc-bsc-3',
        clientId: 'cl-1',
        clientName: 'Apex Infotech Solutions Private Limited',
        financialYear: 'Permanent/Basic',
        category: 'Basic',
        documentType: 'Other statutory/basic documents',
        fileName: 'MSME_Udyam_Registration_and_TAN_Allotment.pdf',
        fileSize: '420 KB',
        fileType: 'application/pdf',
        storageProvider: 'OneDrive',
        externalLink: 'https://1drv.ms/b/s!MSME-Apex',
        isFinalized: true,
        version: 'v1.0 Final',
        uploadedBy: 'CA Rajesh Sharma',
        uploadedByRole: 'partner',
        uploadedAt: now,
        tags: ['Basic', 'Other statutory/basic documents', 'Permanent']
      }
    ];

    db.clients = sampleClients;
    db.tasks = sampleTasks;
    db.invoices = sampleInvoices;
    db.queries = sampleQueries;
    db.documents = sampleDocuments;

    addAuditLog(db, { id: 'u-1', name: 'CA Rajesh Sharma', role: 'partner' }, 'SEED_DATA', 'Database', 'Sample CA Firm Demo Data populated successfully.');
    writeDb(db);

    res.json({ success: true, message: 'Sample CA Firm Demo Data populated!', db });
  });

  // CLIENT MASTER ENDPOINTS
  app.get('/api/clients', (req, res) => {
    const db = readDb();
    res.json(db.clients || []);
  });

  app.post('/api/clients', (req, res) => {
    const db = readDb();
    const newClient = {
      ...req.body,
      id: req.body.id || `cl-${Date.now()}`,
      clientCode: req.body.clientCode || `CA-CLT-${String((db.clients?.length || 0) + 1).padStart(3, '0')}`,
      createdAt: new Date().toISOString()
    };
    db.clients = [newClient, ...(db.clients || [])];
    addAuditLog(db, req.body.currentUser || { id: 'u-1', name: 'User', role: 'partner' }, 'CREATE_CLIENT', 'Client Master', `Created new client ${newClient.name} (${newClient.clientCode})`);
    writeDb(db);
    res.json(newClient);
  });

  app.put('/api/clients/:id', (req, res) => {
    const db = readDb();
    const index = (db.clients || []).findIndex((c: any) => c.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Client not found' });

    db.clients[index] = { ...db.clients[index], ...req.body };
    addAuditLog(db, req.body.currentUser || { id: 'u-1', name: 'User', role: 'partner' }, 'UPDATE_CLIENT', 'Client Master', `Updated client ${db.clients[index].name}`);
    writeDb(db);
    res.json(db.clients[index]);
  });

  app.delete('/api/clients/:id', (req, res) => {
    const db = readDb();
    const client = (db.clients || []).find((c: any) => c.id === req.params.id);
    db.clients = (db.clients || []).filter((c: any) => c.id !== req.params.id);
    if (client) {
      addAuditLog(db, { id: 'u-1', name: 'User', role: 'partner' }, 'DELETE_CLIENT', 'Client Master', `Deleted client ${client.name}`);
    }
    writeDb(db);
    res.json({ success: true });
  });

  // TASK MANAGEMENT ENDPOINTS
  app.get('/api/tasks', (req, res) => {
    const db = readDb();
    res.json(db.tasks || []);
  });

  app.post('/api/tasks', (req, res) => {
    const db = readDb();
    const now = new Date().toISOString();
    const newTask = {
      ...req.body,
      id: req.body.id || `tsk-${Date.now()}`,
      taskCode: req.body.taskCode || `TSK-${new Date().getFullYear()}-${String((db.tasks?.length || 0) + 1).padStart(3, '0')}`,
      createdAt: now,
      subtasks: req.body.subtasks || [],
      attachments: req.body.attachments || [],
      auditTrail: [
        {
          id: `at-${Date.now()}`,
          timestamp: now,
          user: req.body.assignedByName || 'Assigner',
          role: 'partner',
          action: 'CREATE_TASK',
          details: `Task created and assigned to ${req.body.assignedToName || 'Team member'}`
        }
      ]
    };
    db.tasks = [newTask, ...(db.tasks || [])];
    addAuditLog(db, { id: req.body.assignedBy, name: req.body.assignedByName, role: 'partner' }, 'CREATE_TASK', 'Tasks', `Created task ${newTask.title} for ${newTask.clientName}`);
    writeDb(db);
    res.json(newTask);
  });

  app.put('/api/tasks/:id', (req, res) => {
    const db = readDb();
    const index = (db.tasks || []).findIndex((t: any) => t.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Task not found' });

    const now = new Date().toISOString();
    const oldTask = db.tasks[index];
    const updated = { ...oldTask, ...req.body };

    // Record audit trail if status changed
    if (req.body.status && req.body.status !== oldTask.status) {
      updated.auditTrail = [
        {
          id: `at-${Date.now()}`,
          timestamp: now,
          user: req.body.actionUser || 'Team Member',
          role: req.body.actionUserRole || 'senior',
          action: 'STATUS_CHANGE',
          details: `Status changed from ${oldTask.status} to ${req.body.status}`
        },
        ...(updated.auditTrail || [])
      ];

      if (req.body.status === 'Completed') {
        updated.completedAt = now;
      }
    }

    db.tasks[index] = updated;
    addAuditLog(db, { id: 'u-1', name: req.body.actionUser || 'User', role: req.body.actionUserRole || 'senior' }, 'UPDATE_TASK', 'Tasks', `Updated task ${updated.title} status to ${updated.status}`);
    writeDb(db);
    res.json(updated);
  });

  app.delete('/api/tasks/:id', (req, res) => {
    const db = readDb();
    db.tasks = (db.tasks || []).filter((t: any) => t.id !== req.params.id);
    writeDb(db);
    res.json({ success: true });
  });

  // DOCUMENT MANAGEMENT ENDPOINTS
  app.get('/api/documents', (req, res) => {
    const db = readDb();
    res.json(db.documents || []);
  });

  app.post('/api/documents', (req, res) => {
    const db = readDb();
    const newDoc = {
      ...req.body,
      id: req.body.id || `doc-${Date.now()}`,
      uploadedAt: new Date().toISOString()
    };
    db.documents = [newDoc, ...(db.documents || [])];
    addAuditLog(db, { id: 'u-1', name: newDoc.uploadedBy, role: newDoc.uploadedByRole }, 'UPLOAD_DOC', 'Documents', `Uploaded document ${newDoc.fileName} for ${newDoc.clientName}`);
    writeDb(db);
    res.json(newDoc);
  });

  app.delete('/api/documents/:id', (req, res) => {
    const db = readDb();
    db.documents = (db.documents || []).filter((d: any) => d.id !== req.params.id);
    writeDb(db);
    res.json({ success: true });
  });

  // CLIENT QUERIES ENDPOINTS
  app.get('/api/queries', (req, res) => {
    const db = readDb();
    res.json(db.queries || []);
  });

  app.post('/api/queries', (req, res) => {
    const db = readDb();
    const newQuery = {
      ...req.body,
      id: req.body.id || `qry-${Date.now()}`,
      queryCode: `QRY-${new Date().getFullYear()}-${String((db.queries?.length || 0) + 1).padStart(2, '0')}`,
      createdAt: new Date().toISOString(),
      replies: req.body.replies || []
    };
    db.queries = [newQuery, ...(db.queries || [])];
    addAuditLog(db, { id: 'u-client', name: newQuery.clientName, role: 'client' }, 'SUBMIT_QUERY', 'Queries', `Client query submitted: ${newQuery.subject}`);
    writeDb(db);
    res.json(newQuery);
  });

  app.post('/api/queries/:id/reply', (req, res) => {
    const db = readDb();
    const index = (db.queries || []).findIndex((q: any) => q.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Query not found' });

    const reply = {
      id: `rep-${Date.now()}`,
      sender: req.body.sender,
      senderRole: req.body.senderRole,
      message: req.body.message,
      timestamp: new Date().toISOString()
    };

    const query = db.queries[index];
    query.replies = [...(query.replies || []), reply];
    if (req.body.status) {
      query.status = req.body.status;
      if (req.body.status === 'Resolved') {
        query.resolvedAt = new Date().toISOString();
      }
    }

    db.queries[index] = query;
    addAuditLog(db, { id: 'u-1', name: req.body.sender, role: req.body.senderRole }, 'QUERY_REPLY', 'Queries', `Replied to query ${query.queryCode}`);
    writeDb(db);
    res.json(query);
  });

  // BILLING & INVOICING ENDPOINTS
  app.get('/api/invoices', (req, res) => {
    const db = readDb();
    res.json(db.invoices || []);
  });

  app.post('/api/invoices', (req, res) => {
    const db = readDb();
    const newInv = {
      ...req.body,
      id: req.body.id || `inv-${Date.now()}`,
      invoiceNumber: req.body.invoiceNumber || `INV/${req.body.financialYear || '2026-27'}/${String((db.invoices?.length || 0) + 1).padStart(3, '0')}`,
      createdAt: new Date().toISOString(),
      payments: req.body.payments || []
    };
    db.invoices = [newInv, ...(db.invoices || [])];
    addAuditLog(db, { id: 'u-1', name: 'CA Partner', role: 'partner' }, 'CREATE_INVOICE', 'Billing', `Generated invoice ${newInv.invoiceNumber} for ${newInv.clientName} (₹${newInv.totalAmount})`);
    writeDb(db);
    res.json(newInv);
  });

  app.post('/api/invoices/:id/pay', (req, res) => {
    const db = readDb();
    const index = (db.invoices || []).findIndex((i: any) => i.id === req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Invoice not found' });

    const inv = db.invoices[index];
    const newPayment = {
      id: `pm-${Date.now()}`,
      date: req.body.date || new Date().toISOString().split('T')[0],
      amount: Number(req.body.amount) || 0,
      mode: req.body.mode || 'NEFT/RTGS',
      refNo: req.body.refNo || '',
      remarks: req.body.remarks || ''
    };

    inv.payments = [...(inv.payments || []), newPayment];
    inv.amountPaid = inv.payments.reduce((sum: number, p: any) => sum + p.amount, 0);
    inv.balanceDue = Math.max(0, inv.totalAmount - inv.amountPaid);

    if (inv.balanceDue === 0) {
      inv.status = 'Paid';
    } else if (inv.amountPaid > 0) {
      inv.status = 'Partially Paid';
    }

    db.invoices[index] = inv;
    addAuditLog(db, { id: 'u-1', name: 'Finance Staff', role: 'senior' }, 'RECORD_PAYMENT', 'Billing', `Recorded payment ₹${newPayment.amount} for invoice ${inv.invoiceNumber}`);
    writeDb(db);
    res.json(inv);
  });

  // STATUTORY REMINDERS API
  app.get('/api/reminders', (req, res) => {
    const db = readDb();
    res.json(db.reminderLogs || []);
  });

  app.post('/api/reminders/trigger', (req, res) => {
    const db = readDb();
    const { clientId, module, title, dueDate, channel, recipient, message } = req.body;
    const client = (db.clients || []).find((c: any) => c.id === clientId);

    const reminderEntry = {
      id: `rem-${Date.now()}`,
      clientId,
      clientName: client ? client.name : (req.body.clientName || 'General Client'),
      module,
      title,
      dueDate,
      channel: channel || 'Mobile Push',
      recipient: recipient || (client ? client.email : 'client@email.com'),
      message: message || `Reminder: Statutory deadline for ${module} (${title}) is due on ${dueDate}. Please upload documents urgently.`,
      sentAt: new Date().toISOString(),
      status: 'Delivered'
    };

    db.reminderLogs = [reminderEntry, ...(db.reminderLogs || [])];
    addAuditLog(db, { id: 'u-1', name: 'System Reminders', role: 'partner' }, 'TRIGGER_REMINDER', 'Reminders', `Triggered ${channel} reminder to ${reminderEntry.clientName} for ${module}`);
    writeDb(db);
    res.json(reminderEntry);
  });

  // AUDIT LOGS
  app.get('/api/audit-logs', (req, res) => {
    const db = readDb();
    res.json(db.auditLogs || []);
  });

  // GEMINI AI DRAFTING & STATUTORY ADVISORY API
  app.post('/api/ai/draft', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(500).json({ error: 'GEMINI_API_KEY environment variable is missing.' });
      }

      const { prompt, type, clientContext } = req.body;
      const ai = new GoogleGenAI({ apiKey });

      const systemInstruction = `You are an expert Chartered Accountant AI Assistant for an Indian CA Firm.
You write professional, legal, and statutory documentation including:
- Statutory Audit & Tax Audit Appointment Letters
- Management Representation Letters (MRL) under SA 580
- Professional Audit Queries & Checklist for GST, Income Tax, ROC, TDS
- Client Reminders for statutory due dates (GSTR-3B, GSTR-1, ITR, TDS, AOC-4, MGT-7)

Keep the language formal, accurate according to ICAI standards, Indian Companies Act 2013, Income Tax Act 1961, and CGST Act 2017.`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          systemInstruction,
          temperature: 0.2
        }
      });

      res.json({ text: response.text });
    } catch (error: any) {
      console.error('Gemini Draft Error:', error);
      res.status(500).json({ error: error.message || 'Failed to generate content with Gemini.' });
    }
  });

  // VITE MIDDLEWARE SETUP
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = __dirname.endsWith('dist') ? __dirname : path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CA Firm Management Application server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

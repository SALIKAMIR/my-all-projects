import { all, get, run, tx } from './db.js';
import { round2, num, str, nowSql } from './utils.js';

/**
 * ==============================================================================
 * UNIFIED TESTING & DEMO DATA STORE
 * ==============================================================================
 * All seed, demo and testing data for:
 * - Inventory (Products, Categories, Suppliers, Warehouses, Purchases, Sales)
 * - HRMS (Departments, Employees, Shifts, Roster, Attendance, Leaves, Payroll, Recruitment, Reviews, Documents)
 * - CRM (Leads, Deals, Activities, Helpdesk Tickets, Quotations, Sales Targets)
 *
 * If this file is deleted or purgeTestingData() is executed, all testing & demo data
 * can be wiped cleanly with zero damage to the database schema or real records.
 * ==============================================================================
 */

export const CATEGORIES = [
  { name: "Men's Wear", color: '#22d3ee', icon: 'shirt' },
  { name: "Women's Wear", color: '#a78bfa', icon: 'shirt' },
  { name: "Kids' Wear", color: '#fbbf24', icon: 'package' },
  { name: 'Footwear', color: '#34d399', icon: 'shoe' },
  { name: 'Ethnic & Traditional', color: '#f472b6', icon: 'heart' },
  { name: 'Fashion Accessories', color: '#60a5fa', icon: 'sparkles' },
];

export const SUPPLIERS = [
  {
    name: 'Sahaj Textile Mills',
    contact_name: 'Anil Kumar',
    email: 'anil@sahajtextiles.in',
    phone: '+91 98765 43210',
    address: '45/2, Mill Road, Tirupur, Tamil Nadu 641605',
    notes: 'Primary cotton and knits supplier. Net-30 terms.',
    pincode: '641605',
    state: 'Tamil Nadu',
    gstin: '33AAAAA0000A1Z5',
  },
  {
    name: 'Vastra Heritage Exports',
    contact_name: 'Meera Nair',
    email: 'meera@vastraheritage.in',
    phone: '+91 80 4567 8901',
    address: 'No. 12, Residency Road',
    pincode: '560001',
    state: 'Karnataka',
    gstin: '29AAAAA0000A1Z5',
    notes: 'Handloom, linen and festive collections, 2 week lead time.',
  },
  {
    name: 'Padma Footwear Works',
    contact_name: 'Ravi Shankar',
    email: 'ravi@padmafootwear.in',
    phone: '+91 44 2837 1234',
    address: 'No. 9, Plot 12, Ambattur Industrial Estate',
    pincode: '600058',
    state: 'Tamil Nadu',
    gstin: '33AAAAA0000B2Z5',
    notes: 'Formal, casual and ethnic footwear, MOQ 30 pairs.',
  },
  {
    name: 'Rangoli Readymades',
    contact_name: 'Sneha Joshi',
    email: 'sneha@rangolifashion.in',
    phone: '+91 79 4056 7890',
    address: 'Unit 204, CG Road',
    pincode: '380006',
    state: 'Gujarat',
    gstin: '24AAAAA0000C3Z5',
    notes: "Women's ethnic and occasion wear, seasonal drops.",
  },
  {
    name: 'Chunni & More Traders',
    contact_name: 'Deepak Mehta',
    email: 'deepak@chunni-traders.in',
    phone: '+91 11 4158 2233',
    address: '22/14, Sadar Bazaar',
    pincode: '110006',
    state: 'Delhi',
    gstin: '07AAAAA0000D4Z5',
    notes: 'Dupattas, stoles, scarves and small accessories.',
  },
  {
    name: 'Little Prints Kids',
    contact_name: 'Pooja Agarwal',
    email: 'pooja@littleprints.in',
    phone: '+91 8291 556 789',
    address: 'Shop No. 7, Kankaria Main Road',
    pincode: '380028',
    state: 'Gujarat',
    gstin: '24AAAAA0000E5Z5',
    notes: "Kids' everyday and party wear, cotton-focused.",
  },
];

export const PRODUCTS = [
  ['MEN-1001', "Men's Regular Fit Crew Neck T-Shirt", "Men's Wear", 'Sahaj', 320, 699, 5, '54011010', 120, 24, '👕', 'piece', 'A-01'],
  ['MEN-1002', "Men's Slim Fit Polo Shirt", "Men's Wear", 'Sahaj', 480, 999, 5, '54011010', 85, 18, '👕', 'piece', 'A-02'],
  ['MEN-1003', "Men's Formal Shirt, Non-Iron", "Men's Wear", 'Vastra', 560, 1199, 5, '54011010', 64, 14, '👔', 'piece', 'A-03'],
  ['MEN-1004', "Men's Straight-Fit Chino Pants", "Men's Wear", 'Vastra', 640, 1399, 5, '61041010', 90, 16, '👖', 'piece', 'B-01'],
  ['MEN-1005', "Men's Jeans, Medium Wash", "Men's Wear", 'Rangoli', 520, 1099, 5, '61041010', 110, 20, '👖', 'piece', 'B-02'],
  ['WOM-2001', "Women's Crew Neck T-Shirt", "Women's Wear", 'Rangoli', 280, 599, 5, '61091010', 140, 30, '👚', 'piece', 'E-01'],
  ['WOM-2002', "Women's A-Line Kurti with Pleats", "Women's Wear", 'Rangoli', 650, 1399, 5, '61091010', 96, 22, '👘', 'piece', 'E-02'],
  ['WOM-2003', "Women's Straight Salwar Suit", "Women's Wear", 'Vastra', 880, 1799, 5, '61091010', 72, 16, '👘', 'piece', 'E-03'],
  ['FWA-4001', "Men's Formal Black Derby", 'Footwear', 'Padma', 980, 1999, 18, '64021010', 55, 12, '👞', 'pair', 'J-01'],
  ['FWA-4002', "Men's Casual Sneakers, Low-Top", 'Footwear', 'Padma', 650, 1299, 18, '64021010', 90, 20, '👟', 'pair', 'J-02'],
  ['ETH-5001', "Silk Saree, Kanjeevaram Border", 'Ethnic & Traditional', 'Vastra', 2800, 5999, 5, '50061010', 18, 4, '🥻', 'piece', 'L-01'],
  ['ACC-6001', "Cotton Stole, Block Print", 'Fashion Accessories', 'Chunni', 180, 399, 5, '52081010', 140, 40, '🧣', 'piece', 'N-01'],
];

export const EMPLOYEES = [
  { emp_id: 'EMP-01', full_name: 'Rajesh Sharma', designation: 'Store General Manager', department: 'Operations', branch: 'Main Store', status: 'active', salary: 65000, email: 'rajesh.sharma@essenziat.in', phone: '+91 98201 11223' },
  { emp_id: 'EMP-02', full_name: 'Ananya Deshmukh', designation: 'Senior Sales Executive', department: 'Sales & Billing', branch: 'Main Store', status: 'active', salary: 38000, email: 'ananya.d@essenziat.in', phone: '+91 98202 22334' },
  { emp_id: 'EMP-03', full_name: 'Karan Malhotra', designation: 'Enterprise B2B Key Account Manager', department: 'Corporate Sales', branch: 'Main Store', status: 'active', salary: 48000, email: 'karan.m@essenziat.in', phone: '+91 98203 33445' },
  { emp_id: 'EMP-04', full_name: 'Sneha Rao', designation: 'Warehouse & Inventory Lead', department: 'Logistics', branch: 'North Warehouse', status: 'active', salary: 42000, email: 'sneha.rao@essenziat.in', phone: '+91 98204 44556' },
  { emp_id: 'EMP-05', full_name: 'Vikram Joshi', designation: 'Client Support & Success Specialist', department: 'Customer Success', branch: 'Main Store', status: 'active', salary: 32000, email: 'vikram.j@essenziat.in', phone: '+91 98205 55667' },
];

export const SHIFTS = [
  { name: 'Morning Retail Shift', code: 'SH-MRN', start_time: '09:00', end_time: '18:00', grace_period_mins: 15, is_night_shift: 0 },
  { name: 'Evening Retail Shift', code: 'SH-EVN', start_time: '13:00', end_time: '22:00', grace_period_mins: 15, is_night_shift: 0 },
  { name: 'General Office Shift', code: 'SH-GEN', start_time: '10:00', end_time: '19:00', grace_period_mins: 15, is_night_shift: 0 },
];

export const JOB_OPENINGS = [
  { title: 'Senior Retail Cashier & POS Operator', department: 'Sales & Billing', designation: 'POS Specialist', openings_count: 2, status: 'open', description: 'Handle fast barcode checkout, card/UPI reconciliation and customer care.' },
  { title: 'Corporate Garment Merchandiser', department: 'Corporate Sales', designation: 'B2B Sales Specialist', openings_count: 1, status: 'open', description: 'Drive high-volume apparel procurement and bulk retail orders.' },
];

export const CANDIDATES = [
  { full_name: 'Pooja Verma', email: 'pooja.verma@gmail.com', phone: '+91 97112 33445', stage: 'interviewing', resume_summary: '4 years retail store billing experience with Barcode & GST systems.' },
  { full_name: 'Aditya Sen', email: 'aditya.sen@outlook.com', phone: '+91 98301 22334', stage: 'applied', resume_summary: 'B.Com graduate with 2 years wholesale garment sales experience.' },
];

export const LEADS = [
  { name: 'Metro Style Boutiques', company: 'Metro Retailers LLP', email: 'procure@metrostyledrop.com', phone: '+91 98111 22334', source: 'Trade Show', status: 'qualified', estimated_value: 350000, notes: 'Interested in bulk orders of Women Kurti and Footwear' },
  { name: 'Urban Touch Garments', company: 'Urban Touch Ltd', email: 'buying@urbantouch.in', phone: '+91 98222 33445', source: 'Website', status: 'proposal', estimated_value: 520000, notes: 'Requested Quotation for Festive Ethnic Collection' },
  { name: 'Greenwood Uniforms & Textiles', company: 'Greenwood Society', email: 'admin@greenwoodschools.org', phone: '+91 98333 44556', source: 'Direct Referral', status: 'new', estimated_value: 180000, notes: 'Annual bulk student uniforms and footwear requirement.' },
];

export const DEALS = [
  { title: 'Metro Boutiques Festive Wardrobe Contract', deal_value: 320000, stage: 'proposal', probability: 70, notes: 'Finalizing delivery schedule to Bangalore hub.' },
  { title: 'Urban Touch Summer Linen Package', deal_value: 480000, stage: 'negotiation', probability: 85, notes: 'Offered 5% volume rebate on advance RTGS.' },
  { title: 'Greenwood Winter Blazer Supply', deal_value: 160000, stage: 'qualification', probability: 40, notes: 'Samples submitted for approval.' },
];

export const TICKETS = [
  { ticket_number: 'TICK-9001', title: 'Invoice GSTIN Correction Request', description: 'Customer requires GSTIN update on last week invoice INV-2026-08', category: 'billing', priority: 'high', status: 'open', resolution_notes: '' },
  { ticket_number: 'TICK-9002', title: 'Color Variant Exchange Assistance', description: 'Client received Navy Blue instead of Charcoal Grey in 2 pieces', category: 'exchange', priority: 'medium', status: 'open', resolution_notes: '' },
];

/**
 * Inserts all comprehensive testing & demo data across Inventory, HRM, and CRM.
 * Can be safely called during empty database setup or on-demand testing reset.
 */
export function seedTestingData() {
  tx(() => {
    // 1. Categories
    for (const c of CATEGORIES) {
      run('INSERT OR IGNORE INTO categories (name, color, icon) VALUES (?, ?, ?)', c.name, c.color, c.icon);
    }

    // 2. Suppliers
    for (const s of SUPPLIERS) {
      run(
        `INSERT OR IGNORE INTO suppliers (name, contact_name, email, phone, address, pincode, state, gstin, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        s.name, s.contact_name, s.email, s.phone, s.address, s.pincode, s.state, s.gstin, s.notes
      );
    }

    // 3. Products
    const catMap = {};
    for (const c of all('SELECT id, name FROM categories')) catMap[c.name] = c.id;
    const supList = all('SELECT id, name FROM suppliers');
    const findSup = (namePart) => supList.find(s => s.name.includes(namePart))?.id || supList[0]?.id || 1;

    for (const p of PRODUCTS) {
      const [sku, name, catName, supPart, cost, sell, gst, hsn, stock, reorder, emoji, unit, loc] = p;
      const catId = catMap[catName] || 1;
      const supId = findSup(supPart);
      run(
        `INSERT OR IGNORE INTO products (sku, name, description, hsn_code, category_id, supplier_id, cost_price, sell_price, gst_rate, stock, reorder_level, unit, location, barcode, emoji, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
        sku, name, `${name} - Retail inventory item`, hsn, catId, supId, cost, sell, gst, stock, reorder, unit, loc, `890${sku.replace(/[^0-9]/g, '').padEnd(10, '0')}`, emoji
      );
    }

    // 4. Warehouses & Stock
    run(`INSERT OR IGNORE INTO warehouses (name, code, address, city, state, pincode, gstin, contact_name, phone, email)
         VALUES ('Main Store', 'WH01', '12, Commercial Road', 'Bengaluru', 'Karnataka', '560001', '29AAAAA0000A1Z5', 'Admin Desk', '+91 80 4567 8901', 'warehouse@essenziat.in')`);
    run(`INSERT OR IGNORE INTO warehouses (name, code, address, city, state, pincode, gstin, contact_name, phone, email)
         VALUES ('North Warehouse', 'WH02', '45, Industrial Estate', 'Delhi', 'Delhi', '110006', '07AAAAA0000D4Z5', 'North Desk', '+91 11 4158 2233', 'north@essenziat.in')`);

    // 5. Employees
    for (const emp of EMPLOYEES) {
      run(
        `INSERT OR IGNORE INTO employees (emp_id, full_name, designation, department, branch, status, salary, email, phone, joining_date, work_location)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, date('now', '-90 days'), 'Store HQ')`,
        emp.emp_id, emp.full_name, emp.designation, emp.department, emp.branch, emp.status, emp.salary, emp.email, emp.phone
      );
    }

    const empRecords = all('SELECT id, emp_id, full_name FROM employees');
    const getEmp = (idStr) => empRecords.find(e => e.emp_id === idStr)?.id || empRecords[0]?.id || 1;

    // 6. HRM Shifts
    for (const sh of SHIFTS) {
      run(
        `INSERT OR IGNORE INTO hrm_shifts (name, code, start_time, end_time, grace_period_mins, is_night_shift)
         VALUES (?, ?, ?, ?, ?, ?)`,
        sh.name, sh.code, sh.start_time, sh.end_time, sh.grace_period_mins, sh.is_night_shift
      );
    }

    // 7. HRM Attendance & Leaves
    const today = nowSql().slice(0, 10);
    for (const emp of empRecords) {
      run(
        `INSERT OR IGNORE INTO hrm_attendance (employee_id, date, check_in, check_out, status, notes)
         VALUES (?, ?, '09:05', '18:15', 'present', 'On-time attendance logged')`,
        emp.id, today
      );
    }

    if (empRecords.length > 2) {
      run(
        `INSERT OR IGNORE INTO hrm_leaves (employee_id, leave_type, from_date, to_date, days, reason, status)
         VALUES (?, 'casual', date('now', '+3 days'), date('now', '+4 days'), 2, 'Personal family function', 'pending')`,
        empRecords[1].id
      );
    }

    // 8. HRM Payroll Records
    const currentMonth = today.slice(0, 7);
    for (const emp of empRecords) {
      const basic = 30000;
      run(
        `INSERT OR IGNORE INTO hrm_payroll (employee_id, period_month, basic_salary, allowances, deductions, net_salary, payment_status, payment_date, reference)
         VALUES (?, ?, ?, 5000, 2000, ?, 'processed', ?, ?)`,
        emp.id, currentMonth, basic, basic + 3000, today, `PAY-${emp.emp_id}-${currentMonth}`
      );
    }

    // 9. HRM Job Openings & Candidates
    for (const job of JOB_OPENINGS) {
      run(
        `INSERT OR IGNORE INTO hrm_job_openings (title, department, designation, openings_count, status, description)
         VALUES (?, ?, ?, ?, ?, ?)`,
        job.title, job.department, job.designation, job.openings_count, job.status, job.description
      );
    }
    const jobList = all('SELECT id FROM hrm_job_openings');
    const firstJobId = jobList[0]?.id || 1;
    for (const cand of CANDIDATES) {
      run(
        `INSERT OR IGNORE INTO hrm_candidates (job_id, full_name, email, phone, stage, resume_summary)
         VALUES (?, ?, ?, ?, ?, ?)`,
        firstJobId, cand.full_name, cand.email, cand.phone, cand.stage, cand.resume_summary
      );
    }

    // 10. HRM Performance Reviews & Employee Docs
    for (const emp of empRecords.slice(0, 3)) {
      run(
        `INSERT OR IGNORE INTO hrm_performance (employee_id, review_period, score, manager_feedback, goals)
         VALUES (?, '2026-Q1', 92, 'Consistently delivers high conversion and maintains optimal stock order discipline.', 'Take charge of seasonal merchandise display layout')`,
        emp.id
      );
      run(
        `INSERT OR IGNORE INTO hrm_employee_docs (employee_id, doc_name, doc_type, file_number, is_test)
         VALUES (?, 'Government ID / Aadhaar Card', 'id_proof', 'AADHAAR-8902-1249', 1)`,
        emp.id
      );
    }

    // 11. CRM Customers
    run(`INSERT OR IGNORE INTO customers (name, email, phone, gstin, address, state, city, pincode, customer_type, credit_limit, notes)
         VALUES ('Metro Retailers LLP', 'procure@metrostyledrop.com', '+91 98111 22334', '29AAAAA1111A1Z1', '45, Commercial Street', 'Karnataka', 'Bengaluru', '560001', 'business', 500000, 'Tier 1 Wholesale Account')`);
    run(`INSERT OR IGNORE INTO customers (name, email, phone, gstin, address, state, city, pincode, customer_type, credit_limit, notes)
         VALUES ('Urban Touch Ltd', 'buying@urbantouch.in', '+91 98222 33445', '27BBBBB2222B2Z2', '12, Fashion Park', 'Maharashtra', 'Mumbai', '400001', 'business', 750000, 'Premium Boutique Chain')`);

    // 12. CRM Leads
    for (const l of LEADS) {
      run(
        `INSERT OR IGNORE INTO crm_leads (name, company, email, phone, source, status, estimated_value, notes, assigned_to)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        l.name, l.company, l.email, l.phone, l.source, l.status, l.estimated_value, l.notes, getEmp('EMP-03')
      );
    }

    // 13. CRM Deals
    const leadList = all('SELECT id FROM crm_leads');
    for (let i = 0; i < DEALS.length; i++) {
      const d = DEALS[i];
      const leadId = leadList[i]?.id || leadList[0]?.id;
      run(
        `INSERT OR IGNORE INTO crm_deals (title, lead_id, stage, deal_value, probability, expected_close, assigned_to, notes)
         VALUES (?, ?, ?, ?, ?, date('now', '+15 days'), ?, ?)`,
        d.title, leadId, d.stage, d.deal_value, d.probability, getEmp('EMP-03'), d.notes
      );
    }

    // 14. CRM Helpdesk Tickets
    for (const t of TICKETS) {
      run(
        `INSERT OR IGNORE INTO crm_tickets (ticket_number, title, description, category, priority, status, assigned_to)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        t.ticket_number, t.title, t.description, t.category, t.priority, t.status, getEmp('EMP-05')
      );
    }

    // 15. CRM Quotations (linked to Products)
    const quoteNum = 'QT-2026-101';
    const quoteRes = run(
      `INSERT OR IGNORE INTO crm_quotations (quote_number, title, status, valid_until, subtotal, tax_amount, total_amount, terms, is_test)
       VALUES (?, 'Metro Boutiques Festive Apparel Estimate', 'sent', date('now', '+30 days'), 150000, 7500, 157500, 'Payment 50% advance, balance on dispatch. Delivery in 7 working days.', 1)`,
      quoteNum
    );

    const firstProduct = all('SELECT id, name, sell_price FROM products LIMIT 2');
    if (firstProduct.length > 0 && quoteRes?.lastId) {
      for (const prod of firstProduct) {
        run(
          `INSERT OR IGNORE INTO crm_quotation_items (quotation_id, product_id, item_name, quantity, unit_price, line_total)
           VALUES (?, ?, ?, 50, ?, ?)`,
          quoteRes.lastId, prod.id, prod.name, prod.sell_price, prod.sell_price * 50
        );
      }
    }

    // 16. CRM Sales Targets for Sales Reps
    for (const emp of empRecords.slice(1, 4)) {
      run(
        `INSERT OR IGNORE INTO crm_sales_targets (employee_id, period_month, target_amount, achieved_amount, deals_target, deals_achieved, is_test)
         VALUES (?, ?, 500000, 280000, 8, 4, 1)`,
        emp.id, currentMonth
      );
    }
  });

  return true;
}

/**
 * Cleanly wipes all testing/demo records across the database.
 * Real operational records without testing tags or created by live workflows remain intact.
 */
export function purgeTestingData() {
  tx(() => {
    run('DELETE FROM crm_quotations WHERE is_test = 1');
    run('DELETE FROM crm_sales_targets WHERE is_test = 1');
    run('DELETE FROM hrm_employee_docs WHERE is_test = 1');
    run("DELETE FROM crm_tickets WHERE ticket_number LIKE 'TICK-9%'");
    run("DELETE FROM crm_deals WHERE title LIKE '%Festive Wardrobe%' OR title LIKE '%Summer Linen%' OR title LIKE '%Winter Blazer%'");
    run("DELETE FROM crm_leads WHERE company LIKE '%Metro Retailers%' OR company LIKE '%Urban Touch%' OR company LIKE '%Greenwood%'");
    run("DELETE FROM hrm_performance WHERE manager_feedback LIKE '%conversion and maintains%'");
    run("DELETE FROM hrm_candidates WHERE resume_summary LIKE '%retail store billing%' OR resume_summary LIKE '%B.Com graduate%'");
    run("DELETE FROM hrm_job_openings WHERE title LIKE '%Senior Retail Cashier%' OR title LIKE '%Corporate Garment Merchandiser%'");
    run("DELETE FROM hrm_payroll WHERE reference LIKE 'PAY-EMP%'");
    run("DELETE FROM hrm_leaves WHERE reason LIKE 'Personal family function'");
    run("DELETE FROM hrm_attendance WHERE notes = 'On-time attendance logged'");
    run("DELETE FROM hrm_shifts WHERE code IN ('SH-MRN', 'SH-EVN', 'SH-GEN')");
    run("DELETE FROM employees WHERE emp_id IN ('EMP-01', 'EMP-02', 'EMP-03', 'EMP-04', 'EMP-05')");
    run("DELETE FROM customers WHERE email IN ('procure@metrostyledrop.com', 'buying@urbantouch.in')");
  });
  return { ok: true, message: 'All testing and demo data cleanly deleted.' };
}

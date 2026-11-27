import { all, get, run, tx } from './db.js';
import { round2, num, str, nowSql } from './utils.js';

/** deterministic pseudo-random so a fresh install always looks the same */
let seedState = 20260412;
const rnd = () => {
  seedState = (seedState * 1103515245 + 12345) % 2147483648;
  return seedState / 2147483648;
};
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const int = (min, max) => Math.floor(rnd() * (max - min + 1)) + min;

const iso = (d) => new Date(d).toISOString().slice(0, 19).replace('T', ' ');

const CATEGORIES = [
  { name: "Men's Wear", color: '#22d3ee', icon: 'shirt' },
  { name: "Women's Wear", color: '#a78bfa', icon: 'shirt' },
  { name: "Kids' Wear", color: '#fbbf24', icon: 'package' },
  { name: 'Footwear', color: '#34d399', icon: 'shoe' },
  { name: 'Ethnic & Traditional', color: '#f472b6', icon: 'heart' },
  { name: 'Fashion Accessories', color: '#60a5fa', icon: 'sparkles' },
];

const SUPPLIERS = [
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
    notes: 'Women\'s ethnic and occasion wear, seasonal drops.',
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
    notes: 'Kids\' everyday and party wear, cotton-focused.',
  },
];

const C = (name) => CATEGORIES.findIndex((c) => c.name === name) + 1;
const S = (name) => SUPPLIERS.findIndex((s) => name.startsWith(s.name.split(' ')[0])) + 1;

const PRODUCTS = [
  // Men's Wear — GST 5% (readymade garments)
  ['MEN-1001', "Men's Regular Fit Crew Neck T-Shirt", "Men's Wear", 'Sahaj', 320, 699, 5, '54011010', 120, 24, '👕', 'piece', 'A-01'],
  ['MEN-1002', "Men's Slim Fit Polo Shirt", "Men's Wear", 'Sahaj', 480, 999, 5, '54011010', 85, 18, '👕', 'piece', 'A-02'],
  ['MEN-1003', "Men's Formal Shirt, Non-Iron", "Men's Wear", 'Vastra', 560, 1199, 5, '54011010', 64, 14, '👔', 'piece', 'A-03'],
  ['MEN-1004', "Men's Straight-Fit Chino Pants", "Men's Wear", 'Vastra', 640, 1399, 5, '61041010', 90, 16, '👖', 'piece', 'B-01'],
  ['MEN-1005', "Men's Jeans, Medium Wash", "Men's Wear", 'Rangoli', 520, 1099, 5, '61041010', 110, 20, '👖', 'piece', 'B-02'],
  ['MEN-1006', "Men's Casual Half-Sleeve Kurta", "Men's Wear", 'Vastra', 780, 1599, 5, '61041010', 42, 10, '🥻', 'piece', 'B-03'],
  ['MEN-1007', "Men's Nehru Jacket, Woven", "Men's Wear", 'Vastra', 1850, 3499, 5, '62011010', 18, 6, '🧥', 'piece', 'C-01'],
  ['MEN-1008', "Men's Party Blazer, Solid", "Men's Wear", 'Sahaj', 2200, 4299, 5, '62011010', 14, 5, '🧥', 'piece', 'C-02'],
  ['MEN-1009', "Men's Innerwear Crew Pack (3)", "Men's Wear", 'Sahaj', 240, 499, 5, '61121010', 180, 40, '🩲', 'pack', 'D-01'],

  // Women's Wear — GST 5% (readymade garments)
  ['WOM-2001', "Women's Crew Neck T-Shirt", "Women's Wear", 'Rangoli', 280, 599, 5, '61091010', 140, 30, '👚', 'piece', 'E-01'],
  ['WOM-2002', "Women's A-Line Kurti with Pleats", "Women's Wear", 'Rangoli', 650, 1399, 5, '61091010', 96, 22, '🥻', 'piece', 'E-02'],
  ['WOM-2003', "Women's Straight Salwar Suit", "Women's Wear", 'Vastra', 880, 1799, 5, '61091010', 72, 16, '🥻', 'piece', 'E-03'],
  ['WOM-2004', "Women's Anarkali Suit, Floor-Length", "Women's Wear", 'Vastra', 1950, 3999, 5, '62011010', 30, 8, '🥻', 'piece', 'F-01'],
  ['WOM-2005', "Women's Palazzo Trouser, Printed", "Women's Wear", 'Rangoli', 520, 999, 5, '61041010', 88, 20, '👖', 'piece', 'F-02'],
  ['WOM-2006', "Women's Denim A-Line Skirt", "Women's Wear", 'Rangoli', 480, 899, 5, '61042010', 64, 14, '👗', 'piece', 'F-03'],
  ['WOM-2007', "Women's Embroidered Maxi Dress", "Women's Wear", 'Vastra', 1350, 2799, 5, '62021010', 22, 6, '👗', 'piece', 'G-01'],
  ['WOM-2008', "Women's Lehenga Chic, Party", "Women's Wear", 'Vastra', 4200, 8999, 5, '62021010', 8, 3, '👗', 'piece', 'G-02'],

  // Kids' Wear — GST 5% (children's garments)
  ['KID-3001', "Kids' Boys T-Shirt, Printed", "Kids' Wear", 'Little', 180, 399, 5, '61091010', 200, 45, '👕', 'piece', 'H-01'],
  ['KID-3002', "Kids' Girls Frock, Floral", "Kids' Wear", 'Little', 320, 699, 5, '61091010', 120, 25, '👗', 'piece', 'H-02'],
  ['KID-3003', "Kids' Cotton Shorts, Elastic", "Kids' Wear", 'Little', 160, 349, 5, '61041010', 160, 35, '🩳', 'piece', 'H-03'],
  ['KID-3004', "Kids' School Uniform Shirt", "Kids' Wear", 'Sahaj', 220, 449, 5, '61091010', 140, 30, '👔', 'piece', 'H-04'],
  ['KID-3005', "Kids' Track Suit, Zippered", "Kids' Wear", 'Little', 480, 899, 5, '62011010', 70, 16, '🏃', 'set', 'I-01'],
  ['KID-3006', "Kids' Party Wear Romper", "Kids' Wear", 'Little', 280, 599, 5, '61091010', 90, 20, '👶', 'piece', 'I-02'],

  // Footwear — GST 5% (footwear below ₹1000), 18% above
  ['FWA-4001', "Men's Formal Black Derby", 'Footwear', 'Padma', 980, 1999, 18, '64021010', 55, 12, '👞', 'pair', 'J-01'],
  ['FWA-4002', "Men's Casual Sneakers, Low-Top", 'Footwear', 'Padma', 650, 1299, 18, '64021010', 90, 20, '👟', 'pair', 'J-02'],
  ['FWA-4003', "Men's Ethnic Mojari, Embroidered", 'Footwear', 'Padma', 780, 1499, 18, '64021010', 40, 10, '👞', 'pair', 'J-03'],
  ['FWA-4004', "Women's Ballerina Flats", 'Footwear', 'Padma', 480, 899, 5, '64021010', 72, 16, '👡', 'pair', 'J-04'],
  ['FWA-4005', "Women's Wedge Heels, Block", 'Footwear', 'Padma', 1100, 2299, 18, '64021010', 38, 8, '👠', 'pair', 'J-05'],
  ['FWA-4006', "Women's Kolhapuri Chappals", 'Footwear', 'Padma', 520, 999, 5, '64021010', 60, 14, '👡', 'pair', 'J-06'],
  ['FWA-4007', "Unisex Flip-Flops, Home & Travel", 'Footwear', 'Padma', 180, 399, 5, '64021010', 180, 50, '🩴', 'pair', 'K-01'],
  ['FWA-4008', "Kids' School Shoes, Velcro", 'Footwear', 'Padma', 380, 699, 5, '64021010', 110, 28, '👟', 'pair', 'K-02'],

  // Ethnic & Traditional — mixed GST based on material
  ['ETH-5001', "Silk Saree, Kanjeevaram Border", 'Ethnic & Traditional', 'Vastra', 2800, 5999, 5, '50061010', 18, 4, '👘', 'piece', 'L-01'],
  ['ETH-5002', "Cotton Saree, Hand-Block Print", 'Ethnic & Traditional', 'Vastra', 780, 1499, 5, '52081010', 56, 12, '👘', 'piece', 'L-02'],
  ['ETH-5003', "Chikankari Kurta Set, Lucknowi", 'Ethnic & Traditional', 'Rangoli', 1650, 3299, 5, '61091010', 24, 6, '🥻', 'piece', 'L-03'],
  ['ETH-5004', "Banarasi Lehenga, Zari Work", 'Ethnic & Traditional', 'Vastra', 5200, 11999, 5, '62021010', 6, 2, '👗', 'piece', 'L-04'],
  ['ETH-5005', "Men's Pathani Suit, Woven", 'Ethnic & Traditional', 'Vastra', 1850, 3799, 5, '62011010', 16, 5, '🥻', 'piece', 'L-05'],
  ['ETH-5006', "Women's Lehenga Choli, Mirror Work", 'Ethnic & Traditional', 'Rangoli', 3200, 7499, 5, '62021010', 10, 3, '👗', 'piece', 'M-01'],

  // Fashion Accessories — mostly 5% or 12%
  ['ACC-6001', "Cotton Stole, Block Print", 'Fashion Accessories', 'Chunni', 180, 399, 5, '52081010', 140, 40, '🧣', 'piece', 'N-01'],
  ['ACC-6002', "Silk Dupatta, Zari Border", 'Fashion Accessories', 'Vastra', 420, 899, 5, '50061010', 90, 20, '🧣', 'piece', 'N-02'],
  ['ACC-6003', "Leather Belts Set (2 pc)", 'Fashion Accessories', 'Padma', 220, 449, 18, '42021010', 60, 14, '👜', 'set', 'N-03'],
  ['ACC-6004', "Jutti Embellished Clutch", 'Fashion Accessories', 'Chunni', 380, 799, 5, '42021010', 40, 10, '👛', 'piece', 'O-01'],
  ['ACC-6005', "Oxidized Silver Earrings", 'Fashion Accessories', 'Chunni', 120, 299, 3, '71151010', 120, 30, '📿', 'pair', 'O-02'],
  ['ACC-6006', "Kundan Bangle Set (6 pc)", 'Fashion Accessories', 'Chunni', 160, 349, 3, '71151010', 80, 20, '💍', 'set', 'O-03'],
  ['ACC-6007', "Fabric Hair Scarf, Printed", 'Fashion Accessories', 'Chunni', 80, 199, 5, '52081010', 160, 40, '🧵', 'piece', 'P-01'],
];

export function seedIfEmpty() {
  const existing = get('SELECT COUNT(*) AS c FROM products');
  if (existing && existing.c > 0) return false;

  tx(() => {
    for (const c of CATEGORIES) {
      run('INSERT INTO categories (name, color, icon) VALUES (?, ?, ?)', c.name, c.color, c.icon);
    }
    for (const s of SUPPLIERS) {
      run(
        'INSERT INTO suppliers (name, contact_name, email, phone, address, pincode, state, gstin, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        s.name,
        s.contact_name,
        s.email,
        s.phone,
        s.address,
        s.pincode || '',
        s.state || '',
        s.gstin || '',
        s.notes,
        new Date(Date.now() - 300 * 86400000).toISOString().slice(0, 19).replace('T', ' '),
      );
    }
    for (const p of PRODUCTS) {
      const [sku, name, cat, sup, cost, sell, gst, hsn, stock, reorder, emoji, unit, loc] = p;
      run(
        `INSERT INTO products (sku, name, description, hsn_code, category_id, supplier_id, cost_price, sell_price, gst_rate, stock,
          reorder_level, unit, location, barcode, emoji, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        sku,
        name,
        `${name} — ${cat} line, sourced from verified Indian manufacturers and stocked for retail and boutique fit-outs. HSN ${hsn}.`,
        hsn,
        C(cat),
        S(sup),
        cost,
        sell,
        gst,
        stock,
        reorder,
        unit,
        loc,
        `890${String(100000 + Math.floor(rnd() * 899999))}`,
        emoji,
        new Date(Date.now() - (250 - int(0, 40)) * 86400000).toISOString().slice(0, 19).replace('T', ' '),
        new Date(Date.now() - int(0, 12) * 86400000).toISOString().slice(0, 19).replace('T', ' '),
      );
    }

    const products = all('SELECT id, sku, name, sell_price, cost_price, gst_rate, hsn_code FROM products');
    const priced = products.map((p) => ({ ...p }));
    const hot = [1, 2, 3, 6, 13, 15, 16, 23, 24, 26, 30, 31, 33];

    /* ---------- sales history: 8 months ---------- */
    const payMethods = ['upi', 'upi', 'upi', 'card', 'cash', 'wallet'];
    let orderSeq = 1000;
    const now = Date.now();

    for (let day = 240; day >= 0; day--) {
      const date = new Date(now - day * 86400000);
      const weekend = date.getDay() === 0 || date.getDay() === 6;
      const growth = 1 + (240 - day) / 480;
      const count = Math.round((weekend ? 3 : 2) * growth * (0.5 + rnd()));

      for (let n = 0; n < count; n++) {
        const lineCount = int(1, 3);
        const chosen = new Set();
        const lines = [];
        for (let l = 0; l < lineCount; l++) {
          const prod = rnd() < 0.62 ? products[hot[int(0, hot.length - 1)] - 1] : pick(priced);
          if (!prod || chosen.has(prod.id)) continue;
          chosen.add(prod.id);
          const qty = prod.sell_price < 500 ? int(1, 5) : int(1, 2);
          const unitPrice = Math.round(prod.sell_price * (0.94 + rnd() * 0.1) * 100) / 100;
          lines.push({ ...prod, qty, unitPrice });
        }
        if (!lines.length) continue;

        const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
        const discount = rnd() < 0.18 ? Math.round(subtotal * 0.05 * 100) / 100 : 0;
        const taxableTotal = Math.round((subtotal - discount) * 100) / 100;
        // GST at 5% on discounted taxable value (proportional per line)
        let gstTotal = 0;
        const gstRate = 5;
        const lineGstMap = new Map();
        for (const l of lines) {
          const lineValue = l.unitPrice * l.qty;
          const lineShare = subtotal > 0 ? (lineValue / subtotal) * discount : 0;
          const taxableValue = round2(Math.max(0, lineValue - lineShare));
          const gstAmount = round2((taxableValue * gstRate) / 100);
          gstTotal += gstAmount;
          lineGstMap.set(l.id, { taxableValue, gstAmount });
        }
        gstTotal = round2(gstTotal);
        const total = round2(taxableTotal + gstTotal);
        const costTotal = lines.reduce((s, l) => s + l.cost_price * l.qty, 0);
        const stamp = new Date(
          date.getFullYear(),
          date.getMonth(),
          date.getDate(),
          int(10, 21),
          int(0, 59),
          int(0, 59),
        );

        const customer = pick(['Walk-in', 'Walk-in', 'Walk-in', 'Priya Sharma', 'Rohan Mehta', 'Ananya Reddy', 'Team Fabric Bazaar', 'Kavya Nair']);
        const isB2B = customer.includes('Team') || customer === 'Kavya Nair';
        const customerGstin = isB2B ? '27AAAAA0000A1Z5' : '';
        const tcsRate = isB2B ? 0.1 : 0;
        const taxableForTcs = round2(subtotal - discount + gstTotal);
        const tcsTotal = round2(taxableForTcs * tcsRate / 100);
        const totalWithTcs = round2(taxableForTcs + tcsTotal);
        const sale = run(
          `INSERT INTO sales (order_number, customer_name, customer_gstin, customer_type, payment_method, subtotal, discount, gst_total, cess, tcs_total, tds_total, total, cost_total, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          `ORD-${orderSeq++}`,
          customer,
          customerGstin,
          isB2B ? 'business' : 'individual',
          pick(payMethods),
          Math.round(subtotal * 100) / 100,
          discount,
          gstTotal,
          0,
          tcsTotal,
          0,
          totalWithTcs,
          Math.round(costTotal * 100) / 100,
          iso(stamp),
        );

        for (const l of lines) {
          const gm = lineGstMap.get(l.id) || { taxableValue: round2(l.unitPrice * l.qty), gstAmount: 0 };
          const lineValue = l.unitPrice * l.qty;
          const lineShare = subtotal > 0 ? lineValue / subtotal : 0;
          const tcsAmount = round2(tcsTotal * lineShare);
          run(
            'INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, unit_cost, hsn_code, taxable_value, gst_amount, gst_rate, tcs_amount, tds_amount) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            sale.lastId,
            l.id,
            l.qty,
            l.unitPrice,
            l.cost_price,
            l.hsn_code || '',
            gm.taxableValue,
            gm.gstAmount,
            gstRate,
            tcsAmount,
            0,
          );
          run(
            `INSERT INTO movements (product_id, type, quantity, reason, reference, unit_cost, actor, created_at)
             VALUES (?, 'out', ?, 'Sale', ?, ?, 'pos', ?)`,
            l.id,
            -l.qty,
            `ORD-${sale.lastId}`,
            l.cost_price,
            iso(stamp),
          );
        }
      }
    }

    /* ---------- restocks / adjustments ---------- */
    for (let i = 0; i < 46; i++) {
      const prod = pick(priced);
      const stamp = new Date(now - int(0, 75) * 86400000 - int(0, 20) * 3600000);
      const qty = int(5, 60);
      run(
        `INSERT INTO movements (product_id, type, quantity, reason, reference, unit_cost, actor, created_at)
         VALUES (?, 'in', ?, 'Restock received', ?, ?, 'warehouse', ?)`,
        prod.id,
        qty,
        `GRN-${4100 + i}`,
        prod.cost_price,
        iso(stamp),
      );
    }
    for (let i = 0; i < 9; i++) {
      const prod = pick(priced);
      const stamp = new Date(now - int(0, 40) * 86400000);
      run(
        `INSERT INTO movements (product_id, type, quantity, reason, reference, unit_cost, actor, created_at)
         VALUES (?, 'adjust', ?, 'Cycle count correction', ?, ?, 'auditor', ?)`,
        prod.id,
        rnd() > 0.5 ? int(1, 4) : -int(1, 3),
        `ADJ-${900 + i}`,
        prod.cost_price,
        iso(stamp),
      );
    }

    /* ---------- purchase orders ---------- */
    const poPlan = [
      { days: 42, status: 'received', items: [[1, 10], [2, 8], [7, 6]] },
      { days: 21, status: 'received', items: [[9, 2], [10, 3], [14, 10]] },
      { days: 6, status: 'pending', items: [[4, 4], [26, 40], [27, 50]] },
      { days: 3, status: 'pending', items: [[34, 24], [35, 20], [33, 30]] },
      { days: 12, status: 'cancelled', items: [[12, 6], [11, 4]] },
    ];
    let poSeq = 2100;
    for (const plan of poPlan) {
      const created = new Date(now - plan.days * 86400000);
      let subtotal = 0;
      let gstTotal = 0;
      const lines = plan.items.map(([productIdx, qty]) => {
        const p = priced[productIdx - 1];
        const taxableValue = round2(p.cost_price * qty);
        const gstAmt = round2((taxableValue * num(p.gst_rate, 5)) / 100);
        subtotal += taxableValue;
        gstTotal += gstAmt;
        return { p, qty, taxableValue, gstAmt, gstRate: num(p.gst_rate, 5) };
      });
      subtotal = round2(subtotal);
      gstTotal = round2(gstTotal);
      const total = round2(subtotal + gstTotal);
      const supplierId = get('SELECT supplier_id FROM products WHERE id = ?', lines[0].p.id).supplier_id;
      const supplier = get('SELECT * FROM suppliers WHERE id = ?', supplierId);
      const po = run(
        `INSERT INTO purchases (po_number, supplier_id, supplier_gstin, status, expected_date, notes, subtotal, gst_total, total, created_at, received_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        `PO-${poSeq++}`,
        supplierId,
        str(supplier?.gstin || ''),
        plan.status,
        iso(created.getTime() + 10 * 86400000).slice(0, 10),
        plan.status === 'pending' ? 'Awaiting dock confirmation at supplier godown.' : 'Standard replenishment from verified supplier.',
        subtotal,
        gstTotal,
        total,
        iso(created),
        plan.status === 'received' ? iso(created.getTime() + 6 * 86400000) : null,
      );
      for (const { p, qty, taxableValue, gstAmt, gstRate } of lines) {
        run('INSERT INTO purchase_items (purchase_id, product_id, quantity, unit_cost, hsn_code, taxable_value, gst_amount, gst_rate) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', po.lastId, p.id, qty, p.cost_price, p.hsn_code || '', taxableValue, gstAmt, gstRate);
        if (plan.status === 'received') {
          run(
            `INSERT INTO movements (product_id, type, quantity, reason, reference, unit_cost, actor, created_at)
             VALUES (?, 'in', ?, 'Purchase order received', ?, ?, 'warehouse', ?)`,
            p.id,
            qty,
            `PO-${po.lastId}`,
            p.cost_price,
            iso(created.getTime() + 6 * 86400000),
          );
        }
      }
    }

    /* ---------- warehouses ---------- */
    const warehouses = [
      { name: 'Main Store', code: 'WH01', address: '12, Commercial Road', city: 'Bengaluru', state: 'Karnataka', pincode: '560001', gstin: '29AAAAA0000A1Z5', contact_name: 'Admin Desk', phone: '+91 80 4567 8901', email: 'warehouse@fabricbazaar.in' },
      { name: 'North Warehouse', code: 'WH02', address: '45, Industrial Estate', city: 'Delhi', state: 'Delhi', pincode: '110006', gstin: '07AAAAA0000D4Z5', contact_name: 'North Desk', phone: '+91 11 4158 2233', email: 'north@fabricbazaar.in' },
    ];
    for (const w of warehouses) {
      run('INSERT INTO warehouses (name, code, address, city, state, pincode, gstin, contact_name, phone, email) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', w.name, w.code, w.address, w.city, w.state, w.pincode, w.gstin, w.contact_name, w.phone, w.email);
    }
    // distribute initial stock across warehouses
    const whIds = all('SELECT id FROM warehouses ORDER BY id');
    const prodList = all('SELECT id, stock FROM products');
    for (const p of prodList) {
      if (p.stock > 0 && whIds.length > 0) {
        const split = Math.round(p.stock * 0.6); // 60% to main store
        run('INSERT OR IGNORE INTO product_warehouse (product_id, warehouse_id, stock, location_bin, updated_at) VALUES (?, ?, ?, ?, ?)', p.id, whIds[0].id, split, 'A-01', nowSql());
        if (whIds.length > 1) {
          run('INSERT OR IGNORE INTO product_warehouse (product_id, warehouse_id, stock, location_bin, updated_at) VALUES (?, ?, ?, ?, ?)', p.id, whIds[1].id, p.stock - split, 'B-01', nowSql());
        }
      }
    }

    /* ---------- customers ---------- */
    const customers = [
      { name: 'Mahindra Trading Co.', email: 'orders@mahindra.in', phone: '+91 80 4567 1234', gstin: '27AAAAA0000A1Z5', address: '45, MG Road', state: 'Karnataka', city: 'Bengaluru', pincode: '560001', customer_type: 'business', credit_limit: 500000, notes: 'Regular B2B buyer, gold member.' },
      { name: 'Sharma Textiles', email: 'purchase@sharmatex.com', phone: '+91 98765 43210', gstin: '07AAAAA0000E5Z5', address: '22, Sadar Bazaar', state: 'Delhi', city: 'Delhi', pincode: '110006', customer_type: 'business', credit_limit: 200000, notes: 'Textile buyer, pays within 15 days.' },
      { name: 'Arjun Patel', email: 'arjun.patel@gmail.com', phone: '+91 98765 11223', gstin: '', address: '12, Lake View', state: 'Karnataka', city: 'Bengaluru', pincode: '560001', customer_type: 'individual', credit_limit: 0, notes: '' },
      { name: 'Priya Fashion House', email: 'buyer@priyafashion.in', phone: '+91 80 4555 6677', gstin: '29AAAAA0000F6Z5', address: '78, Residency Road', state: 'Karnataka', city: 'Bengaluru', pincode: '560001', customer_type: 'business', credit_limit: 300000, notes: ' boutique chain, monthly orders.' },
    ];
    for (const c of customers) {
      run('INSERT INTO customers (name, email, phone, gstin, address, state, city, pincode, customer_type, credit_limit, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', c.name, c.email, c.phone, c.gstin, c.address, c.state, c.city, c.pincode, c.customer_type, c.credit_limit, c.notes);
    }

    /* ---------- activity feed ---------- */
    const events = [
      ['restocked', 'product', 'Received 40 pieces of Cotton Stole, Block Print', 'emerald', 2],
      ['created', 'purchase', 'Purchase order PO-2103 drafted for Vastra Heritage Exports', 'violet', 6],
      ['flagged', 'product', 'Women\'s Wedge Heels dropped below reorder point', 'amber', 9],
      ['sold', 'sale', 'Order ORD-1247 closed at ₹18,642.00', 'cyan', 11],
      ['updated', 'product', 'Men\'s Casual Sneakers pricing synced to supplier feed', 'blue', 18],
      ['received', 'purchase', 'PO-2101 received — 24 pieces across 3 SKUs', 'emerald', 27],
      ['adjusted', 'stock', 'Cycle count corrected 9 SKU quantities', 'rose', 33],
      ['created', 'supplier', 'Chunni & More Traders added to supplier network', 'magenta', 41],
      ['flagged', 'product', 'Unisex Flip-Flops is out of stock', 'rose', 48],
      ['sold', 'sale', 'Order ORD-1188 closed at ₹34,200.00', 'cyan', 55],
    ];
    for (const [action, entity, details, tone, days] of events) {
      run(
        'INSERT INTO activity (action, entity, entity_id, details, tone, created_at) VALUES (?, ?, NULL, ?, ?, ?)',
        action,
        entity,
        details,
        tone,
        iso(now - days * 86400000 - int(0, 20) * 3600000),
      );
    }
  });

  return true;
}

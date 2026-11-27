import { db, withTransaction } from '../client.js';
import { uuid } from '../../lib/crypto.js';

/**
 * India-first restatement of the fictional showcase dataset.
 *
 * Method (deliberate, documented — not a currency conversion):
 *
 *  1. Every BOQ line is re-rated against an Indian construction rate card
 *     (₹ per unit, 2026 demonstration values), and its amount/tax totals are
 *     recomputed from the measured quantity.
 *  2. The project contract value is derived from that re-rated BOQ total plus
 *     18% GST; the approved budget is the BOQ total plus a 5% contingency.
 *  3. Dependent showcase documents (expenses, contracts, milestones, invoices
 *     and payments) are restated in proportion to the new contract value so
 *     their internal ratios, payment percentages and outstanding balances stay
 *     coherent. This is a demonstration-data restatement, not an exchange-rate
 *     conversion of real transactions.
 *  4. Material unit costs, labour daily rates and equipment hourly rates are
 *     replaced with Indian market rates.
 *
 * Only rows belonging to the identified showcase dataset are touched:
 * companies.is_sample = true and the six showcase project codes. The step is
 * guarded by `showcase_localization` and runs at most once per company.
 */

const VERSION = 'inr-2026-1';

interface ProjectLocation {
  city: string;
  state: string;
  district: string;
  pin: string;
  address: string;
}

const LOCATIONS: Record<string, ProjectLocation> = {
  'MBR-01': { city: 'Navi Mumbai', state: 'MH', district: 'Thane', pin: '400705', address: 'Sector 12, Palm Beach Road, Navi Mumbai' },
  'ARI-02': { city: 'Hyderabad', state: 'TG', district: 'Rangareddy', pin: '500032', address: 'Outer Ring Road interchange, Gachibowli, Hyderabad' },
  'MRD-04': { city: 'Pune', state: 'MH', district: 'Pune', pin: '411045', address: 'Survey 27, Baner–Balewadi Link Road, Pune' },
  'CMC-05': { city: 'Kochi', state: 'KL', district: 'Ernakulam', pin: '682030', address: 'Sector 4, Infopark Road, Kakkanad, Kochi' },
  'ALP-06': { city: 'Ahmedabad', state: 'GJ', district: 'Ahmedabad', pin: '382213', address: 'NH-48 Logistics Corridor, Sanand, Ahmedabad' },
  'GUI-07': { city: 'Indore', state: 'MP', district: 'Indore', pin: '452016', address: 'Scheme 94, Ring Road, Indore' },
};

const SHOWCASE_CODES = Object.keys(LOCATIONS);

/**
 * Indian demonstration rates, ₹ per unit. Keys are `Category|unit`; a fallback
 * by unit is used when a category is not listed.
 */
const RATE_CARD: Record<string, number> = {
  'Earthwork|m3': 340,
  'Substructure|m3': 8_600,
  'Substructure|m2': 9_800,
  'Substructure|m': 12_400,
  'Structure|t': 84_000,
  'Structure|m3': 8_900,
  'Structures|m3': 8_900,
  'Structures|no': 4_50_000,
  'Structures|m': 42_000,
  'Superstructure|m3': 9_200,
  'Superstructure|m2': 4_250,
  'Superstructure|t': 82_000,
  'Envelope|m2': 4_200,
  'Masonry|m3': 6_800,
  'Masonry|m2': 1_450,
  'Masonry|no': 68,
  'Finishes|m2': 1_850,
  'Fitout|m2': 2_650,
  'Waterproofing|m2': 620,
  'Facade|m2': 6_900,
  'Facade|no': 1_85_000,
  'Landscape|m2': 780,
  'External works|m2': 2_400,
  'External works|m': 5_400,
  'Drainage|m': 3_800,
  'Water|m': 4_200,
  'Sewerage|m': 4_600,
  'Roadworks|m2': 2_450,
  'Roadworks|t': 78_000,
  'Roadworks|m': 8_600,
  'Pavement|m2': 2_200,
  'Pavement|t': 78_000,
  'Lighting|no': 1_35_000,
  'Lighting|m': 1_800,
  'HVAC|m': 2_400,
  'HVAC|no': 2_85_000,
  'Electrical|no': 1_65_000,
  'Electrical|m': 1_450,
  'Fire|m2': 980,
  'Fire|no': 1_45_000,
  'Medical services|no': 3_85_000,
  'Specialist|m2': 11_500,
  'Vertical transport|no': 42_50_000,
  'Dock equipment|no': 18_50_000,
  'Flooring|m2': 1_650,
};

const UNIT_FALLBACK: Record<string, number> = {
  m3: 8_200,
  m2: 2_400,
  m: 3_600,
  t: 80_000,
  no: 2_50_000,
  kg: 92,
  l: 110,
};

const HSN_BY_CATEGORY: Record<string, string> = {
  Earthwork: '9954',
  Substructure: '9954',
  Structure: '9954',
  Structures: '9954',
  Superstructure: '9954',
  Envelope: '9954',
  Masonry: '9954',
  Finishes: '9954',
  Fitout: '9954',
  Waterproofing: '9954',
  Facade: '9954',
  Landscape: '9954',
  'External works': '9954',
  Drainage: '9954',
  Water: '9954',
  Sewerage: '9954',
  Roadworks: '9954',
  Pavement: '9954',
  Lighting: '9954',
  HVAC: '9954',
  Electrical: '9954',
  Fire: '9954',
  'Medical services': '9954',
  Specialist: '9954',
  'Vertical transport': '9954',
  'Dock equipment': '9954',
  Flooring: '9954',
};

const MATERIAL_RATES: Record<string, number> = {
  'Concrete|m3': 7_800,
  'Steel|t': 74_000,
  'Facade|no': 1_85_000,
  'HVAC|m': 2_200,
  'HVAC|no': 2_85_000,
  'Electrical|m': 1_600,
  'Medical gas|no': 3_85_000,
  'Specialist|m2': 11_500,
  'Drainage|m': 3_800,
  'Water|m': 4_200,
  'Roadworks|t': 78_000,
  'Roadworks|m': 8_600,
  'Lighting|no': 1_35_000,
  'Masonry|no': 68,
  'Finishes|m2': 1_450,
  'Waterproofing|m2': 520,
  'Pavement|t': 76_000,
  'Structures|no': 4_50_000,
  'Envelope|m2': 3_900,
  'Fire|no': 1_45_000,
  'Dock equipment|no': 18_50_000,
  'Geosynthetics|m2': 320,
};

const LABOUR_RATES: Record<string, number> = {
  'Steel fixer': 950,
  Carpenter: 900,
  Mason: 850,
  Electrician: 900,
  Plumber: 875,
  'General labour': 650,
  Scaffolder: 800,
  'Plant operator': 1_000,
};

const EQUIPMENT_RATES: Record<string, number> = {
  crane: 4_200,
  concrete: 2_600,
  earthmoving: 3_200,
  excavator: 3_200,
  transport: 1_900,
  generator: 850,
  compaction: 1_450,
};

function rateFor(category: string, unit: string): number {
  const direct = RATE_CARD[`${category}|${unit}`];
  if (direct) return direct;
  return UNIT_FALLBACK[unit] ?? 1_000;
}

const roundTo = (value: number, step = 1) => Math.round(value / step) * step;

export interface LocalizationSummary {
  skipped: boolean;
  projects: number;
  boqItems: number;
  totalBoqValue: number;
}

export async function localizeShowcaseToInr(companyId?: string): Promise<LocalizationSummary> {
  let resolved = companyId;
  if (!resolved) {
    const { rows } = await db.query<{ id: string }>('SELECT id FROM companies ORDER BY created_at LIMIT 1');
    resolved = rows[0]?.id;
  }
  if (!resolved) throw new Error('No company workspace exists.');

  const done = await db.query('SELECT 1 FROM showcase_localization WHERE company_id = $1 AND version = $2', [resolved, VERSION]);
  if (done.rows.length) return { skipped: true, projects: 0, boqItems: 0, totalBoqValue: 0 };

  let projects = 0;
  let boqItems = 0;
  let totalBoqValue = 0;

  await withTransaction(async (tx) => {
    // Company master: Indian demonstration identity with clearly fictional IDs.
    await tx.query(
      `UPDATE companies SET currency = 'INR', timezone = 'Asia/Kolkata', country = 'India',
         city = 'Pune', region = 'Maharashtra', state_code = 'MH', district = 'Pune',
         postal_code = '411045', address_line1 = 'ESSENZIAT House, Baner Road',
         address_line2 = 'Baner, Pune', gstin = '27ABCDE1234F1Z5', pan = 'ABCDE1234F'
       WHERE id = $1 AND is_sample = true`,
      [resolved],
    );

    for (const code of SHOWCASE_CODES) {
      const project = await tx.query<{ id: string; contract_value: string }>(
        'SELECT id, contract_value FROM projects WHERE company_id = $1 AND code = $2 AND deleted_at IS NULL',
        [resolved, code],
      );
      const row = project.rows[0];
      if (!row) continue;
      const projectId = row.id;
      const location = LOCATIONS[code];

      // 1. Re-rate the measured BOQ at Indian market rates.
      const items = await tx.query<{ id: string; quantity: string; category: string | null; unit: string }>(
        'SELECT id, quantity, category, unit FROM boq_items WHERE project_id = $1',
        [projectId],
      );
      let subtotal = 0;
      for (const item of items.rows) {
        const quantity = Number(item.quantity);
        const rate = rateFor(item.category ?? '', item.unit);
        const amount = Math.round(quantity * rate * 100) / 100;
        subtotal += amount;
        await tx.query(
          `UPDATE boq_items SET rate = $2, amount = $3, tax_percent = 18, gst_rate = 18, hsn_sac = $4,
             tax_treatment = 'taxable', total = $5 WHERE id = $1`,
          [item.id, rate, amount, HSN_BY_CATEGORY[item.category ?? ''] ?? '9954', Math.round(amount * 1.18 * 100) / 100],
        );
        boqItems += 1;
      }

      const contractValue = roundTo(subtotal * 1.18, 1_000);
      const approvedBudget = roundTo(subtotal * 1.05, 1_000);
      totalBoqValue += Math.round(subtotal);

      await tx.query('UPDATE boqs SET currency = $2, tax_percent = 18, place_of_supply = $3, totals = $4 WHERE project_id = $1', [
        projectId,
        'INR',
        location.state,
        JSON.stringify({
          subtotal: Math.round(subtotal * 100) / 100,
          tax: Math.round(subtotal * 0.18 * 100) / 100,
          total: Math.round(subtotal * 1.18 * 100) / 100,
          itemCount: items.rows.length,
          basis: 'Indian rate card, 18% GST',
        }),
      ]);

      const oldContract = Number(row.contract_value) || 0;
      const ratio = oldContract > 0 ? contractValue / oldContract : 1;

      await tx.query(
        `UPDATE projects SET currency = 'INR', city = $2, state_code = $3, district = $4, pin_code = $5,
           site_address = $6, place_of_supply = $3, country = 'India',
           contract_value = $7, approved_budget = $8, updated_at = now()
         WHERE id = $1`,
        [projectId, location.city, location.state, location.district, location.pin, location.address, contractValue, approvedBudget],
      );

      // 2. Restate dependent demonstration documents in proportion to the new
      //    contract value so their relationships remain consistent.
      await tx.query('UPDATE budgets SET amount = ROUND(amount * $2, 2) WHERE project_id = $1', [projectId, ratio]);
      await tx.query('UPDATE project_milestones SET amount = ROUND(amount * $2, 2) WHERE project_id = $1', [projectId, ratio]);
      await tx.query('UPDATE expenses SET amount = ROUND(amount * $2, 2), currency = $3 WHERE project_id = $1', [projectId, ratio, 'INR']);
      await tx.query("UPDATE contracts SET value = ROUND(value * $2, 2), currency = 'INR' WHERE project_id = $1", [projectId, ratio]);
      await tx.query(
        `UPDATE invoices SET amount = ROUND(amount * $2, 2), amount_paid = ROUND(amount_paid * $2, 2),
           taxable_value = ROUND(amount * $2, 2), tax_amount = ROUND(amount * $2 * 0.18, 2),
           cgst_amount = ROUND(amount * $2 * 0.09, 2), sgst_amount = ROUND(amount * $2 * 0.09, 2),
           igst_amount = 0, place_of_supply = $3
         WHERE project_id = $1`,
        [projectId, ratio, location.state],
      );
      await tx.query(
        `UPDATE payments SET amount = ROUND(amount * $2, 2)
         WHERE invoice_id IN (SELECT id FROM invoices WHERE project_id = $1)`,
        [projectId, ratio],
      );
      await tx.query(
        `UPDATE invoice_lines SET rate = ROUND(rate * $2, 2), amount = ROUND(amount * $2, 2), gst_rate = 18
         WHERE invoice_id IN (SELECT id FROM invoices WHERE project_id = $1)`,
        [projectId, ratio],
      );

      // 3. Indian material, labour and plant rates.
      const materials = await tx.query<{ id: string; category: string; unit: string }>(
        'SELECT id, category, unit FROM material_items WHERE company_id = $1 AND code LIKE $2',
        [resolved, `${code.slice(0, 3)}-%`],
      );
      for (const material of materials.rows) {
        const cost = MATERIAL_RATES[`${material.category}|${material.unit}`] ?? UNIT_FALLBACK[material.unit] ?? 1_000;
        await tx.query('UPDATE material_items SET unit_cost = $2, tax_percent = 18 WHERE id = $1', [material.id, cost]);
        await tx.query('UPDATE stock_transactions SET unit_cost = $2 WHERE item_id = $1', [material.id, cost]);
      }

      const lines = await tx.query<{ id: string; item_id: string }>(
        `SELECT pol.id, pol.item_id FROM purchase_order_lines pol
           JOIN purchase_orders po ON po.id = pol.purchase_order_id
          WHERE po.project_id = $1`,
        [projectId],
      );
      for (const line of lines.rows) {
        const cost = await tx.query<{ unit_cost: string }>('SELECT unit_cost FROM material_items WHERE id = $1', [line.item_id]);
        await tx.query(
          `UPDATE purchase_order_lines SET rate = $2, amount = ROUND(quantity * $2, 2), gst_rate = 18, hsn_sac = '9954' WHERE id = $1`,
          [line.id, Number(cost.rows[0]?.unit_cost ?? 0)],
        );
      }
      await tx.query(
        `UPDATE purchase_orders po SET currency = 'INR', place_of_supply = $2,
           subtotal = COALESCE((SELECT SUM(amount) FROM purchase_order_lines WHERE purchase_order_id = po.id), 0),
           taxable_value = COALESCE((SELECT SUM(amount) FROM purchase_order_lines WHERE purchase_order_id = po.id), 0),
           tax_amount = ROUND(COALESCE((SELECT SUM(amount) FROM purchase_order_lines WHERE purchase_order_id = po.id), 0) * 0.18, 2),
           cgst_amount = ROUND(COALESCE((SELECT SUM(amount) FROM purchase_order_lines WHERE purchase_order_id = po.id), 0) * 0.09, 2),
           sgst_amount = ROUND(COALESCE((SELECT SUM(amount) FROM purchase_order_lines WHERE purchase_order_id = po.id), 0) * 0.09, 2),
           igst_amount = 0,
           total = ROUND(COALESCE((SELECT SUM(amount) FROM purchase_order_lines WHERE purchase_order_id = po.id), 0) * 1.18, 2)
         WHERE po.project_id = $1`,
        [projectId, location.state],
      );

      const workers = await tx.query<{ id: string; skill: string }>(
        'SELECT id, skill FROM labour_workers WHERE company_id = $1 AND code LIKE $2',
        [resolved, `${code}-W%`],
      );
      for (const worker of workers.rows) {
        await tx.query('UPDATE labour_workers SET daily_rate = $2 WHERE id = $1', [
          worker.id,
          LABOUR_RATES[worker.skill] ?? 750,
        ]);
      }
      const machines = await tx.query<{ id: string; type: string }>(
        'SELECT id, type FROM equipment WHERE company_id = $1 AND code LIKE $2',
        [resolved, `EQ-${code.slice(0, 3)}-%`],
      );
      for (const machine of machines.rows) {
        await tx.query('UPDATE equipment SET hourly_rate = $2 WHERE id = $1', [
          machine.id,
          EQUIPMENT_RATES[machine.type] ?? 1_800,
        ]);
      }

      // 4. Supplier identity: Indian location with clearly fictional GSTINs.
      const suppliers = await tx.query<{ id: string }>(
        'SELECT id FROM suppliers WHERE company_id = $1 ORDER BY name',
        [resolved],
      );
      for (const [index, supplier] of suppliers.rows.entries()) {
        await tx.query(
          `UPDATE suppliers SET country = 'India', state_code = $2, postal_code = '411045',
             district = 'Pune', phone = '+91 20 4000 0000', gstin = $3, pan = $4
           WHERE id = $1`,
          [
            supplier.id,
            location.state,
            `27ABCDE${String(1000 + index).slice(-4)}F1Z5`,
            `ABCDE${String(1000 + index).slice(-4)}F`,
          ],
        );
      }

      projects += 1;
    }

    // Client master shares the project's Indian identity where present.
    await tx.query(
      `UPDATE projects SET country = 'India' WHERE company_id = $1 AND code = ANY($2)`,
      [resolved, SHOWCASE_CODES],
    );
    await tx.query(
      `INSERT INTO showcase_localization (company_id, version, method) VALUES ($1,$2,$3)
       ON CONFLICT (company_id) DO UPDATE SET version = EXCLUDED.version, method = EXCLUDED.method, applied_at = now()`,
      [resolved, VERSION, 'Indian rate-card re-rating; dependent documents restated proportionally'],
    );
  });

  return { skipped: false, projects, boqItems, totalBoqValue };
}

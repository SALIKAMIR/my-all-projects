import { migrate, all, run } from './db.js';

async function seedEnterprise() {
  migrate();
  console.log('Database migrated with Enterprise Ecosystem tables.');

  const chCount = all('SELECT COUNT(*) AS c FROM workspace_channels')[0]?.c ?? 0;
  if (chCount === 0) {
    run(
      'INSERT INTO workspace_channels (name, department, description, is_pinned) VALUES (?, ?, ?, ?)',
      'announcements', 'Corporate', 'Official executive announcements and policy updates', 1
    );
    run(
      'INSERT INTO workspace_channels (name, department, description, is_pinned) VALUES (?, ?, ?, ?)',
      'supply-chain', 'Operations', 'Daily replenishment, cross-docking and logistics sync', 1
    );
    run(
      'INSERT INTO workspace_channels (name, department, description, is_pinned) VALUES (?, ?, ?, ?)',
      'product-lab', 'R&D', 'New SKU innovations and sampling discussions', 0
    );

    run(
      'INSERT INTO workspace_messages (channel_id, author, content, is_announcement, is_pinned) VALUES (?, ?, ?, ?, ?)',
      1, 'Managing Director', 'Q3 Enterprise Inventory Audit scheduled for next Tuesday across North Regional Warehouse.', 1, 1
    );
    run(
      'INSERT INTO workspace_messages (channel_id, author, content) VALUES (?, ?, ?)',
      2, 'Procurement Lead', 'Raw material batch RM-COT-09 received with 100% QA clearance.'
    );

    run(
      'INSERT INTO workspace_tasks (title, description, status, priority, assignee, due_date) VALUES (?, ?, ?, ?, ?, ?)',
      'Conduct Cycle Count for Central Hub', 'Physical count of premium silk fabric bundles against system balance', 'in_progress', 'high', 'Warehouse Supervisor', '2026-11-25'
    );
    run(
      'INSERT INTO workspace_tasks (title, description, status, priority, assignee, due_date) VALUES (?, ?, ?, ?, ?, ?)',
      'Review Q4 Vendor SLA Compliance', 'Analyze on-time delivery rates for key yarn suppliers', 'todo', 'medium', 'Operations Manager', '2026-11-30'
    );

    run(
      'INSERT INTO enterprise_projects (code, title, description, owner, status, health, progress_pct, budget, start_date, target_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      'PRJ-AUTO-01', 'Automated Warehouse Bin Tracking', 'Barcoding and RFID bin location rollout across Central Distribution Center', 'Head of Logistics', 'active', 'healthy', 65, 450000, '2026-09-01', '2026-12-15'
    );
    run(
      'INSERT INTO project_milestones (project_id, title, due_date, status, deliverables) VALUES (?, ?, ?, ?, ?)',
      1, 'Racking and Bin QR Labeling', '2026-10-15', 'achieved', '1,200 bin QR markers affixed'
    );
    run(
      'INSERT INTO project_milestones (project_id, title, due_date, status, deliverables) VALUES (?, ?, ?, ?, ?)',
      1, 'Handheld Scanner Integration Test', '2026-11-20', 'in_progress', 'Direct API handshake with Nexus engine'
    );

    run(
      'INSERT INTO knowledge_articles (title, category, department, content, author, tags, version) VALUES (?, ?, ?, ?, ?, ?, ?)',
      'Standard Operating Procedure: Finished Goods Inwarding', 'SOP', 'Warehousing', 'All incoming deliveries must be matched against Purchase Order specifications. Inspect for tamper-evident seals before offloading.', 'QA Lead', 'sop,inwarding,procurement', '2.1'
    );
    run(
      'INSERT INTO knowledge_articles (title, category, department, content, author, tags, version) VALUES (?, ?, ?, ?, ?, ?, ?)',
      'Discrepancy Resolution & Quarantine Protocols', 'Policy', 'Quality Assurance', 'When quantity variance exceeds 2%, place SKU in quarantine bin Q-01 and notify the Supplier Manager within 4 hours.', 'Operations Lead', 'policy,discrepancy,quarantine', '1.4'
    );

    run(
      'INSERT INTO service_tickets (ticket_number, title, category, priority, status, requester, assignee, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      'SR-10021', 'Handheld Barcode Scanner Terminal Sync Delay', 'IT', 'high', 'in_progress', 'Floor Lead', 'Systems Support', 'Scanner unit #4 fails to synchronize batch numbers on Dock 2.'
    );
    run(
      'INSERT INTO service_tickets (ticket_number, title, category, priority, status, requester, assignee, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      'SR-10022', 'Damaged Packaging on Supplier Dispatch PO-8821', 'Logistics', 'normal', 'open', 'Receiving Clerk', 'Supplier Relations', 'Three outer cartons arrived punctured. Awaiting supplier inspection authorization.'
    );

    run(
      'INSERT INTO innovation_ideas (title, submitter, stage, target_timeline, impact_score, feasibility_score, description, business_case) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      'Dynamic Multi-Warehouse Stock Balancing', 'Inventory Planning', 'prototyping', 'Q4', 9, 8, 'Rule-based algorithmic transfers between regional depots to eliminate stockouts during seasonal peaks.', 'Reduces inter-branch stock imbalances by 34% and slashes emergency courier surcharges.'
    );
    run(
      'INSERT INTO innovation_ideas (title, submitter, stage, target_timeline, impact_score, feasibility_score, description, business_case) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      'Automated Supplier Performance Scorecarding', 'Procurement', 'evaluation', 'Q1 2027', 8, 9, 'Auto-generate monthly vendor report cards factoring lead times, QC rejection rates, and invoicing accuracy.', 'Strengthens contract negotiation leverage and optimizes supplier reliability.'
    );

    run(
      'INSERT INTO enterprise_contracts (contract_number, title, counterparty, category, value, start_date, end_date, renewal_terms, status, obligations) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      'CNT-LOG-2026', 'National Freight & Express Logistics Master Agreement', 'TransGlobal Freightways Ltd', 'Logistics', 1200000, '2026-01-01', '2026-12-31', 'Auto-renews for 12 months with 60-day notice', 'active', 'Guaranteed 48hr delivery SLA for interstate shipments'
    );
    run(
      'INSERT INTO enterprise_contracts (contract_number, title, counterparty, category, value, start_date, end_date, renewal_terms, status, obligations) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      'CNT-SUP-4019', 'Premium Yarn Bulk Procurement Contract', 'Apex Textile Mills', 'Vendor', 3500000, '2026-03-01', '2027-02-28', 'Quarterly price review based on cotton futures', 'active', 'Bi-weekly delivery schedule with 99.5% quality compliance'
    );

    run(
      'INSERT INTO business_events (title, category, start_date, end_date, is_recurring, location, description) VALUES (?, ?, ?, ?, ?, ?, ?)',
      'Quarterly Inventory Valuation & Reconciliation', 'audit', '2026-11-28', '2026-11-29', 0, 'Central Warehouse', 'Mandatory statutory stock verification and variance adjustment'
    );
    run(
      'INSERT INTO business_events (title, category, start_date, end_date, is_recurring, location, description) VALUES (?, ?, ?, ?, ?, ?, ?)',
      'Vendor Freight Master Contract Renewal Review', 'contract_renewal', '2026-12-01', '2026-12-01', 0, 'Executive Boardroom', 'Evaluate TransGlobal Freightways KPIs prior to contract renewal deadline'
    );

    run(
      'INSERT INTO market_competitors (name, market_position, product_overlap, pricing_tier, strengths, weaknesses, notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
      'OmniFabrics Corp', 'Market Leader', 'Cotton, Rayon, Linen Master Rolls', 'premium', 'Extensive pan-India dealer network, brand recall', 'Higher lead times (14+ days), rigid credit terms', 'Monitored monthly for price benchmark movements'
    );
    run(
      'INSERT INTO market_observations (competitor_id, title, category, observation_date, impact_assessment, details) VALUES (?, ?, ?, ?, ?, ?)',
      1, 'OmniFabrics announced 6% price hike on carded yarns', 'pricing', '2026-11-10', 'high', 'Provides immediate margin competitive advantage for our retail fabric lineup.'
    );

    run(
      'INSERT INTO business_scenarios (name, scenario_type, demand_shift_pct, cost_inflation_pct, price_adjustment_pct, supplier_delay_days, simulation_results, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      'Festive Demand Surge (30% increase)', 'demand_surge', 30, 5, 8, 4, '{"baseline_stock_units":4800,"simulated_stock_units":3360,"baseline_inventory_val":2400000,"simulated_inventory_val":1764000,"margin_impact_pct":3.0,"service_risk_level":"Low","projected_turnover_days":35}', 'Simulates seasonal demand uplift coupled with modest 5% procurement cost inflation.'
    );

    run(
      'INSERT INTO integration_connectors (name, service_type, direction, status, endpoint_url, sync_interval_min) VALUES (?, ?, ?, ?, ?, ?)',
      'Tally Prime Accounting Bridge', 'tally_prime', 'outbound', 'pending_config', 'http://127.0.0.1:9000/xml-sync', 30
    );
    run(
      'INSERT INTO integration_connectors (name, service_type, direction, status, endpoint_url, sync_interval_min) VALUES (?, ?, ?, ?, ?, ?)',
      'Central Logistics Webhook Dispatcher', 'logistics_tracking', 'bi-directional', 'connected', 'https://api.transglobal.example.com/v1/webhooks', 15
    );

    console.log('Seeded realistic enterprise module records successfully!');
  } else {
    console.log('Enterprise module tables already have data.');
  }
}

seedEnterprise().catch(console.error);

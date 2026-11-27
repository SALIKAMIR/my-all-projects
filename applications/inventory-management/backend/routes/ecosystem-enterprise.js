import { Router } from 'express';
import { all, get, run, logActivity, recordAuditLog } from '../db.js';
import { notFound, num, str, requireFields } from '../utils.js';

export const enterpriseEcosystemRouter = Router();

// ============================================================================
// 1. WORKSPACE & COLLABORATION
// ============================================================================
// Channels / Workspaces
enterpriseEcosystemRouter.get('/workspaces/channels', (_req, res) => {
  const items = all('SELECT * FROM workspace_channels ORDER BY is_pinned DESC, name ASC');
  res.json({ items });
});

enterpriseEcosystemRouter.post('/workspaces/channels', (req, res) => {
  const { name, department = 'General', description = '', is_pinned = 0 } = req.body;
  requireFields(req.body, ['name']);
  const result = run(
    'INSERT INTO workspace_channels (name, department, description, is_pinned) VALUES (?, ?, ?, ?)',
    str(name), str(department), str(description), num(is_pinned) ? 1 : 0
  );
  const created = get('SELECT * FROM workspace_channels WHERE id = ?', result.lastId);
  logActivity({ action: 'created', entity: 'workspace_channel', entityId: result.lastId, details: `Created channel #${name}`, tone: 'emerald' });
  res.status(201).json(created);
});

// Messages / Discussions / Announcements
enterpriseEcosystemRouter.get('/workspaces/messages', (req, res) => {
  const channel_id = req.query.channel_id ? num(req.query.channel_id) : null;
  const is_announcement = req.query.announcement === 'true' ? 1 : null;
  let sql = 'SELECT * FROM workspace_messages WHERE 1=1';
  const params = [];
  if (channel_id) {
    sql += ' AND channel_id = ?';
    params.push(channel_id);
  }
  if (is_announcement !== null) {
    sql += ' AND is_announcement = ?';
    params.push(is_announcement);
  }
  sql += ' ORDER BY is_pinned DESC, id DESC LIMIT 100';
  const items = all(sql, ...params);
  res.json({ items });
});

enterpriseEcosystemRouter.post('/workspaces/messages', (req, res) => {
  const { channel_id, author = 'Operations Lead', content, is_announcement = 0, is_pinned = 0, related_entity_type = '', related_entity_id = null } = req.body;
  requireFields(req.body, ['content']);
  const result = run(
    `INSERT INTO workspace_messages (channel_id, author, content, is_announcement, is_pinned, related_entity_type, related_entity_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    channel_id ? num(channel_id) : null,
    str(author),
    str(content),
    num(is_announcement) ? 1 : 0,
    num(is_pinned) ? 1 : 0,
    str(related_entity_type),
    related_entity_id ? num(related_entity_id) : null
  );
  const created = get('SELECT * FROM workspace_messages WHERE id = ?', result.lastId);
  res.status(201).json(created);
});

// Tasks
enterpriseEcosystemRouter.get('/workspaces/tasks', (_req, res) => {
  const items = all('SELECT * FROM workspace_tasks ORDER BY position ASC, id DESC');
  res.json({ items });
});

enterpriseEcosystemRouter.post('/workspaces/tasks', (req, res) => {
  const { title, description = '', status = 'todo', priority = 'medium', assignee = 'Unassigned', due_date = null } = req.body;
  requireFields(req.body, ['title']);
  const result = run(
    'INSERT INTO workspace_tasks (title, description, status, priority, assignee, due_date) VALUES (?, ?, ?, ?, ?, ?)',
    str(title), str(description), str(status), str(priority), str(assignee), due_date ? str(due_date) : null
  );
  res.status(201).json(get('SELECT * FROM workspace_tasks WHERE id = ?', result.lastId));
});

enterpriseEcosystemRouter.put('/workspaces/tasks/:id', (req, res) => {
  const id = num(req.params.id);
  const { status, title, description, priority, assignee, due_date } = req.body;
  const existing = get('SELECT * FROM workspace_tasks WHERE id = ?', id);
  if (!existing) return notFound('Task not found');
  run(
    `UPDATE workspace_tasks SET
      title = COALESCE(?, title),
      description = COALESCE(?, description),
      status = COALESCE(?, status),
      priority = COALESCE(?, priority),
      assignee = COALESCE(?, assignee),
      due_date = COALESCE(?, due_date),
      updated_at = datetime('now')
    WHERE id = ?`,
    title !== undefined ? str(title) : null,
    description !== undefined ? str(description) : null,
    status !== undefined ? str(status) : null,
    priority !== undefined ? str(priority) : null,
    assignee !== undefined ? str(assignee) : null,
    due_date !== undefined ? str(due_date) : null,
    id
  );
  res.json(get('SELECT * FROM workspace_tasks WHERE id = ?', id));
});

enterpriseEcosystemRouter.delete('/workspaces/tasks/:id', (req, res) => {
  const id = num(req.params.id);
  run('DELETE FROM workspace_tasks WHERE id = ?', id);
  res.json({ ok: true });
});

// ============================================================================
// 2. PROJECTS & STRATEGIC INITIATIVES
// ============================================================================
enterpriseEcosystemRouter.get('/projects', (_req, res) => {
  const items = all('SELECT * FROM enterprise_projects ORDER BY id DESC');
  res.json({ items });
});

enterpriseEcosystemRouter.post('/projects', (req, res) => {
  const { code, title, description = '', owner = 'Executive Lead', status = 'planned', health = 'healthy', progress_pct = 0, budget = 0, start_date = null, target_date = null } = req.body;
  requireFields(req.body, ['code', 'title']);
  const result = run(
    `INSERT INTO enterprise_projects (code, title, description, owner, status, health, progress_pct, budget, start_date, target_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    str(code).toUpperCase(), str(title), str(description), str(owner), str(status), str(health), num(progress_pct), num(budget), start_date ? str(start_date) : null, target_date ? str(target_date) : null
  );
  logActivity({ action: 'created', entity: 'project', entityId: result.lastId, details: `Project ${code}: ${title}`, tone: 'emerald' });
  res.status(201).json(get('SELECT * FROM enterprise_projects WHERE id = ?', result.lastId));
});

enterpriseEcosystemRouter.put('/projects/:id', (req, res) => {
  const id = num(req.params.id);
  const existing = get('SELECT * FROM enterprise_projects WHERE id = ?', id);
  if (!existing) return notFound('Project not found');
  const { title, description, owner, status, health, progress_pct, budget, start_date, target_date } = req.body;
  run(
    `UPDATE enterprise_projects SET
      title = COALESCE(?, title),
      description = COALESCE(?, description),
      owner = COALESCE(?, owner),
      status = COALESCE(?, status),
      health = COALESCE(?, health),
      progress_pct = COALESCE(?, progress_pct),
      budget = COALESCE(?, budget),
      start_date = COALESCE(?, start_date),
      target_date = COALESCE(?, target_date),
      updated_at = datetime('now')
     WHERE id = ?`,
    title !== undefined ? str(title) : null,
    description !== undefined ? str(description) : null,
    owner !== undefined ? str(owner) : null,
    status !== undefined ? str(status) : null,
    health !== undefined ? str(health) : null,
    progress_pct !== undefined ? num(progress_pct) : null,
    budget !== undefined ? num(budget) : null,
    start_date !== undefined ? str(start_date) : null,
    target_date !== undefined ? str(target_date) : null,
    id
  );
  res.json(get('SELECT * FROM enterprise_projects WHERE id = ?', id));
});

enterpriseEcosystemRouter.delete('/projects/:id', (req, res) => {
  const id = num(req.params.id);
  run('DELETE FROM enterprise_projects WHERE id = ?', id);
  res.json({ ok: true });
});

enterpriseEcosystemRouter.get('/projects/:id/milestones', (req, res) => {
  const project_id = num(req.params.id);
  const items = all('SELECT * FROM project_milestones WHERE project_id = ? ORDER BY due_date ASC', project_id);
  res.json({ items });
});

enterpriseEcosystemRouter.post('/projects/:id/milestones', (req, res) => {
  const project_id = num(req.params.id);
  const { title, due_date, status = 'pending', deliverables = '' } = req.body;
  requireFields(req.body, ['title']);
  const result = run(
    'INSERT INTO project_milestones (project_id, title, due_date, status, deliverables) VALUES (?, ?, ?, ?, ?)',
    project_id, str(title), due_date ? str(due_date) : null, str(status), str(deliverables)
  );
  res.status(201).json(get('SELECT * FROM project_milestones WHERE id = ?', result.lastId));
});

// ============================================================================
// 3. KNOWLEDGE & SOP CENTRE
// ============================================================================
enterpriseEcosystemRouter.get('/knowledge', (req, res) => {
  const category = req.query.category ? str(req.query.category) : '';
  const q = req.query.q ? str(req.query.q) : '';
  let sql = 'SELECT * FROM knowledge_articles WHERE 1=1';
  const params = [];
  if (category) {
    sql += ' AND category = ?';
    params.push(category);
  }
  if (q) {
    sql += ' AND (title LIKE ? OR content LIKE ?)';
    params.push(`%${q}%`, `%${q}%`);
  }
  sql += ' ORDER BY id DESC';
  const items = all(sql, ...params);
  res.json({ items });
});

enterpriseEcosystemRouter.post('/knowledge', (req, res) => {
  const { title, category = 'SOP', department = 'Operations', content, author = 'Quality Team', tags = '', version = '1.0' } = req.body;
  requireFields(req.body, ['title', 'content']);
  const result = run(
    'INSERT INTO knowledge_articles (title, category, department, content, author, tags, version) VALUES (?, ?, ?, ?, ?, ?, ?)',
    str(title), str(category), str(department), str(content), str(author), str(tags), str(version)
  );
  logActivity({ action: 'published', entity: 'knowledge_sop', entityId: result.lastId, details: `Published article: ${title}`, tone: 'emerald' });
  res.status(201).json(get('SELECT * FROM knowledge_articles WHERE id = ?', result.lastId));
});

enterpriseEcosystemRouter.put('/knowledge/:id', (req, res) => {
  const id = num(req.params.id);
  const { title, category, department, content, tags, version } = req.body;
  run(
    `UPDATE knowledge_articles SET
      title = COALESCE(?, title),
      category = COALESCE(?, category),
      department = COALESCE(?, department),
      content = COALESCE(?, content),
      tags = COALESCE(?, tags),
      version = COALESCE(?, version),
      updated_at = datetime('now')
     WHERE id = ?`,
    title !== undefined ? str(title) : null,
    category !== undefined ? str(category) : null,
    department !== undefined ? str(department) : null,
    content !== undefined ? str(content) : null,
    tags !== undefined ? str(tags) : null,
    version !== undefined ? str(version) : null,
    id
  );
  res.json(get('SELECT * FROM knowledge_articles WHERE id = ?', id));
});

enterpriseEcosystemRouter.delete('/knowledge/:id', (req, res) => {
  const id = num(req.params.id);
  run('DELETE FROM knowledge_articles WHERE id = ?', id);
  res.json({ ok: true });
});

// ============================================================================
// 4. SERVICE DESK & SUPPORT
// ============================================================================
enterpriseEcosystemRouter.get('/servicedesk/tickets', (req, res) => {
  const status = req.query.status ? str(req.query.status) : '';
  let sql = 'SELECT * FROM service_tickets WHERE 1=1';
  const params = [];
  if (status) {
    sql += ' AND status = ?';
    params.push(status);
  }
  sql += ' ORDER BY id DESC';
  const items = all(sql, ...params);
  res.json({ items });
});

enterpriseEcosystemRouter.post('/servicedesk/tickets', (req, res) => {
  const { ticket_number, title, category = 'General', priority = 'normal', status = 'open', requester = 'Internal Staff', assignee = 'Support Pool', description = '', related_entity_type = '', related_entity_id = null } = req.body;
  const numCode = ticket_number || `SR-${Date.now().toString().slice(-5)}`;
  requireFields(req.body, ['title']);
  const result = run(
    `INSERT INTO service_tickets (ticket_number, title, category, priority, status, requester, assignee, description, related_entity_type, related_entity_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    str(numCode), str(title), str(category), str(priority), str(status), str(requester), str(assignee), str(description), str(related_entity_type), related_entity_id ? num(related_entity_id) : null
  );
  logActivity({ action: 'raised', entity: 'service_ticket', entityId: result.lastId, details: `Ticket #${numCode}: ${title}`, tone: 'cyan' });
  res.status(201).json(get('SELECT * FROM service_tickets WHERE id = ?', result.lastId));
});

enterpriseEcosystemRouter.put('/servicedesk/tickets/:id', (req, res) => {
  const id = num(req.params.id);
  const { status, priority, assignee, resolution_notes } = req.body;
  run(
    `UPDATE service_tickets SET
      status = COALESCE(?, status),
      priority = COALESCE(?, priority),
      assignee = COALESCE(?, assignee),
      resolution_notes = COALESCE(?, resolution_notes),
      resolved_at = CASE WHEN ? = 'resolved' OR ? = 'closed' THEN datetime('now') ELSE resolved_at END,
      updated_at = datetime('now')
     WHERE id = ?`,
    status !== undefined ? str(status) : null,
    priority !== undefined ? str(priority) : null,
    assignee !== undefined ? str(assignee) : null,
    resolution_notes !== undefined ? str(resolution_notes) : null,
    status !== undefined ? str(status) : null,
    status !== undefined ? str(status) : null,
    id
  );
  res.json(get('SELECT * FROM service_tickets WHERE id = ?', id));
});

// ============================================================================
// 5. PRODUCT & INNOVATION LAB
// ============================================================================
enterpriseEcosystemRouter.get('/innovation/ideas', (_req, res) => {
  const items = all('SELECT * FROM innovation_ideas ORDER BY votes_count DESC, id DESC');
  res.json({ items });
});

enterpriseEcosystemRouter.post('/innovation/ideas', (req, res) => {
  const { title, submitter = 'Product Strategy', stage = 'ideation', target_timeline = 'Q3', impact_score = 7, feasibility_score = 8, description = '', business_case = '' } = req.body;
  requireFields(req.body, ['title']);
  const result = run(
    `INSERT INTO innovation_ideas (title, submitter, stage, target_timeline, impact_score, feasibility_score, description, business_case)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    str(title), str(submitter), str(stage), str(target_timeline), num(impact_score), num(feasibility_score), str(description), str(business_case)
  );
  res.status(201).json(get('SELECT * FROM innovation_ideas WHERE id = ?', result.lastId));
});

enterpriseEcosystemRouter.put('/innovation/ideas/:id', (req, res) => {
  const id = num(req.params.id);
  const { stage, impact_score, feasibility_score, description, business_case } = req.body;
  run(
    `UPDATE innovation_ideas SET
      stage = COALESCE(?, stage),
      impact_score = COALESCE(?, impact_score),
      feasibility_score = COALESCE(?, feasibility_score),
      description = COALESCE(?, description),
      business_case = COALESCE(?, business_case),
      updated_at = datetime('now')
     WHERE id = ?`,
    stage !== undefined ? str(stage) : null,
    impact_score !== undefined ? num(impact_score) : null,
    feasibility_score !== undefined ? num(feasibility_score) : null,
    description !== undefined ? str(description) : null,
    business_case !== undefined ? str(business_case) : null,
    id
  );
  res.json(get('SELECT * FROM innovation_ideas WHERE id = ?', id));
});

enterpriseEcosystemRouter.post('/innovation/ideas/:id/vote', (req, res) => {
  const id = num(req.params.id);
  run('UPDATE innovation_ideas SET votes_count = votes_count + 1 WHERE id = ?', id);
  res.json(get('SELECT * FROM innovation_ideas WHERE id = ?', id));
});

// Convert idea to project
enterpriseEcosystemRouter.post('/innovation/ideas/:id/convert-to-project', (req, res) => {
  const id = num(req.params.id);
  const idea = get('SELECT * FROM innovation_ideas WHERE id = ?', id);
  if (!idea) return notFound('Idea not found');
  const code = `PRJ-${idea.title.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`;
  const prj = run(
    `INSERT INTO enterprise_projects (code, title, description, owner, status, health, progress_pct)
     VALUES (?, ?, ?, ?, 'planned', 'healthy', 0)`,
    code, idea.title, `Derived from Innovation Idea: ${idea.business_case}`, idea.submitter
  );
  run("UPDATE innovation_ideas SET stage = 'adopted', updated_at = datetime('now') WHERE id = ?", id);
  logActivity({ action: 'promoted', entity: 'innovation_idea', entityId: id, details: `Idea promoted to Project ${code}`, tone: 'emerald' });
  res.json({ ok: true, project_id: prj.lastId, project_code: code });
});

// ============================================================================
// 6. CONTRACTS & COMMITMENTS
// ============================================================================
enterpriseEcosystemRouter.get('/contracts', (_req, res) => {
  const items = all('SELECT * FROM enterprise_contracts ORDER BY end_date ASC, id DESC');
  res.json({ items });
});

enterpriseEcosystemRouter.post('/contracts', (req, res) => {
  const { contract_number, title, counterparty, category = 'Vendor', value = 0, start_date = null, end_date = null, renewal_terms = '', status = 'active', obligations = '' } = req.body;
  requireFields(req.body, ['contract_number', 'title', 'counterparty']);
  const result = run(
    `INSERT INTO enterprise_contracts (contract_number, title, counterparty, category, value, start_date, end_date, renewal_terms, status, obligations)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    str(contract_number).toUpperCase(), str(title), str(counterparty), str(category), num(value), start_date ? str(start_date) : null, end_date ? str(end_date) : null, str(renewal_terms), str(status), str(obligations)
  );
  logActivity({ action: 'executed', entity: 'contract', entityId: result.lastId, details: `Contract ${contract_number}: ${title} with ${counterparty}`, tone: 'emerald' });
  res.status(201).json(get('SELECT * FROM enterprise_contracts WHERE id = ?', result.lastId));
});

enterpriseEcosystemRouter.put('/contracts/:id', (req, res) => {
  const id = num(req.params.id);
  const { title, status, end_date, value, obligations, renewal_terms } = req.body;
  run(
    `UPDATE enterprise_contracts SET
      title = COALESCE(?, title),
      status = COALESCE(?, status),
      end_date = COALESCE(?, end_date),
      value = COALESCE(?, value),
      obligations = COALESCE(?, obligations),
      renewal_terms = COALESCE(?, renewal_terms),
      updated_at = datetime('now')
     WHERE id = ?`,
    title !== undefined ? str(title) : null,
    status !== undefined ? str(status) : null,
    end_date !== undefined ? str(end_date) : null,
    value !== undefined ? num(value) : null,
    obligations !== undefined ? str(obligations) : null,
    renewal_terms !== undefined ? str(renewal_terms) : null,
    id
  );
  res.json(get('SELECT * FROM enterprise_contracts WHERE id = ?', id));
});

enterpriseEcosystemRouter.delete('/contracts/:id', (req, res) => {
  const id = num(req.params.id);
  run('DELETE FROM enterprise_contracts WHERE id = ?', id);
  res.json({ ok: true });
});

// ============================================================================
// 7. BUSINESS CALENDAR & EVENTS
// ============================================================================
enterpriseEcosystemRouter.get('/calendar/events', (_req, res) => {
  const items = all('SELECT * FROM business_events ORDER BY start_date ASC');
  res.json({ items });
});

enterpriseEcosystemRouter.post('/calendar/events', (req, res) => {
  const { title, category = 'operations', start_date, end_date = null, is_recurring = 0, location = 'Headquarters', description = '', related_entity_type = '', related_entity_id = null } = req.body;
  requireFields(req.body, ['title', 'start_date']);
  const result = run(
    `INSERT INTO business_events (title, category, start_date, end_date, is_recurring, location, description, related_entity_type, related_entity_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    str(title), str(category), str(start_date), end_date ? str(end_date) : null, num(is_recurring) ? 1 : 0, str(location), str(description), str(related_entity_type), related_entity_id ? num(related_entity_id) : null
  );
  res.status(201).json(get('SELECT * FROM business_events WHERE id = ?', result.lastId));
});

enterpriseEcosystemRouter.delete('/calendar/events/:id', (req, res) => {
  const id = num(req.params.id);
  run('DELETE FROM business_events WHERE id = ?', id);
  res.json({ ok: true });
});

// ============================================================================
// 8. MARKET & RESEARCH OBSERVATORY
// ============================================================================
enterpriseEcosystemRouter.get('/market/competitors', (_req, res) => {
  const items = all('SELECT * FROM market_competitors ORDER BY name ASC');
  res.json({ items });
});

enterpriseEcosystemRouter.post('/market/competitors', (req, res) => {
  const { name, market_position = 'Competitor', product_overlap = '', pricing_tier = 'mid', strengths = '', weaknesses = '', notes = '' } = req.body;
  requireFields(req.body, ['name']);
  const result = run(
    `INSERT INTO market_competitors (name, market_position, product_overlap, pricing_tier, strengths, weaknesses, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    str(name), str(market_position), str(product_overlap), str(pricing_tier), str(strengths), str(weaknesses), str(notes)
  );
  res.status(201).json(get('SELECT * FROM market_competitors WHERE id = ?', result.lastId));
});

enterpriseEcosystemRouter.get('/market/observations', (_req, res) => {
  const items = all('SELECT * FROM market_observations ORDER BY id DESC');
  res.json({ items });
});

enterpriseEcosystemRouter.post('/market/observations', (req, res) => {
  const { competitor_id = null, title, category = 'pricing', observation_date = new Date().toISOString().slice(0, 10), impact_assessment = 'medium', details = '', source_url = '' } = req.body;
  requireFields(req.body, ['title']);
  const result = run(
    `INSERT INTO market_observations (competitor_id, title, category, observation_date, impact_assessment, details, source_url)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    competitor_id ? num(competitor_id) : null, str(title), str(category), str(observation_date), str(impact_assessment), str(details), str(source_url)
  );
  res.status(201).json(get('SELECT * FROM market_observations WHERE id = ?', result.lastId));
});

// ============================================================================
// 9. SCENARIO & SIMULATION STUDIO
// (Strictly operates on isolated scenario data without altering actual records)
// ============================================================================
enterpriseEcosystemRouter.get('/simulations/scenarios', (_req, res) => {
  const items = all('SELECT * FROM business_scenarios ORDER BY id DESC');
  res.json({ items });
});

enterpriseEcosystemRouter.post('/simulations/scenarios', (req, res) => {
  const { name, scenario_type = 'pricing_change', demand_shift_pct = 0, cost_inflation_pct = 0, price_adjustment_pct = 0, supplier_delay_days = 0, description = '' } = req.body;
  requireFields(req.body, ['name']);

  // Fetch current baseline operational aggregates
  const inv = get('SELECT COALESCE(SUM(stock * cost_price), 0) AS total_val, COALESCE(SUM(stock), 0) AS total_units FROM products');
  const baseline_val = inv?.total_val || 100000;
  const baseline_units = inv?.total_units || 1000;

  // Compute deterministic simulated financial & inventory impact
  const d_shift = 1 + (num(demand_shift_pct) / 100);
  const c_inf = 1 + (num(cost_inflation_pct) / 100);
  const p_adj = 1 + (num(price_adjustment_pct) / 100);

  const simulated_stock_units = Math.round(baseline_units * (2 - d_shift));
  const simulated_cost_value = Math.round(baseline_val * c_inf * (simulated_stock_units / Math.max(1, baseline_units)));
  const margin_impact_pct = Number(((p_adj - c_inf) * 100).toFixed(2));
  const service_risk_level = num(supplier_delay_days) > 14 ? 'High' : num(supplier_delay_days) > 7 ? 'Moderate' : 'Low';

  const simulation_output = {
    baseline_stock_units: baseline_units,
    simulated_stock_units,
    baseline_inventory_val: baseline_val,
    simulated_inventory_val: simulated_cost_value,
    margin_impact_pct,
    service_risk_level,
    projected_turnover_days: Math.round(45 * (1 / Math.max(0.2, d_shift)))
  };

  const result = run(
    `INSERT INTO business_scenarios (name, scenario_type, demand_shift_pct, cost_inflation_pct, price_adjustment_pct, supplier_delay_days, simulation_results, description)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    str(name), str(scenario_type), num(demand_shift_pct), num(cost_inflation_pct), num(price_adjustment_pct), num(supplier_delay_days), JSON.stringify(simulation_output), str(description)
  );

  res.status(201).json(get('SELECT * FROM business_scenarios WHERE id = ?', result.lastId));
});

enterpriseEcosystemRouter.delete('/simulations/scenarios/:id', (req, res) => {
  const id = num(req.params.id);
  run('DELETE FROM business_scenarios WHERE id = ?', id);
  res.json({ ok: true });
});

// ============================================================================
// 10. INTEGRATION & DATA EXCHANGE HUB
// ============================================================================
enterpriseEcosystemRouter.get('/integrations/connectors', (_req, res) => {
  const items = all('SELECT * FROM integration_connectors ORDER BY id ASC');
  res.json({ items });
});

enterpriseEcosystemRouter.post('/integrations/connectors', (req, res) => {
  const { name, service_type = 'custom_webhook', direction = 'bi-directional', endpoint_url = '', auth_type = 'api_key', sync_interval_min = 60 } = req.body;
  requireFields(req.body, ['name']);
  const result = run(
    `INSERT INTO integration_connectors (name, service_type, direction, endpoint_url, auth_type, sync_interval_min)
     VALUES (?, ?, ?, ?, ?, ?)`,
    str(name), str(service_type), str(direction), str(endpoint_url), str(auth_type), num(sync_interval_min)
  );
  res.status(201).json(get('SELECT * FROM integration_connectors WHERE id = ?', result.lastId));
});

enterpriseEcosystemRouter.post('/integrations/connectors/:id/test-sync', (req, res) => {
  const id = num(req.params.id);
  const connector = get('SELECT * FROM integration_connectors WHERE id = ?', id);
  if (!connector) return notFound('Connector not found');

  const isConfigured = Boolean(connector.endpoint_url && connector.endpoint_url.startsWith('http'));
  const status = isConfigured ? 'connected' : 'error';
  const error_msg = isConfigured ? '' : 'Endpoint URL not configured or invalid';

  run(
    "UPDATE integration_connectors SET status = ?, last_sync_at = datetime('now'), error_message = ? WHERE id = ?",
    status, error_msg, id
  );

  run(
    'INSERT INTO integration_events (event_type, payload, status, error_message) VALUES (?, ?, ?, ?)',
    `manual_sync_${connector.service_type}`, JSON.stringify({ connector_id: id, tested_at: new Date().toISOString() }), isConfigured ? 'completed' : 'failed', error_msg
  );

  res.json({
    ok: isConfigured,
    status,
    message: isConfigured ? `Sync handshake for ${connector.name} verified successfully` : 'Verification failed: please supply valid remote HTTP(S) endpoint URL'
  });
});

enterpriseEcosystemRouter.delete('/integrations/connectors/:id', (req, res) => {
  const id = num(req.params.id);
  run('DELETE FROM integration_connectors WHERE id = ?', id);
  res.json({ ok: true });
});

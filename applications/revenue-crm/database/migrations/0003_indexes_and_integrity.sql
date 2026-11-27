-- ESSENZIAT REVENUE OS - Migration 0003: Performance Optimization & Data Integrity Indexes
-- Fast lookups for search, reports, timeline and multi-tenant queries

CREATE INDEX IF NOT EXISTS idx_leads_owner_email ON leads(owner_sub, email);
CREATE INDEX IF NOT EXISTS idx_contacts_owner_email ON contacts(owner_sub, email);
CREATE INDEX IF NOT EXISTS idx_companies_owner_domain ON companies(owner_sub, domain);
CREATE INDEX IF NOT EXISTS idx_deals_owner_close_date ON deals(owner_sub, close_date);
CREATE INDEX IF NOT EXISTS idx_tasks_owner_due ON tasks(owner_sub, due_at);
CREATE INDEX IF NOT EXISTS idx_activities_owner_deal ON activities(owner_sub, deal_id);
CREATE INDEX IF NOT EXISTS idx_activities_owner_contact ON activities(owner_sub, contact_id);
CREATE INDEX IF NOT EXISTS idx_activities_owner_company ON activities(owner_sub, company_id);
CREATE INDEX IF NOT EXISTS idx_activities_owner_lead ON activities(owner_sub, lead_id);

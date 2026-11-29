// ============================================================================
// ENTERPRISE ECOSYSTEM TYPES (10 Strategic Modules)
// ============================================================================

export interface WorkspaceChannel {
  id: number;
  name: string;
  department: string;
  description: string;
  is_pinned: number;
  created_at: string;
}

export interface WorkspaceMessage {
  id: number;
  channel_id: number | null;
  author: string;
  content: string;
  is_announcement: number;
  is_pinned: number;
  related_entity_type?: string;
  related_entity_id?: number | null;
  created_at: string;
}

export interface WorkspaceTask {
  id: number;
  title: string;
  description: string;
  status: 'todo' | 'in_progress' | 'review' | 'done';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  assignee: string;
  due_date?: string | null;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface EnterpriseProject {
  id: number;
  code: string;
  title: string;
  description: string;
  owner: string;
  status: 'planned' | 'active' | 'on_hold' | 'completed';
  health: 'healthy' | 'at_risk' | 'critical';
  progress_pct: number;
  budget: number;
  start_date?: string | null;
  target_date?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProjectMilestone {
  id: number;
  project_id: number;
  title: string;
  due_date?: string | null;
  status: 'pending' | 'in_progress' | 'achieved';
  deliverables?: string;
  created_at: string;
}

export interface KnowledgeArticle {
  id: number;
  title: string;
  category: 'SOP' | 'Policy' | 'Guide' | 'Specification';
  department: string;
  content: string;
  author: string;
  tags?: string;
  version: string;
  created_at: string;
  updated_at: string;
}

export interface ServiceTicket {
  id: number;
  ticket_number: string;
  title: string;
  category: string;
  priority: 'low' | 'normal' | 'high' | 'critical';
  status: 'open' | 'in_progress' | 'pending_vendor' | 'resolved' | 'closed';
  requester: string;
  assignee: string;
  description: string;
  related_entity_type?: string;
  related_entity_id?: number | null;
  resolution_notes?: string;
  resolved_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface InnovationIdea {
  id: number;
  title: string;
  submitter: string;
  stage: 'ideation' | 'evaluation' | 'prototyping' | 'adopted' | 'archived';
  target_timeline: string;
  impact_score: number;
  feasibility_score: number;
  votes_count: number;
  description: string;
  business_case: string;
  created_at: string;
  updated_at: string;
}

export interface EnterpriseContract {
  id: number;
  contract_number: string;
  title: string;
  counterparty: string;
  category: string;
  value: number;
  start_date?: string | null;
  end_date?: string | null;
  renewal_terms?: string;
  status: 'draft' | 'active' | 'review' | 'expired' | 'terminated';
  obligations?: string;
  created_at: string;
  updated_at: string;
}

export interface BusinessEvent {
  id: number;
  title: string;
  category: 'operations' | 'milestone' | 'contract_renewal' | 'delivery' | 'audit' | 'maintenance' | 'corporate';
  start_date: string;
  end_date?: string | null;
  is_recurring: number;
  location: string;
  description?: string;
  related_entity_type?: string;
  related_entity_id?: number | null;
  created_at: string;
}

export interface MarketCompetitor {
  id: number;
  name: string;
  market_position: string;
  product_overlap: string;
  pricing_tier: 'economy' | 'mid' | 'premium';
  strengths: string;
  weaknesses: string;
  notes: string;
  created_at: string;
}

export interface MarketObservation {
  id: number;
  competitor_id?: number | null;
  title: string;
  category: string;
  observation_date: string;
  impact_assessment: 'low' | 'medium' | 'high';
  details: string;
  source_url?: string;
  created_at: string;
  competitor_name?: string;
}

export interface BusinessScenario {
  id: number;
  name: string;
  scenario_type: 'pricing_change' | 'demand_surge' | 'cost_inflation' | 'supplier_delay';
  demand_shift_pct: number;
  cost_inflation_pct: number;
  price_adjustment_pct: number;
  supplier_delay_days: number;
  simulation_results: string;
  description: string;
  created_at: string;
}

export interface IntegrationConnector {
  id: number;
  name: string;
  service_type: string;
  direction: 'inbound' | 'outbound' | 'bi-directional';
  status: 'connected' | 'pending_config' | 'error' | 'disabled';
  endpoint_url: string;
  auth_type: string;
  sync_interval_min: number;
  last_sync_at?: string | null;
  error_message?: string;
  created_at: string;
}

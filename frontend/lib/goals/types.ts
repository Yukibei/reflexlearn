export interface LearningSpace {
  space_id: string;
  title: string;
  status: string;
  is_current: boolean;
  node_count: number;
  done_count: number;
  current_node: string;
  concepts: string[];
  resource_count: number;
}

export interface SpacePathResource {
  resource_id: string;
  type: string;
  title: string;
  concept: string;
  has_content: boolean;
  provider: string;
  source_label: string;
  href: string;
  embed_url: string;
  estimated_minutes: number | null;
  study_status: string;
}

export interface SpacePathStep {
  item_id?: number | null;
  sequence: number;
  task_ref: string;
  resource_type: string;
  concept: string;
  objective: string;
  rationale: string;
  difficulty: number;
  mastery_status: string;
  resources: SpacePathResource[];
  knowledge_points: string[];
  learning_feedback: { basis: "self_report"; note: string; resource_ids: string[]; recorded_at: string } | null;
}

export interface SpaceResource {
  resource_id: string;
  type: string;
  title: string;
  concept: string;
  has_content: boolean;
  provider: string;
  source_label: string;
  href: string;
  embed_url: string;
  estimated_minutes: number | null;
  study_status: string;
}

export interface SpaceDetail {
  space_id: string;
  user_id: string;
  tenant_id: string;
  title: string;
  course: string;
  status: string;
  progress: number;
  path_summary: string;
  path_strategy: string;
  steps: SpacePathStep[];
  resources: SpaceResource[];
  resource_count: number;
  degraded: string[];
}

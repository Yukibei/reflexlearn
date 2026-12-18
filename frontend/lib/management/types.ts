import type { CatalogCounts, ManagedCatalogEntry } from "./resources";

export interface DailyCount { day: string; count: number }
export interface ManagementOverview {
  learner_count: number; disabled_count: number; goal_count: number; resource_count: number;
  completed_nodes: number; published_announcements: number; profile_count: number;
  resources_by_type: Record<string, number>; registrations: DailyCount[];
  catalog_counts: CatalogCounts; pending_resources: ManagedCatalogEntry[];
}
export interface ManagedUser {
  user_id: string; display_name: string; role: string; disabled: boolean;
  created_at: string; last_login_at: string | null; goal_count: number; resource_count: number;
}
export type UserRoleFilter = "" | "student" | "admin" | "teacher" | "evaluator";
export type UserStatusFilter = "" | "enabled" | "disabled";
export type AnnouncementFilter = "" | ManagedAnnouncement["state"];
export interface UserPage { items: ManagedUser[]; total: number; page: number; page_size: number }
export interface ManagedAnnouncement {
  announcement_id: number; title: string; content: string; state: "draft" | "published" | "withdrawn";
  published_at: string; updated_at: string; version: number; read_count: number;
}
export interface AnnouncementPage { items: ManagedAnnouncement[]; total: number; page: number; page_size: number }
export interface AnnouncementInput { title: string; content: string; expected_version?: number }

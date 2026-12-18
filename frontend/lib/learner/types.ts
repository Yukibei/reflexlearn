import type { TutorMemory } from "@/lib/chat/tutorApi";
import type { LanguagePreference, ResourceSource } from "@/lib/resources/discoveryFilters";

export interface KnowledgeAxis { concept: string; level: number | null; evidence: string }
export interface LearningPreferences {
  formats: string[]; weekly_minutes: number | null; note: string;
  language: LanguagePreference | null; preferred_sources: ResourceSource[];
}
export interface Dossier { goal_id: string; goal: string; version: number; saved_at: string | null; knowledge: KnowledgeAxis[]; preferences: LearningPreferences }
export interface ProfileWorkspace { dossier: Dossier | null; receipts: AgentReceipt[]; memories: TutorMemory[] }
export interface AgentReceipt { run_id: string; session_id: string; version: number; created_at: string; nodes: string[] }
export interface RatingPoint { version: number; recorded_at: string; level: number | null }
export interface ActivityDay { day: string; attempts: number }
export interface CollectionDay { day: string; total: number }
export interface ResourceKind { kind: string; count: number }
export interface GrowthEvent { event_id: string; kind: string; title: string; detail: string; recorded_at: string; href: string }
export interface GrowthWorkspace {
  goal: string; goal_id: string; points: RatingPoint[]; compared_concepts: string[]; activity: ActivityDay[];
  collection: CollectionDay[]; resource_kinds: ResourceKind[]; events: GrowthEvent[];
  resource_count: number; studied_count: number; note_count: number;
}
export type AvatarKind = "initial" | "sun" | "leaf" | "book";
export interface AccountDetails { display_name: string; bio: string; avatar: AvatarKind; avatar_image: string; headline: string; organization: string }
export interface AccountInfo extends AccountDetails { user_id: string; role: string }
export interface Announcement { announcement_id: number; title: string; content: string; published_at: string; read_at: string | null }
export interface AnnouncementList { items: Announcement[]; unread: number }
export const LEVELS = ["尚未接触", "接触过概念", "需要提示", "能独立练习", "能解释与迁移"];
export const FORMATS = [{ value: "doc", label: "文档" }, { value: "video", label: "视频" }, { value: "code", label: "代码" }, { value: "quiz", label: "练习" }, { value: "mindmap", label: "导图" }, { value: "reading", label: "延伸阅读" }];

import { apiJson } from "@/lib/apiClient";
import { saveLibraryResource, type ResourceInputKind, type ResourceSaved } from "@/lib/resourceLibraryApi";
import type { ResourceSource } from "@/lib/resources/discoveryFilters";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "/api";

export type DiscoveryKind = ResourceInputKind;
export type RecallRoute = "keyword" | "semantic" | "knowledge" | "live";

export interface ResourceDiscoveryRequest {
  goal: string;
  goal_id?: number;
  item_id?: number;
  use_current_goal?: boolean;
  weak_points: string[];
  kinds?: DiscoveryKind[];
  sources?: ResourceSource[];
  limit: number;
}

export interface RecommendationEvidence {
  routes: RecallRoute[];
  matched_terms: string[];
  adjustments: string[];
  profile_version: number;
  rrf_score: number;
}

export interface ResourceCandidate {
  catalog_id: string;
  discovery_source: "catalog" | "live";
  author: string;
  course_title: string;
  chapter_title: string;
  chapter_count: number;
  course_id: string;
  language: string;
  published_at: string;
  access_note: string;
  source_key: ResourceSource;
  resource_id: string;
  type: "doc" | "quiz" | "code" | "external_video" | "official_doc" | "oer" | "blog" | "reading";
  title: string;
  content_preview: string;
  provider: string;
  source_label: string;
  href: string;
  embed_url: string;
  usage_mode: string;
  source_policy: string;
  estimated_minutes: number | null;
  reason: string;
  matched_goal: string;
  matched_weak_points: string[];
  rank_score: number;
  evidence: RecommendationEvidence;
}

export interface ResourceDiscoveryResult {
  items: ResourceCandidate[];
  query: { goal: string; weak_points: string[]; kinds: DiscoveryKind[]; sources: ResourceSource[]; search_terms: string[] };
  degraded: string[];
  traces: Array<{ route: RecallRoute; status: "used" | "empty" | "unavailable" | "not_indexed" | "partial" | "disabled"; count: number }>;
  goal_id: string;
  profile_version: number;
  context_note: string;
}

export function recommendationStatus(result: ResourceDiscoveryResult): string {
  const notes: string[] = [];
  const semantic = result.traces.find((item) => item.route === "semantic");
  if (semantic?.status === "partial") notes.push("部分资料尚未同步语义索引，已结合可用检索结果排序");
  else if (semantic && ["unavailable", "not_indexed", "disabled"].includes(semantic.status))
    notes.push("语义检索暂不可用，目录使用关键词与知识关联推荐");
  if (result.degraded.includes("bilibili:empty")) notes.push("实时搜索暂无额外匹配视频，已保留公共目录推荐");
  if (result.degraded.includes("bilibili:unavailable")) notes.push("实时视频搜索暂不可用，仍可浏览已收录的公共资料");
  if (result.degraded.includes("bilibili:disabled")) notes.push("实时视频搜索暂未启用，视频推荐使用已收录目录");
  if (result.degraded.includes("bilibili:chapters_unavailable")) notes.push("部分课程目录暂不可读，未定位到章节的条目仅作为视频候选");
  if (result.degraded.some((item) => item.startsWith("mdn:"))) notes.push("部分在线文档来源暂不可用");
  return notes.join("；");
}

export function discoverResources(
  token: string,
  request: ResourceDiscoveryRequest,
  signal?: AbortSignal,
): Promise<ResourceDiscoveryResult> {
  return apiJson<ResourceDiscoveryResult>(`${API_BASE}/resources/discover`, token, {
    method: "POST",
    body: JSON.stringify(request),
    signal,
  });
}

export function saveCandidate(token: string, candidate: ResourceCandidate, keyword = ""): Promise<ResourceSaved> {
  return saveLibraryResource(token, candidate.catalog_id ? { catalog_id: candidate.catalog_id } : {
    type: candidate.type, title: candidate.title, summary: candidate.content_preview,
    author: candidate.author, language: candidate.language, tags: keyword.trim() ? [keyword.trim().slice(0, 40)] : [],
    source_published_at: candidate.published_at || null,
    course_id: candidate.course_id, course_title: candidate.course_title, chapter_title: candidate.chapter_title,
    chapter_count: candidate.chapter_count, access_note: candidate.access_note,
    href: candidate.href, content: "", estimated_minutes: candidate.estimated_minutes,
  });
}

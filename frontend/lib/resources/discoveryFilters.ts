import type { ResourceInputKind } from "@/lib/resourceLibraryApi";
import type { ResourceKindFilter } from "@/components/resource/resourceView";

export const DISCOVERY_KINDS: Record<ResourceKindFilter, ResourceInputKind[]> = {
  all: [], video: ["external_video"], course: ["oer"], blog: ["blog"],
  document: ["doc", "reading", "official_doc"], practice: ["quiz", "code"],
};

export type ResourceSource = "internal" | "bilibili" | "icourse163" | "imooc" | "youtube" | "other"
  | "xiaolincoding" | "liaoxuefeng" | "aiinfraguide" | "javaguide";
export type SourceFilter = "all" | "external" | ResourceSource;
export type LanguagePreference = "zh" | "en" | "any";

export const RESOURCE_SOURCES: ReadonlyArray<{ value: ResourceSource; label: string }> = [
  { value: "internal", label: "站内内容" }, { value: "bilibili", label: "B 站" },
  { value: "icourse163", label: "中国大学 MOOC" }, { value: "imooc", label: "慕课网" },
  { value: "youtube", label: "YouTube" }, { value: "xiaolincoding", label: "小林 coding" },
  { value: "liaoxuefeng", label: "廖雪峰" }, { value: "aiinfraguide", label: "AIInfraGuide" },
  { value: "javaguide", label: "JavaGuide" }, { value: "other", label: "其他网站" },
];
export const LANGUAGE_PREFERENCES: ReadonlyArray<{ value: LanguagePreference; label: string }> = [
  { value: "zh", label: "中文优先" }, { value: "en", label: "英文优先" }, { value: "any", label: "不限语言" },
];

export function discoverySources(source: SourceFilter): ResourceSource[] {
  if (source === "all") return [];
  if (source === "external") return RESOURCE_SOURCES.filter((item) => item.value !== "internal").map((item) => item.value);
  return [source];
}

export function resourceFacts(item: { source_key: ResourceSource; language: string; published_at: string }): string {
  return [RESOURCE_SOURCES.find((source) => source.value === item.source_key)?.label,
    item.language || "语言未核对", item.published_at ? `原始发布 ${item.published_at}` : ""].filter(Boolean).join(" · ");
}

export function matchesSource(source: ResourceSource, filter: SourceFilter): boolean {
  return filter === "all" || (filter === "external" ? source !== "internal" : source === filter);
}

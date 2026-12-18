import { authFetch } from "@/lib/apiClient";
import { RESOURCE_SOURCES } from "./discoveryFilters";

export type TutorialSite = "xiaolincoding" | "liaoxuefeng" | "aiinfraguide" | "javaguide";
export const TUTORIAL_SITES = RESOURCE_SOURCES.filter((item): item is { value: TutorialSite; label: string } =>
  ["xiaolincoding", "liaoxuefeng", "aiinfraguide", "javaguide"].includes(item.value));
export interface Tutorial { course_id: string; title: string; source: TutorialSite; chapters: number }
export interface TutorialChapter { href: string; title: string; path: string[]; position: number; resource_id: string; source: TutorialSite }
export interface TutorialPage { courses: Tutorial[]; chapters: TutorialChapter[]; total: number; page: number; page_size: number }
export async function getTutorials(token: string, source: string, course: string, query: string, page: number, signal?: AbortSignal): Promise<TutorialPage> {
  const params = new URLSearchParams({ course, q: query, page: String(page) });
  if (source !== "all") params.set("source", source);
  const response = await authFetch(`${process.env.NEXT_PUBLIC_API_BASE ?? "/api"}/library/tutorials?${params}`, token, { signal, cache: "no-store" });
  if (!response.ok) throw new Error(`教程目录暂时无法读取（${response.status}），请重试。`);
  return response.json() as Promise<TutorialPage>;
}

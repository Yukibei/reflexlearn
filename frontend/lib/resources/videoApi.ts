import { apiJson } from "@/lib/apiClient";

export interface VideoChapter {
  bvid: string;
  page: number;
  cid: number;
  title: string;
  duration_seconds: number | null;
}

export interface VideoCourse {
  bvid: string;
  title: string;
  author: string;
  kind: "single" | "parts" | "collection";
  chapters: VideoChapter[];
}

export interface VideoReference {
  bvid: string;
  page: number;
  cid?: number;
}

export function videoReference(embedUrl: string): VideoReference | null {
  try {
    const url = new URL(embedUrl);
    const bvid = url.searchParams.get("bvid") ?? "";
    if (url.protocol !== "https:" || url.hostname !== "player.bilibili.com" || url.pathname !== "/player.html"
      || !/^BV[0-9A-Za-z]{10}$/.test(bvid)) return null;
    const page = Number(url.searchParams.get("page") ?? 1);
    const cid = Number(url.searchParams.get("cid"));
    return { bvid, page: Number.isInteger(page) && page > 0 ? page : 1, cid: Number.isInteger(cid) && cid > 0 ? cid : undefined };
  } catch { return null; }
}

export function videoPlayerUrl(reference: VideoReference): string {
  const params = new URLSearchParams({ bvid: reference.bvid, page: String(reference.page), autoplay: "0", danmaku: "0" });
  if (reference.cid) params.set("cid", String(reference.cid));
  return `https://player.bilibili.com/player.html?${params}`;
}

export function getVideoCourse(token: string, bvid: string, signal: AbortSignal): Promise<VideoCourse> {
  const base = process.env.NEXT_PUBLIC_API_BASE ?? "/api";
  return apiJson<VideoCourse>(`${base}/library/video-course?bvid=${encodeURIComponent(bvid)}`, token, { signal });
}

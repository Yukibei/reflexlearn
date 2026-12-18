import { apiJson } from "@/lib/apiClient";
import type { LearningSpace, SpaceDetail } from "@/lib/types";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "/api";

async function readSpaces<T>(token: string, path: string, signal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  if (signal?.aborted) controller.abort();
  const timer = setTimeout(abort, 15000);
  try {
    return await apiJson<T>(`${API_BASE}${path}`, token, {
      signal: controller.signal, cache: "no-store",
    });
  } catch (cause: unknown) {
    if (controller.signal.aborted && !signal?.aborted) {
      throw new Error("读取学习目标超时，请稍后重试。");
    }
    throw cause;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

export async function getSpaces(token: string, signal?: AbortSignal): Promise<LearningSpace[]> {
  const data = await readSpaces<{ items: LearningSpace[]; degraded: string[] }>(token, "/spaces", signal);
  if (data.degraded.length) throw new Error("目标记录暂时无法从数据库同步，请重试。");
  if (data.items.some((goal) => !Array.isArray(goal.concepts) || typeof goal.node_count !== "number")) {
    throw new Error("学习目标概览暂时不可用，请稍后重试。");
  }
  return data.items;
}

export async function createSpace(token: string, title: string): Promise<SpaceDetail> {
  const detail = await apiJson<SpaceDetail>(`${API_BASE}/spaces`, token, {
    method: "POST", body: JSON.stringify({ title }),
  });
  if (detail.degraded.length) throw new Error("目标未写入数据库，请稍后重试。");
  return detail;
}

export async function getSpaceDetail(token: string, spaceId: string, signal?: AbortSignal): Promise<SpaceDetail> {
  const detail = await readSpaces<SpaceDetail>(token, `/spaces/${encodeURIComponent(spaceId)}/detail`, signal);
  if (detail.degraded.length) throw new Error("目标详情暂时无法从数据库同步，请重试。");
  if (typeof detail.resource_count !== "number" || detail.steps.some((step) => !Array.isArray(step.resources) || !Array.isArray(step.knowledge_points))) {
    throw new Error("学习内容接口尚未就绪，请在后端更新后重试。");
  }
  return detail;
}

export function updateSpace(
  token: string,
  spaceId: string,
  input: { title: string; course?: string },
): Promise<SpaceDetail> {
  return apiJson<SpaceDetail>(`${API_BASE}/spaces/${encodeURIComponent(spaceId)}`, token, {
    method: "PATCH", body: JSON.stringify(input),
  }).then((detail) => {
    if (detail.degraded.length) throw new Error("目标修改未能写入数据库，请重试。");
    return detail;
  });
}

export function deleteSpace(token: string, spaceId: string): Promise<void> {
  return apiJson(`${API_BASE}/spaces/${encodeURIComponent(spaceId)}`, token, { method: "DELETE" }).then(
    () => undefined,
  );
}

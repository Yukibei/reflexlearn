"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LayoutGrid, Plus, RefreshCw, Search, X } from "lucide-react";

import { GoalCard } from "@/components/spaces/list/GoalCard";
import { GoalsSkeleton } from "@/components/spaces/list/GoalsSkeleton";
import { EmptyState, PageHeader, WsButton } from "@/components/workspace";
import { getErrorMessage } from "@/lib/apiClient";
import { useAuthSession } from "@/lib/authContext";
import { createSpace, getSpaces } from "@/lib/spacesApi";
import type { LearningSpace } from "@/lib/types";

const FILTERS = [
  { id: "all", label: "全部" }, { id: "active", label: "进行中" },
  { id: "completed", label: "已完成" }, { id: "archived", label: "已归档" },
] as const;

function matchesFilter(item: LearningSpace, filter: string) {
  return filter === "all" || item.status === filter || (filter === "completed" && item.status === "done");
}

export default function SpacesPage() {
  const { auth } = useAuthSession();
  const router = useRouter();
  const [items, setItems] = useState<LearningSpace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const request = useRef<AbortController | null>(null);

  const reload = useCallback(async () => {
    request.current?.abort();
    const ctrl = new AbortController();
    request.current = ctrl;
    setLoading(true);
    setError("");
    try {
      const data = await getSpaces(auth.access_token, ctrl.signal);
      if (!ctrl.signal.aborted) setItems(data);
    } catch (cause: unknown) {
      if (!ctrl.signal.aborted) setError(getErrorMessage(cause));
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  }, [auth.access_token]);

  useEffect(() => {
    void reload();
    return () => request.current?.abort();
  }, [reload]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("create") === "1") setCreating(true);
  }, []);

  const filtered = useMemo(() => items.filter((item) => {
    const text = [item.title, item.current_node, ...item.concepts].join(" ").toLocaleLowerCase();
    return matchesFilter(item, filter) && text.includes(query.trim().toLocaleLowerCase());
  }), [items, filter, query]);

  const submitGoal = async () => {
    if (!title.trim() || submitting) return;
    setSubmitting(true);
    setCreateError("");
    try {
      const goal = await createSpace(auth.access_token, title.trim());
      router.push(`/spaces/${encodeURIComponent(goal.space_id)}`);
    } catch (cause: unknown) {
      setCreateError(getErrorMessage(cause));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="ws-page">
      <PageHeader
        title="学习目标"
        actions={
          <WsButton variant={creating ? "outline" : "primary"} aria-expanded={creating} onClick={() => setCreating(!creating)}>
            {creating ? <X size={16} aria-hidden /> : <Plus size={16} aria-hidden />}
            {creating ? "取消" : "新建目标"}
          </WsButton>
        }
      />
      {creating ? (
        <form onSubmit={(event) => { event.preventDefault(); void submitGoal(); }} className="ws-dashboard-card p-4">
          <label htmlFor="new-goal-title" className="text-sm font-medium">目标名称</label>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
            <input id="new-goal-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} placeholder="例如：能独立训练并评估一个线性回归模型" className="min-w-0 flex-1 rounded-2xl border border-[#898989]/20 bg-white/75 px-4 py-3 text-sm outline-none placeholder:text-[#898989] focus:border-[#303030]" autoFocus />
            <WsButton type="submit" variant="primary" disabled={submitting || !title.trim()}>{submitting ? "创建中…" : "创建并查看"}</WsButton>
          </div>
          {createError ? <p role="alert" className="mt-2 text-xs text-rose-700">{createError}</p> : null}
        </form>
      ) : null}

      {!loading && !error && items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex max-w-full flex-wrap gap-1 rounded-3xl bg-white/50 p-1" role="group" aria-label="按目标状态筛选">
            {FILTERS.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm text-[#565656] transition-colors hover:bg-white/70 focus-visible:outline-2 focus-visible:outline-[#77621d] aria-pressed:bg-[#303030] aria-pressed:text-white sm:px-4">
                {label}
                <span className="text-xs tabular-nums opacity-75">{items.filter((item) => matchesFilter(item, id)).length}</span>
              </button>
            ))}
          </div>
          <label className="flex w-full items-center gap-2 rounded-full bg-white/65 px-4 py-2.5 text-[#747474] focus-within:ring-2 focus-within:ring-[#77621d]/40 sm:w-64">
            <Search size={16} aria-hidden />
            <input type="search" aria-label="搜索学习目标或知识点" value={query} onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索目标或知识点" className="min-w-0 flex-1 bg-transparent text-sm text-[#303030] outline-none placeholder:text-[#747474]" />
          </label>
        </div>
      )}

      {loading ? <GoalsSkeleton /> : error ? (
        <div role="alert" className="ws-dashboard-card p-5">
          <p className="text-sm text-rose-700">{error}</p>
          <WsButton className="mt-3" onClick={() => void reload()}><span className="inline-flex items-center gap-1.5"><RefreshCw size={14} aria-hidden />重新读取</span></WsButton>
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon={LayoutGrid} title="还没有学习目标" />
      ) : filtered.length === 0 ? (
        <EmptyState icon={Search} title="没有符合条件的目标" action={<WsButton onClick={() => { setFilter("all"); setQuery(""); }}>清除筛选</WsButton>} />
      ) : (
        <div className="grid items-stretch gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => <GoalCard key={item.space_id} goal={item} />)}
        </div>
      )}
    </section>
  );
}

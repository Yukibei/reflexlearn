"use client";

import { useEffect, useState } from "react";
import { Clock3, Library, Route } from "lucide-react";
import Link from "next/link";
import type { TodaySummaryView } from "@/lib/types";
import { TodayGoalSelect } from "./overview/TodayGoalSelect";

type TodayHeroProps = {
  today: TodaySummaryView;
  learner: string;
  busy: boolean;
  onSelectGoal: (spaceId: string) => void;
};

function greetingPrefix(hour: number | null): string {
  if (hour === null) return "你好";
  if (hour < 6) return "夜深了";
  if (hour < 12) return "早上好";
  if (hour < 18) return "下午好";
  return "晚上好";
}

export function TodayHero({ today, learner, busy, onSelectGoal }: TodayHeroProps) {
  const [hour, setHour] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setHour(new Date().getHours());
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const overview = today.overview;
  const node = overview.current_node;
  const goalHref = overview.selected_space_id
    ? `/spaces/${overview.selected_space_id}` : "/spaces?create=1";
  const pathHref = node ? `/plan#path-item-${node.item_id}` : "/plan";
  const hasPath = overview.node_count > 0;
  const currentLabel = node
    ? node.status === "in_progress" ? "进行中" : "未开始"
    : overview.state === "completed" ? "全部完成" : "尚无节点";
  const completion = hasPath
    ? `${overview.done_count}/${overview.node_count} · ${Math.round(today.progress * 100)}%`
    : "尚无路线";
  const summary = overview.state === "no_goal"
    ? "先创建一个目标，再安排适合你的学习路线。"
    : node ? `当前主线：${today.currentGoal} · 下一步：${node.title}`
      : `当前主线：${today.currentGoal} · ${overview.state === "completed" ? "可以回顾成果或切换目标" : "先为目标安排学习路线"}`;
  const segments = [
    { label: "已完成", value: completion, hint: "当前路线的完成节点数与完成比例，不代表知识掌握度", href: pathHref, flex: 15, color: "bg-[#303030] text-white" },
    { label: "当前节点", value: node ? `${node.title} · ${currentLabel}` : currentLabel, hint: "当前路线的学习节点与执行状态", href: pathHref, flex: 15, color: "bg-[#ffd85f] text-[#303030]" },
    { label: "学习主线", value: today.currentGoal || "创建学习目标", hint: "选择并保存当前学习主线", href: goalHref, flex: 60, color: "border border-[#d7d7d2] text-[#303030]" },
    { label: "待复盘错题", value: String(overview.review_count), hint: "当前账户全部未复盘错题", href: "/mistakes", flex: 10, color: "border border-[#898989]/35 bg-white/55 text-[#303030]" },
  ];
  const stats = [
    { label: "路径节点", value: overview.node_count, href: pathHref, icon: Route, hint: "当前主线最新路线的全部节点" },
    { label: "学习资源", value: overview.resource_count, href: `${goalHref}#space-resources`, icon: Library, hint: "当前主线关联资源去重总数" },
    { label: "下一步预计分钟", value: overview.estimated_minutes ?? "—", href: pathHref, icon: Clock3, hint: `${overview.estimated_minutes === null ? "暂未估算。" : ""}${overview.estimate_source}` },
  ];

  return (
    <header className="grid gap-5 pb-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(380px,0.8fr)] lg:items-end" aria-busy={busy}>
      <div className="min-w-0">
        <p className="text-sm text-[#626262]">{learner}</p>
        <h1 className="mt-2 max-w-4xl text-pretty text-3xl font-medium leading-[1.08] tracking-normal text-[#303030] sm:text-4xl lg:text-5xl">
          {greetingPrefix(hour)}，{busy ? "正在切换学习主线" : today.greeting}
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-[#626262] sm:text-base" aria-live="polite">
          {busy ? "正在保存选择并读取这条主线的数据…" : summary}
        </p>
        {overview.selection_changed && !busy ? (
          <p className="mt-2 text-xs text-[#626262]">原先选择的目标已不可用，{overview.goals.length ? "当前显示最近创建的活跃目标；你可以重新选择。" : "可以先创建新的学习目标。"}</p>
        ) : null}

        <div className="mt-5 flex w-full gap-1.5" aria-label={`当前目标：${today.currentGoal || "尚未创建"}`}>
          {segments.map((segment) => {
            const className = `flex h-9 items-center justify-center truncate rounded-full px-2.5 py-2 text-center text-[10px] transition hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#303030]/30 sm:text-xs ${segment.color}`;
            const style = segment.label === "学习主线" ? {
              backgroundImage: "repeating-linear-gradient(-45deg,#e5e5e5 0,#e5e5e5 2px,#f5f5f5 2px,#f5f5f5 10px)",
            } : undefined;
            return (
              <div key={segment.label} className="min-w-0" style={{ flex: segment.flex }}>
                <p className="mb-1 truncate text-center text-[10px] text-[#626262] sm:text-xs">
                  {segment.label === "学习主线" ? (
                    <Link
                      href={goalHref}
                      title="查看学习目标详情"
                      aria-label="查看学习目标详情"
                      aria-disabled={busy}
                      tabIndex={busy ? -1 : undefined}
                      onClick={(event) => { if (busy) event.preventDefault(); }}
                    >{segment.label}</Link>
                  ) : segment.label}
                </p>
                {segment.label === "学习主线" && overview.goals.length > 0 ? (
                  <TodayGoalSelect
                    goals={overview.goals}
                    value={overview.selected_space_id}
                    onSelect={onSelectGoal}
                    busy={busy}
                  />
                ) : (
                  <Link
                    href={segment.href}
                    aria-disabled={busy}
                    tabIndex={busy ? -1 : undefined}
                    onClick={(event) => { if (busy) event.preventDefault(); }}
                    className={className}
                    style={style}
                    title={busy ? "正在切换" : `${segment.value} ${segment.hint}`}
                    aria-label={`${segment.label}：${busy ? "正在切换" : `${segment.value}。${segment.hint}`}`}
                  >
                    <span className={segment.label === "待复盘错题" ? "truncate text-lg font-medium leading-none tabular-nums" : "truncate"}>{busy ? "—" : segment.value}</span>
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {stats.map((stat) => {
          const Icon = stat.icon;
          const value = busy ? "—" : stat.value;
          return (
            <Link
              key={stat.label}
              href={stat.href}
              title={stat.hint}
              aria-label={`${stat.label}：${value}。${stat.hint}`}
              aria-disabled={busy}
              tabIndex={busy ? -1 : undefined}
              onClick={(event) => { if (busy) event.preventDefault(); }}
              className="group min-w-0 rounded-2xl px-2 py-2 text-center transition hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#303030]/25"
            >
              <span className="mb-2 inline-flex rounded-lg bg-[#898989]/15 p-1.5 text-[#747474]"><Icon size={14} aria-hidden /></span>
              <span className="block truncate text-3xl font-medium leading-none tabular-nums text-[#303030] sm:text-4xl lg:text-5xl">{value}</span>
              <span className="mt-1 block text-xs text-[#626262]">{stat.label}</span>
            </Link>
          );
        })}
      </div>
    </header>
  );
}

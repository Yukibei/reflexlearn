"use client";

import Link from "next/link";
import { ArrowUpRight, CalendarClock, Clock3 } from "lucide-react";
import { LEVELS } from "@/lib/learner/types";
import type { TodaySummaryView } from "@/lib/todayTypes";
import type { LearningPathNode, ProfileSignal, ReviewItem } from "./types";

function weeklyTime(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} 小时`, rest && `${rest} 分钟`].filter(Boolean).join(" ");
}

type ProfileProps = {
  profile: TodaySummaryView["goalProfile"];
  signals: ProfileSignal[];
  nodes: LearningPathNode[];
};

export function ProfileSignals({ profile, signals, nodes }: ProfileProps) {
  const { assessments, weeklyMinutes } = profile;
  const time = weeklyMinutes ? weeklyTime(weeklyMinutes) : "";
  const preferences = [
    ...profile.formats.map((value) => ({ value, basis: "资料偏好" })),
    ...signals.filter(({ kind }) => kind === "preference"),
  ];
  const focus = signals.filter(({ kind }) => kind === "focus");
  const active = nodes.filter(({ study_status }) => study_status === "in_progress");
  const topics = focus.length ? focus.map(({ value }) => value) : active.map(({ title }) => title);

  return (
    <section className="ws-dashboard-card flex h-[320px] min-h-0 flex-col overflow-hidden p-5 lg:h-full">
      <Link
        href="/profile"
        aria-label={time ? `打开学习画像，每周 ${time}` : "打开学习画像"}
        className="group flex h-8 shrink-0 items-center justify-between gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#303030]/30"
      >
        <h2 className="text-lg font-medium text-[#303030]">学习画像</h2>
        {time && (
          <span className="ml-auto inline-flex items-center gap-1 text-xs tabular-nums text-[#626262]">
            <Clock3 size={13} aria-hidden />每周 {time}
          </span>
        )}
        <ArrowUpRight size={16} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
      </Link>
      <div className="ws-scroll ws-dashboard-scroll mt-3 flex min-h-0 flex-1 flex-col gap-3">
        {preferences.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="学习偏好">
            {preferences.map(({ value, basis }) => (
              <li key={value} title={basis} className="max-w-full rounded-lg bg-white/75 px-3 py-1.5 text-xs text-[#474747] [overflow-wrap:anywhere]">
                {value}
              </li>
            ))}
          </ul>
        )}
        {assessments.length ? (
          <ul className="grid flex-1 auto-rows-fr border-t border-[#898989]/15 pt-2" aria-label="知识自评">
            {assessments.map(({ concept, level, evidence }) => (
              <li key={concept} title={`${concept} · ${LEVELS[level]}\n${evidence}`} className="flex min-h-6 items-center justify-between gap-2 text-[13px]">
                <span className="truncate">{concept}</span>
                <span className="flex shrink-0 gap-1" role="img" aria-label={`自评：${LEVELS[level]}`}>
                  {[1, 2, 3, 4].map((step) => (
                    <span key={step} className={`h-1.5 w-3 rounded-full ${step <= level ? "bg-[#77621d]" : "bg-[#303030]/10"}`} />
                  ))}
                </span>
              </li>
            ))}
          </ul>
        ) : topics.length ? (
          <div className="border-t border-[#898989]/15 pt-3">
            <h3 className="text-xs text-[#626262]">{focus.length ? "待巩固" : "正在学习"}</h3>
            <ul className="mt-2 space-y-2 text-sm">
              {topics.map((topic, index) => <li key={index} className="flex items-center gap-2" title={focus[index]?.basis}>
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#77621d]" aria-hidden />{topic}
              </li>)}
            </ul>
          </div>
        ) : !preferences.length && !time && (
          <Link href="/profile" className="m-auto rounded-full bg-[#ffd85f] px-4 py-2 text-sm">完善画像</Link>
        )}
      </div>
    </section>
  );
}

export function ReviewQueue({ items, total }: { items: ReviewItem[]; total: number }) {
  return (
    <section className="flex h-[310px] min-h-0 flex-1 flex-col overflow-hidden rounded-3xl bg-[#303030] p-5 text-white shadow-[0_2px_20px_rgb(0_0_0/0.10)] lg:h-0">
      <header className="flex shrink-0 items-end justify-between gap-3">
        <div>
          <p className="text-xs text-white/45">复习队列</p>
          <h2 className="mt-1 text-lg font-medium">待复盘错题</h2>
        </div>
        <span className="shrink-0 text-right"><span className="text-3xl font-medium leading-none tabular-nums text-white">{total}</span><span className="ml-1 text-xs text-white/45">项</span></span>
      </header>

      {items.length > 0 ? (
        <ol className="ws-scroll ws-dashboard-scroll ws-dashboard-scroll-dark mt-4 min-h-0 flex-1">
          {items.map((item) => (
            <li key={item.mistakeId} className="border-b border-white/[0.08] last:border-b-0">
              <Link
                href={`/mistakes?id=${encodeURIComponent(item.mistakeId)}`}
                aria-label={`复习：${item.topic}`}
                className="flex items-center gap-3 rounded-2xl py-3 transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              >
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-white/60">
                  <CalendarClock size={14} aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-medium" title={item.topic}>{item.topic}</h3>
                  <p className="mt-0.5 truncate text-xs text-white/35" title={item.reason}>
                    {item.reason}
                  </p>
                </div>
                <span className="shrink-0 text-xs text-[#ffd85f]">{item.dueLabel}</span>
                <span className="h-5 w-5 shrink-0 rounded-full border border-white/22" aria-hidden />
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <div className="mt-4 flex flex-1 items-center justify-center rounded-2xl border border-dashed border-white/18 px-4 text-center text-sm text-white/45">
          暂无未复盘错题。
        </div>
      )}
      <Link href="/mistakes" className="mt-3 shrink-0 text-xs text-white/45 hover:text-white/75">
        查看全部 · 当前展示 {items.length} 条
      </Link>
    </section>
  );
}

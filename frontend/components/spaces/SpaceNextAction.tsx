"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpenCheck, FileQuestion, MessageSquareText } from "lucide-react";
import { selectTodayGoal } from "@/lib/todayApi";
import { getErrorMessage } from "@/lib/apiClient";
import type { SpaceDetail } from "@/lib/types";
import { doneStepCount, nextStep, progressPercent } from "./spaceView";
import { SpaceGoalActions } from "./SpaceGoalActions";

interface Props {
  detail: SpaceDetail;
  token: string;
  onRename: (title: string) => Promise<void>;
  onDelete: () => Promise<void>;
}

export function SpaceNextAction({ detail, token, onRename, onDelete }: Props) {
  const finished = doneStepCount(detail.steps);
  const total = detail.steps.length;
  const pct = progressPercent(detail.progress);
  const router = useRouter();
  const step = nextStep(detail.steps);
  const complete = detail.steps.length > 0 && !step;
  const active = detail.status === "active";
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const continueGoal = async (href: string) => {
    if (pending || !active) return;
    setPending(true);
    setError("");
    try {
      await selectTodayGoal(token, detail.space_id);
      router.push(href);
    } catch (cause: unknown) {
      setError(getErrorMessage(cause));
      setPending(false);
    }
  };

  const destination = step ? `/plan${step.item_id ? `#path-item-${step.item_id}` : ""}` : "/chat";
  const primary = step ? "设为主线并继续学习" : complete ? "设为主线并总结" : "设为主线并与导师规划";
  const actionStyle = "flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm transition-colors hover:bg-white/75 focus-visible:outline-[#77621d] disabled:opacity-50";

  return (
    <aside className="min-w-0 space-y-4 max-lg:row-start-1 lg:top-20 lg:[@media(min-height:640px)]:sticky" aria-label="目标进度与操作">
      <section className="rounded-3xl bg-[#303030] p-6 text-white shadow-[0_10px_28px_rgb(48_48_48/0.12)]">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-medium">学习进度</h2>
          <span className="text-sm tabular-nums text-white/75">{total ? `已完成 ${finished} / ${total} 节点` : "待规划"}</span>
        </div>
        {total > 0 && (
          <div className="mt-4">
            <p className="text-4xl font-medium tabular-nums">{pct}<span className="ml-1 text-xl text-white/75">%</span></p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/15" aria-hidden>
              <div className="h-full rounded-full bg-[#ffd85f] transition-[width]" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}
        {active && (
          <button type="button" disabled={pending} onClick={() => void continueGoal(destination)}
            className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#ffd85f] px-4 py-2 text-sm font-medium text-[#303030] transition-colors hover:bg-[#ffe38b] disabled:opacity-60">
            {pending ? "正在切换主线…" : primary}<ArrowRight size={16} aria-hidden />
          </button>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-rose-200">{error}</p>}
      </section>

      <div className="ws-dashboard-card p-3">
        {active && step && (
          <button type="button" disabled={pending} onClick={() => void continueGoal("/chat")} className={actionStyle}>
            <MessageSquareText size={17} aria-hidden />设为主线并与导师讨论
          </button>
        )}
        <Link href="#space-resources" className={actionStyle}>
          <BookOpenCheck size={17} aria-hidden />学习资源
          <span className="ml-auto tabular-nums text-[#626262]">{detail.resource_count}</span>
        </Link>
        <Link href="/mistakes" className={actionStyle}><FileQuestion size={17} aria-hidden />错题本</Link>
        <div className="mt-2 border-t border-[var(--ws-line)] pt-3">
          <SpaceGoalActions title={detail.title} onRename={onRename} onDelete={onDelete} />
        </div>
      </div>
    </aside>
  );
}

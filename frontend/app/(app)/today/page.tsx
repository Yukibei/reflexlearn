"use client";

import { useAuthSession } from "@/lib/authContext";
import { useTodayOverview } from "@/components/today/overview/useTodayOverview";
import { TodayOverviewStatus } from "@/components/today/overview/TodayOverviewStatus";
import { TodayHero } from "@/components/today/TodayHero";
import { TodayMainTask } from "@/components/today/TodayMainTask";
import { LearningPathPreview } from "@/components/today/LearningPathPreview";
import { RecommendedResources } from "@/components/today/RecommendedResources";
import { TutorPrompt } from "@/components/today/TutorPrompt";
import { QuickActions } from "@/components/today/QuickActions";
import { ProfileSignals, ReviewQueue } from "@/components/today/LearningSignals";

export default function TodayPage() {
  const { auth } = useAuthSession();
  return <TodayContent key={`${auth.user.tenant_id}/${auth.user.user_id}`} token={auth.access_token} learner={auth.user.user_id} />;
}

function TodayContent({ token, learner }: { token: string; learner: string }) {
  const { today, loading, saving, error, reload, selectGoal } = useTodayOverview(token);
  if (!today) {
    return <section className="ws-page"><TodayOverviewStatus loading={loading} error={error} onRetry={() => void reload()} /></section>;
  }
  const node = today.overview.current_node;
  const overview = today.overview;
  const goalHref = overview.selected_space_id ? `/spaces/${overview.selected_space_id}` : "/spaces?create=1";
  const primaryHref = node ? `/plan#path-item-${node.item_id}`
    : overview.state === "completed" ? "/plan" : goalHref;
  const focusContext = `${learner}/${overview.selected_space_id}/${node?.item_id ?? "free"}`;
  const explanationTopic = today.mainTask.pathNode || today.mainTask.title;
  const taskSecondaryActions = [
    {
      label: node ? "解释这个节点" : "讨论学习目标",
      href: node ? `/chat?action=explain&topic=${encodeURIComponent(explanationTopic)}` : "/chat",
      icon: "explain",
    },
    { label: overview.node_count > 0 ? "查看学习路径" : "学习路径（尚未生成）", href: "/plan", icon: "adjust" },
  ] as const;

  return (
    <section className="ws-page gap-4">
      <TodayHero today={today} learner={learner} busy={saving} onSelectGoal={(spaceId) => void selectGoal(spaceId)} />
      {error ? (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#898989]/25 bg-white/50 p-4 text-sm text-[#626262]" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => void reload()} disabled={saving} className="rounded-full border border-[#898989]/30 px-3 py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#303030]/30">重新读取</button>
        </div>
      ) : null}
      {saving ? <div className="ws-skeleton h-80 rounded-3xl" aria-label="正在切换学习主线" /> : (
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4 lg:grid-rows-[350px_320px]">
        <div className="min-h-0 md:col-start-1 md:row-start-1 lg:col-start-1 lg:row-start-1">
          <TodayMainTask
            task={today.mainTask}
            primaryHref={primaryHref}
            secondaryActions={taskSecondaryActions}
          />
        </div>
        <div className="min-h-0 md:col-start-2 md:row-start-1 lg:col-start-2 lg:row-start-1">
          <LearningPathPreview
            phase={today.mainTask.spaceName || "学习主线"}
            progress={Math.round(today.progress * 100)}
            nodes={today.pathNodes}
            recommendation={today.pathRecommendation}
          />
        </div>
        <div className="min-h-0 md:col-start-1 md:row-start-2 lg:col-start-3 lg:row-start-1">
          <QuickActions key={focusContext} contextKey={focusContext} actions={today.quickActions} />
        </div>

        <aside className="flex min-h-0 flex-col gap-3 md:col-span-2 md:row-start-3 md:grid md:grid-cols-2 lg:col-span-1 lg:col-start-4 lg:row-span-2 lg:row-start-1 lg:flex">
          <TutorPrompt
            prompt={{
              message: today.tutorPrompt,
              actionLabel: "和 AI 导师聊聊",
              href: "/chat",
            }}
          />
          <ReviewQueue items={today.reviewQueue} total={overview.review_count} />
        </aside>

        <div className="min-h-0 md:col-start-2 md:row-start-2 lg:col-start-1 lg:row-start-2">
          <ProfileSignals profile={today.goalProfile} signals={today.profileSignals} nodes={today.pathNodes} />
        </div>
        <div className="min-h-0 md:col-span-2 md:row-start-4 lg:col-start-2 lg:col-end-4 lg:row-start-2">
          <RecommendedResources resources={today.resources} total={overview.resource_count} allHref={overview.selected_space_id ? `${goalHref}#space-resources` : goalHref} />
        </div>
      </div>

      )}
    </section>
  );
}

import { GoalsSkeleton } from "@/components/spaces/list/GoalsSkeleton";
import { PageHeader } from "@/components/workspace";

export default function LoadingGoals() {
  return (
    <section className="ws-page" aria-busy="true">
      <PageHeader title="学习目标" />
      <GoalsSkeleton />
    </section>
  );
}

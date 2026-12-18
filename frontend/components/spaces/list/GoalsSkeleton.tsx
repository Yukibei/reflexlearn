export function GoalsSkeleton() {
  return (
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" role="status" aria-label="正在读取学习目标">
      {Array.from({ length: 3 }).map((_, index) => <div key={index} className="ws-skeleton h-72" />)}
      <span className="sr-only">正在读取学习目标…</span>
    </div>
  );
}

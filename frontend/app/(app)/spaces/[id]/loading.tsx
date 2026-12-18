export default function LoadingGoal() {
  return (
    <section className="ws-page" aria-busy="true" aria-label="正在读取目标详情">
      <div className="ws-skeleton h-20" />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="ws-skeleton h-96" /><div className="ws-skeleton h-72" />
      </div>
      <span className="sr-only">正在读取目标详情…</span>
    </section>
  );
}

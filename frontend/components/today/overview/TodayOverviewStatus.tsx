type TodayOverviewStatusProps = {
  loading: boolean;
  error: string;
  onRetry: () => void;
};

export function TodayOverviewStatus({ loading, error, onRetry }: TodayOverviewStatusProps) {
  return (
    <section className="rounded-3xl border border-[#898989]/20 bg-white/25 p-6" aria-busy={loading}>
      <h1 className="text-2xl font-medium text-[#303030]">{loading ? "正在读取你的学习概览" : "暂时无法读取学习概览"}</h1>
      {loading ? (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-hidden>
          {[1, 2, 3, 4].map((item) => <div key={item} className="ws-skeleton h-16 rounded-2xl" />)}
        </div>
      ) : (
        <>
          <p className="mt-3 text-sm text-[#626262]" role="alert">{error}</p>
          <button type="button" onClick={onRetry} className="mt-4 rounded-full bg-[#ffd85f] px-4 py-2 text-sm text-[#303030] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#303030]/30">重新读取</button>
        </>
      )}
    </section>
  );
}

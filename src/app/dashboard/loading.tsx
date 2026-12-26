export default function DashboardLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading workspace section"
      className="space-y-6 animate-pulse"
    >
      <div className="rounded-2xl border border-[#E3E8E5] bg-white p-6 shadow-[0_1px_2px_rgba(16,24,20,0.04)]">
        <div className="h-6 w-52 rounded-lg bg-stone-200" />
        <div className="mt-2 h-4 w-80 max-w-full rounded bg-stone-100" />
        <div className="mt-4 flex gap-2">
          <div className="h-9 w-28 rounded-full bg-stone-100" />
          <div className="h-9 w-28 rounded-full bg-stone-100" />
          <div className="h-9 w-28 rounded-full bg-stone-100" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="h-28 rounded-2xl bg-[#0B4D36]/20" />
        <div className="h-28 rounded-2xl border border-[#E3E8E5] bg-white" />
        <div className="h-28 rounded-2xl border border-[#E3E8E5] bg-white" />
        <div className="h-28 rounded-2xl border border-[#E3E8E5] bg-white" />
      </div>

      <div className="rounded-2xl border border-[#E3E8E5] bg-white p-6 shadow-[0_1px_2px_rgba(16,24,20,0.04)]">
        <div className="h-5 w-48 rounded bg-stone-200" />
        <div className="mt-4 space-y-3">
          <div className="h-12 rounded-xl bg-stone-100" />
          <div className="h-12 rounded-xl bg-stone-100" />
          <div className="h-12 rounded-xl bg-stone-100" />
        </div>
      </div>
    </div>
  );
}

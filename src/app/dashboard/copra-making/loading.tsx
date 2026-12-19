export default function CopraMakingLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading Copra Making workspace"
      className="space-y-6 animate-pulse"
    >
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="h-6 w-44 rounded-lg bg-stone-200" />
            <div className="mt-2 h-4 w-80 max-w-full rounded bg-stone-100" />
          </div>
          <div className="flex gap-2">
            <div className="h-11 w-36 rounded-xl bg-amber-100" />
            <div className="h-11 w-28 rounded-xl bg-stone-100" />
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="h-44 rounded-xl border border-stone-200 bg-stone-100" />
          <div className="h-44 rounded-xl border border-stone-200 bg-stone-100" />
          <div className="h-44 rounded-xl border border-stone-200 bg-stone-100" />
        </div>
      </div>
    </div>
  );
}

export default function IncomingLotsLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading incoming lots"
      className="space-y-6 animate-pulse"
    >
      <div className="rounded-2xl border border-[#E3E8E5] bg-white p-6 shadow-[0_1px_2px_rgba(16,24,20,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="h-6 w-52 rounded-lg bg-stone-200" />
            <div className="mt-2 h-4 w-72 max-w-full rounded bg-stone-100" />
          </div>
          <div className="flex gap-2">
            <div className="h-11 w-36 rounded-xl bg-stone-100" />
            <div className="h-11 w-36 rounded-xl bg-stone-200" />
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="h-44 rounded-xl bg-stone-100" />
          <div className="h-44 rounded-xl bg-stone-100" />
          <div className="h-44 rounded-xl bg-stone-100" />
        </div>
      </div>

      <div className="rounded-2xl border border-[#E3E8E5] bg-white p-6 shadow-[0_1px_2px_rgba(16,24,20,0.04)]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="h-6 w-40 rounded-lg bg-stone-200" />
            <div className="mt-2 h-3.5 w-64 max-w-full rounded bg-stone-100" />
          </div>
          <div className="h-6 w-16 rounded-full bg-stone-100" />
        </div>
        <div className="mt-5 space-y-3">
          <div className="h-12 rounded-xl bg-stone-100" />
          <div className="h-12 rounded-xl bg-stone-100" />
          <div className="h-12 rounded-xl bg-stone-100" />
          <div className="h-12 rounded-xl bg-stone-100" />
        </div>
      </div>
    </div>
  );
}

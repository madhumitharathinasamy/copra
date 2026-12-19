export default function IncomingLotsLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading incoming lots"
      className="space-y-6 animate-pulse"
    >
      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="h-6 w-48 rounded-lg bg-stone-200" />
            <div className="mt-2 h-4 w-72 max-w-full rounded bg-stone-100" />
          </div>
          <div className="h-11 w-36 rounded-xl bg-stone-200" />
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="h-14 rounded-xl bg-stone-100" />
          <div className="h-14 rounded-xl bg-stone-100" />
          <div className="h-14 rounded-xl bg-stone-100" />
          <div className="h-14 rounded-xl bg-stone-100" />
        </div>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <div className="h-5 w-44 rounded bg-stone-200" />
        <div className="mt-4 space-y-3">
          <div className="h-12 rounded-xl bg-stone-100" />
          <div className="h-12 rounded-xl bg-stone-100" />
          <div className="h-12 rounded-xl bg-stone-100" />
          <div className="h-12 rounded-xl bg-stone-100" />
        </div>
      </div>
    </div>
  );
}

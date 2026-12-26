import Link from "next/link";
import { requireDashboardRole } from "@/lib/auth/session";
import { CopraLotCardsGrid } from "@/components/dashboard/CopraLotCardsGrid";
import {
  getIceCreamCuttingRate,
  getUserPreferredLanguage,
  loadCopraWorkspaceLots,
} from "@/lib/copra/queries";
import { COPRA_BILINGUAL, tLabel } from "@/lib/i18n/copra-labels";
import type { CopraMakingBatch } from "@/types/database";

export default async function IceCreamShellListPage() {
  const profile = await requireDashboardRole(["admin", "management"]);

  const [{ lots, batches, schemaNotice }, language, cuttingRate] =
    await Promise.all([
      loadCopraWorkspaceLots(),
      getUserPreferredLanguage(profile.id),
      getIceCreamCuttingRate(),
    ]);

  const batchesByLotId: Record<number, CopraMakingBatch> = {};
  for (const batch of batches) {
    batchesByLotId[batch.lot_id] = batch;
  }

  const activeIceCreamLots = lots.filter((lot) => {
    const b = batchesByLotId[lot.id];
    return (
      Boolean(b?.ice_cream_shell_enabled) &&
      !b?.ice_cream_completed &&
      !b?.is_completed
    );
  });

  return (
    <div className="space-y-6">
      {schemaNotice ? (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-950"
        >
          {schemaNotice}
        </div>
      ) : null}

      <section className="rounded-2xl border-2 border-amber-400 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-stone-950">
              {tLabel(
                language,
                COPRA_BILINGUAL.iceCreamShellTitle.en,
                COPRA_BILINGUAL.iceCreamShellTitle.ta
              )}
            </h1>
            <p className="mt-1 text-xs text-stone-700">
              {tLabel(
                language,
                "Lots with Ice Cream Shell Produce enabled. Click a card to split coconuts, price shells, settle with Father, and manage Copra batches.",
                "ஐஸ்கிரீம் ஓடு உற்பத்தி இயக்கப்பட்டுள்ள தொகுப்புகள். தேங்காய்களை பிரிக்கவும், ஓடு விலை மற்றும் தந்தையார் தீர்வை கணக்கிடவும் அட்டையைத் திறக்கவும்."
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/copra-making"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-stone-400 bg-white px-4 py-2 text-xs font-bold text-stone-900 transition hover:bg-stone-100"
            >
              {tLabel(
                language,
                "← " + COPRA_BILINGUAL.copraMakingTitle.en,
                "← " + COPRA_BILINGUAL.copraMakingTitle.ta
              )}
            </Link>
            <Link
              href="/dashboard/copra-making/history"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-stone-400 bg-white px-4 py-2 text-xs font-bold text-stone-900 transition hover:bg-stone-100"
            >
              {tLabel(
                language,
                COPRA_BILINGUAL.viewHistory.en,
                COPRA_BILINGUAL.viewHistory.ta
              )}
            </Link>
          </div>
        </div>

        <CopraLotCardsGrid
          lots={activeIceCreamLots}
          batchesByLotId={batchesByLotId}
          section="ice-cream"
          language={language}
          defaultCuttingRate={cuttingRate}
          emptyMessage={tLabel(
            language,
            "No lots moved to Ice Cream Shell Making yet. Turn on 'Ice Cream Shell Produce' on any Copra Making lot card.",
            "ஐஸ்கிரீம் ஓடு தயாரிப்புக்கு இன்னும் தொகுப்புகள் எதுவும் மாற்றப்படவில்லை. கொப்பரை தயாரிப்பு அட்டையில் 'ஐஸ்கிரீம் ஓடு உற்பத்தி' என்பதை இயக்கவும்."
          )}
        />
      </section>
    </div>
  );
}

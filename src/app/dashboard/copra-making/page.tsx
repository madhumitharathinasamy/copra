import Link from "next/link";
import { redirect } from "next/navigation";
import { requireDashboardRole } from "@/lib/auth/session";
import { CopraLotCardsGrid } from "@/components/dashboard/CopraLotCardsGrid";
import {
  getIceCreamCuttingRate,
  getUserPreferredLanguage,
  loadCopraWorkspaceLots,
} from "@/lib/copra/queries";
import { COPRA_BILINGUAL, tLabel } from "@/lib/i18n/copra-labels";
import type { CopraMakingBatch } from "@/types/database";

export default async function CopraMakingListPage({
  searchParams,
}: {
  searchParams: Promise<{ lotId?: string }>;
}) {
  const profile = await requireDashboardRole(["admin", "management"]);
  const params = await searchParams;
  const legacyLotId = Number(params.lotId ?? 0);
  if (Number.isInteger(legacyLotId) && legacyLotId > 0) {
    redirect(`/dashboard/copra-making/${legacyLotId}`);
  }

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

  const activeLots = lots.filter((lot) => {
    const b = batchesByLotId[lot.id];
    return !b?.is_completed && !b?.ice_cream_shell_enabled;
  });

  const activeIceCreamCount = lots.filter((lot) => {
    const b = batchesByLotId[lot.id];
    return (
      Boolean(b?.ice_cream_shell_enabled) &&
      !b?.ice_cream_completed &&
      !b?.is_completed
    );
  }).length;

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

      <section className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-stone-950">
              {tLabel(
                language,
                COPRA_BILINGUAL.copraMakingTitle.en,
                COPRA_BILINGUAL.copraMakingTitle.ta
              )}
            </h1>
            <p className="mt-1 text-xs text-stone-700">
              {tLabel(
                language,
                "Select an active incoming lot card to open Copra Making, or toggle Ice Cream Shell Produce to move & open it in Ice Cream Shell Making.",
                "கொப்பரை தயாரிப்பை திறக்க ஒரு தொகுப்பு அட்டையை தேர்ந்தெடுக்கவும், அல்லது ஐஸ்கிரீம் ஓடு தயாரிப்புக்கு நகர்த்த மாற்றியையும் இயக்கவும்."
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard/ice-cream-shell"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-amber-600 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-950 transition hover:bg-amber-100"
            >
              {tLabel(
                language,
                COPRA_BILINGUAL.iceCreamShellTitle.en,
                COPRA_BILINGUAL.iceCreamShellTitle.ta
              )}{" "}
              ({activeIceCreamCount}) →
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
            <Link
              href="/dashboard/incoming-lots"
              className="inline-flex min-h-[44px] items-center rounded-xl border border-stone-400 bg-white px-4 py-2 text-xs font-bold text-stone-900 transition hover:bg-stone-100"
            >
              {tLabel(
                language,
                COPRA_BILINGUAL.incomingLots.en,
                COPRA_BILINGUAL.incomingLots.ta
              )}
            </Link>
          </div>
        </div>

        <CopraLotCardsGrid
          lots={activeLots}
          batchesByLotId={batchesByLotId}
          section="copra"
          language={language}
          defaultCuttingRate={cuttingRate}
          emptyMessage={tLabel(
            language,
            "No active incoming lots pending Copra Making. Check Ice Cream Shell Making, History, or log a new lot in Incoming Lots.",
            "கொப்பரை தயாரிப்பில் நிலுவையில் உள்ள தொகுப்புகள் எதுவும் இல்லை."
          )}
        />
      </section>
    </div>
  );
}

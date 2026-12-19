import Link from "next/link";
import { notFound } from "next/navigation";
import { requireDashboardRole } from "@/lib/auth/session";
import {
  getUserPreferredLanguage,
  loadCopraLotDetail,
} from "@/lib/copra/queries";
import { CopraMakingCalculator } from "@/components/dashboard/CopraMakingCalculator";

export default async function IceCreamShellDetailPage({
  params,
}: {
  params: Promise<{ lotId: string }>;
}) {
  const profile = await requireDashboardRole(["admin", "management"]);
  const { lotId: rawLotId } = await params;
  const lotId = Number(rawLotId);

  if (!Number.isInteger(lotId) || lotId <= 0) {
    notFound();
  }

  const [detail, language] = await Promise.all([
    loadCopraLotDetail(lotId),
    getUserPreferredLanguage(profile.id),
  ]);

  if (detail.lotError) {
    return (
      <div className="space-y-4">
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-950"
        >
          Unable to load incoming lot ({detail.lotError}). Ensure db/schema.sql
          is applied in Supabase SQL Editor.
        </div>
        <Link
          href="/dashboard/ice-cream-shell"
          className="inline-flex min-h-[44px] items-center rounded-xl border border-stone-400 bg-white px-4 py-2 text-xs font-bold text-stone-900"
        >
          ← Back to Ice Cream Shell Making
        </Link>
      </div>
    );
  }

  if (!detail.lot) {
    notFound();
  }

  return (
    <CopraMakingCalculator
      role={profile.role!}
      lot={detail.lot}
      savedBatch={detail.savedBatch}
      outputBatches={detail.outputBatches}
      defaultRates={detail.defaultRates}
      schemaNotice={detail.schemaNotice}
      mode="ice-cream"
      language={language}
    />
  );
}

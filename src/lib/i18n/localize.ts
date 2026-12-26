import type {
  LotStatus,
  PreferredLanguage,
  ProfileRole,
  VettalWorkType,
} from "@/types/database";

export const TAMIL_NAME_FALLBACK_MAP: Readonly<Record<string, string>> = {
  udhaiyakumar: "உதயகுமார்",
  "pukkalam rajendran": "பூக்களம் ராஜேந்திரன்",
  "velayuthasamy naikar": "வேலாயுதசாமி நாயக்கர்",
  kongalnagaram: "கொங்கல்நகரம்",
  ananthsamy: "அனந்தசாமி",
};

function normalizeLookupName(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

export function getLocalizedName(
  language: PreferredLanguage,
  nameEn: string | null | undefined,
  nameTa?: string | null | undefined
): string {
  const en = (nameEn ?? "").trim();
  const ta = (nameTa ?? "").trim();
  if (language === "ta") {
    if (ta) return ta;
    const mapped = en ? TAMIL_NAME_FALLBACK_MAP[normalizeLookupName(en)] : undefined;
    if (mapped) return mapped;
    return en || "—";
  }
  return en || ta || "—";
}

export function getLocalizedLotOwner(
  language: PreferredLanguage,
  lot: { supplier_name: string; supplier_name_ta?: string | null }
): string {
  return getLocalizedName(language, lot.supplier_name, lot.supplier_name_ta);
}

export function getLocalizedWorkerName(
  language: PreferredLanguage,
  worker: { name_en: string; name_ta?: string | null }
): string {
  return getLocalizedName(language, worker.name_en, worker.name_ta);
}

export function translateLotStatus(
  language: PreferredLanguage,
  status: LotStatus
): string {
  if (language === "ta") {
    switch (status) {
      case "received":
        return "பெறப்பட்டது";
      case "drying":
        return "காய்வது";
      case "processed":
        return "செயலாக்கப்பட்டது";
    }
  }
  switch (status) {
    case "received":
      return "Received";
    case "drying":
      return "Drying";
    case "processed":
      return "Processed";
  }
}

export function translateWorkType(
  language: PreferredLanguage,
  workType: VettalWorkType
): string {
  if (language === "ta") {
    return workType === "coconut_odaiyaal"
      ? "தேங்காய் உடையாள்"
      : "தேங்காய் வெட்டுதல்";
  }
  return workType === "coconut_odaiyaal"
    ? "Coconut Odaiyal"
    : "Coconut Cutting";
}

export function translateRole(
  language: PreferredLanguage,
  role: ProfileRole | string | null | undefined
): string {
  if (!role) return "—";
  if (language === "ta") {
    switch (role) {
      case "admin":
        return "நிர்வாகி";
      case "management":
        return "மேலாண்மை";
      case "staff":
        return "பணியாளர்";
      case "father":
        return "தந்தையார்";
      case "worker":
        return "தொழிலாளி";
    }
  }
  return String(role).toUpperCase();
}

export function calculateVettalRemaining(
  totalCoconuts: number,
  entries: ReadonlyArray<{
    coconuts_taken: number;
    count_adjustment: number;
  }>
): {
  totalTaken: number;
  totalAdjustment: number;
  remainingCoconuts: number;
  effectiveTotal: number;
} {
  let totalTaken = 0;
  let totalAdjustment = 0;
  for (const entry of entries) {
    totalTaken += Math.max(0, Math.floor(Number(entry.coconuts_taken || 0)));
    totalAdjustment += Math.trunc(Number(entry.count_adjustment || 0));
  }
  const safeTotal = Math.max(0, Math.floor(Number(totalCoconuts || 0)));
  const effectiveTotal = Math.max(0, safeTotal + totalAdjustment);
  const remainingCoconuts = Math.max(0, effectiveTotal - totalTaken);
  return {
    totalTaken,
    totalAdjustment,
    remainingCoconuts,
    effectiveTotal,
  };
}

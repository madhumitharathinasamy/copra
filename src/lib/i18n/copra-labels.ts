import type { PreferredLanguage } from "@/types/database";

export function tLabel(
  language: PreferredLanguage,
  en: string,
  ta: string
): string {
  return language === "ta" ? ta : en;
}

export const COPRA_BILINGUAL = {
  dashboardTitle: {
    en: "Copra Operations Workspace",
    ta: "கொப்பரை செயல்பாட்டு முகப்பு",
  },
  authorizedSections: {
    en: "Authorized Sections",
    ta: "அனுமதிக்கப்பட்ட பிரிவுகள்",
  },
  openLink: {
    en: "Open →",
    ta: "திறக்க →",
  },
  turnoverSectionTitle: {
    en: "Turnover Separation: Father's Copra vs. Ice Cream Shell Making",
    ta: "வருவாய் பிரிவு: தந்தையார் கொப்பரை vs ஐஸ்கிரீம் ஓடு தயாரிப்பு",
  },
  turnoverSectionSubtitle: {
    en: "Previous / Father's Copra turnover and your Ice Cream Shell Making turnover are tracked separately without mixing.",
    ta: "முந்தைய / தந்தையார் கொப்பரை வருவாயும் உங்கள் ஐஸ்கிரீம் ஓடு தயாரிப்பு வருவாயும் கலக்காமல் தனித்தனியாக காட்டப்படுகின்றன.",
  },
  fatherTurnoverTitle: {
    en: "Previous / Father's Turnover",
    ta: "முந்தைய / தந்தையார் வருவாய்",
  },
  fatherTurnoverTag: {
    en: "Normal Copra + Father Settlement",
    ta: "சாதாரண கொப்பரை + தந்தையார் தீர்வு",
  },
  fatherTotalTurnover: {
    en: "Father's Total Turnover",
    ta: "தந்தையார் மொத்த வருவாய்",
  },
  fatherTotalSpend: {
    en: "Father's Lot Spend",
    ta: "தந்தையார் மொத்த செலவு",
  },
  fatherNetProfitLoss: {
    en: "Father's Net Profit / Loss",
    ta: "தந்தையார் நிகர லாபம் / நஷ்டம்",
  },
  iceCreamTurnoverTitle: {
    en: "Ice Cream Shell Making Turnover (Your Turnover)",
    ta: "ஐஸ்கிரீம் ஓடு தயாரிப்பு வருவாய் (உங்கள் வருவாய்)",
  },
  iceCreamTurnoverTag: {
    en: "Your Shell & Copra Operations",
    ta: "உங்கள் ஓடு & கொப்பரை செயல்பாடு",
  },
  yourTotalTurnover: {
    en: "Your Total Turnover (Return)",
    ta: "உங்கள் மொத்த வருவாய் (வருமானம்)",
  },
  yourTotalSpend: {
    en: "Your Total Spend",
    ta: "உங்கள் மொத்த செலவு",
  },
  yourNetProfitLoss: {
    en: "Your Net Profit / Loss",
    ta: "உங்கள் நிகர லாபம் / நஷ்டம்",
  },
  copraMakingTitle: {
    en: "Copra Making",
    ta: "கொப்பரை தயாரிப்பு",
  },
  iceCreamShellTitle: {
    en: "Ice Cream Shell Making",
    ta: "ஐஸ்கிரீம் ஓடு தயாரிப்பு",
  },
  iceCreamToggleLabel: {
    en: "Ice Cream Shell Produce",
    ta: "ஐஸ்கிரீம் ஓடு உற்பத்தி",
  },
  viewHistory: {
    en: "View History →",
    ta: "வரலாறு பார்க்க →",
  },
  incomingLots: {
    en: "Incoming Lots",
    ta: "உள்வரும் தொகுப்புகள்",
  },
  openCalculator: {
    en: "Open Calculator →",
    ta: "கணக்கீட்டை திறக்க →",
  },
  saveLabel: {
    en: "Save",
    ta: "சேமி",
  },
  doneMoveHistory: {
    en: "Done (Move to History)",
    ta: "முடிந்தது (வரலாற்றுக்கு நகர்த்தவும்)",
  },
} as const;

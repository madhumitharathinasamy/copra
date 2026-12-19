export interface ParsedVoiceLot {
  supplierName: string;
  coconutCount: string;
  coconutWeightKg: string;
  matchedFields: {
    supplierName: boolean;
    coconutCount: boolean;
    coconutWeightKg: boolean;
  };
  warnings: string[];
}

function normalizeSpokenNumbers(text: string): string {
  // Remove thousands separators inside digits like "10,000" -> "10000"
  return text.replace(/(\d),(?=\d{3}\b)/g, "$1");
}

function cleanName(raw: string): string {
  return raw
    .replace(/^[\s:,-]+|[\s:,-]+$/g, "")
    .replace(/\b(is|named|called)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parses spoken or dictated text into Incoming Lot fields:
 * - Coconut Owner Name (supplierName)
 * - Number of Coconuts (coconutCount)
 * - Weight of Coconut in kg (coconutWeightKg, optional)
 */
export function parseSpokenLotText(rawTranscript: string): ParsedVoiceLot {
  const normalized = normalizeSpokenNumbers(rawTranscript.trim());

  let coconutWeightKg = "";
  let coconutCount = "";
  let supplierName = "";

  // 1. Extract optional Weight of coconut (prefer labeled or kg-suffixed matches)
  const labeledWeightMatch = normalized.match(
    /\b(?:weight(?:\s+of\s+coconuts?)?|wt)\s*(?:is|:|=)?\s*(\d+(?:\.\d+)?)\s*(?:kg|kgs|kilo|kilos|kilograms?)?\b/i
  );
  const unitWeightMatch = normalized.match(
    /\b(\d+(?:\.\d+)?)\s*(?:kg|kgs|kilo|kilos|kilograms?)\b/i
  );
  const weightMatch = labeledWeightMatch ?? unitWeightMatch;
  if (weightMatch?.[1]) {
    const parsedWeight = Number(weightMatch[1]);
    if (Number.isFinite(parsedWeight) && parsedWeight >= 0) {
      coconutWeightKg = String(Number(parsedWeight.toFixed(2)));
    }
  }

  // 2. Extract Number of coconuts
  const labeledCountMatch = normalized.match(
    /\b(?:number\s+of\s+coconuts?|coconut\s+count|coconuts?|nuts?|count|pieces?)\s*(?:is|:|=)?\s*(\d+)\b/i
  );
  const unitCountMatch = normalized.match(
    /\b(\d+)\s*(?:coconuts?|nuts?|pieces?)\b/i
  );
  const countMatch = labeledCountMatch ?? unitCountMatch;
  if (countMatch?.[1]) {
    const parsedCount = Number(countMatch[1]);
    if (Number.isInteger(parsedCount) && parsedCount >= 0) {
      coconutCount = String(parsedCount);
    }
  } else {
    // Fallback: if no unit label on count, pick first standalone integer not already matched as weight
    const allNumbers = [...normalized.matchAll(/\b\d+(?:\.\d+)?\b/g)].map(
      (m) => m[0]
    );
    const nonWeightInt = allNumbers.find(
      (num) => !num.includes(".") && num !== coconutWeightKg
    );
    if (nonWeightInt) {
      coconutCount = nonWeightInt;
    }
  }

  // 3. Extract Coconut Owner Name
  const labeledOwnerMatch = normalized.match(
    /\b(?:coconut\s+owner(?:\s+name)?|owner(?:\s+name)?|supplier(?:\s+name)?|farmer(?:\s+name)?|from)\s*(?:is|:|=)?\s*([^,;\n]+?)(?=\s*(?:,|;|\b(?:number\s+of|coconut\s+count|coconuts?|nuts?|count|weight|wt)\b|\d|$))/i
  );

  if (labeledOwnerMatch?.[1]) {
    supplierName = cleanName(labeledOwnerMatch[1]);
  } else {
    // Fallback: strip out matched count/weight phrases and numbers, take leading text
    let remaining = normalized;
    if (weightMatch?.[0]) {
      remaining = remaining.replace(weightMatch[0], " ");
    }
    if (countMatch?.[0]) {
      remaining = remaining.replace(countMatch[0], " ");
    }
    remaining = remaining
      .replace(/\b\d+(?:\.\d+)?\b/g, " ")
      .replace(/\b(kg|kgs|kilo|kilos|kilograms?|coconuts?|nuts?|weight|count|owner|supplier|name)\b/gi, " ")
      .split(/[,;\n]/)[0];

    supplierName = cleanName(remaining);
  }

  const warnings: string[] = [];
  if (!supplierName) {
    warnings.push("Coconut Owner Name was not detected.");
  }
  if (!coconutCount) {
    warnings.push("Number of Coconuts was not detected.");
  }

  return {
    supplierName,
    coconutCount,
    coconutWeightKg,
    matchedFields: {
      supplierName: Boolean(supplierName),
      coconutCount: Boolean(coconutCount),
      coconutWeightKg: Boolean(coconutWeightKg),
    },
    warnings,
  };
}

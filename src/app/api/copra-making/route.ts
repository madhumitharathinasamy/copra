import { NextResponse, type NextRequest } from "next/server";
import { saveCopraBatchFromValues } from "@/lib/copra/save-batch";

export async function POST(request: NextRequest) {
  try {
    const payload = (await request.json()) as Record<string, unknown>;
    const result = await saveCopraBatchFromValues(payload);
    return NextResponse.json(result.body, { status: result.status });
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload for Copra Making calculation." },
      { status: 400 }
    );
  }
}

import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";

export async function GET() {
  const configuredUrl = process.env.NEXT_PUBLIC_APK_DOWNLOAD_URL?.trim();
  if (configuredUrl) {
    return NextResponse.json({
      available: true,
      url: configuredUrl,
      source: "env",
    });
  }

  const localApkPath = path.join(
    process.cwd(),
    "public",
    "downloads",
    "cocoshell-pro.apk"
  );
  const exists = fs.existsSync(localApkPath);

  return NextResponse.json({
    available: exists,
    url: exists ? "/downloads/cocoshell-pro.apk" : null,
    source: exists ? "public" : "none",
  });
}

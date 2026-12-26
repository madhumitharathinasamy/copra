import { redirect } from "next/navigation";
import { requireDashboardRole } from "@/lib/auth/session";

export default async function HistoryAliasPage() {
  await requireDashboardRole(["admin", "management"]);
  redirect("/dashboard/copra-making/history");
}

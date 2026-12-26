import { redirect } from "next/navigation";
import { requireDashboardRole } from "@/lib/auth/session";

export default async function IceCreamShellsAliasPage() {
  await requireDashboardRole(["admin", "management"]);
  redirect("/dashboard/ice-cream-shell");
}

import { redirect } from "next/navigation";

/** Races no longer own plans. The season plan lives at /season. */
export default function PlanPage() {
  redirect("/season");
}

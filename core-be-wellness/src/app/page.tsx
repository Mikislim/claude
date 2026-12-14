import { redirect } from "next/navigation";
import { getMe, isStaffRole } from "@/lib/auth";

export default async function Home() {
  const me = await getMe();
  if (!me) redirect("/login");
  redirect(isStaffRole(me.role) ? "/staff" : "/app");
}

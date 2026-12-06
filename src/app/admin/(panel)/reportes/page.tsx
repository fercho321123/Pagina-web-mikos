import { redirect } from "next/navigation";
import Reportes from "@/components/Reportes";
import { getSession } from "@/lib/auth";
export const metadata = { title: "MIKOS · Reportes" };
export default async function Page() {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  if (s.role !== "admin") redirect("/admin");
  return (<><h1 className="p-h1">Reportes</h1><Reportes /></>);
}

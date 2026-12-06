import { redirect } from "next/navigation";
import Gastos from "@/components/Gastos";
import { getSession } from "@/lib/auth";
export const metadata = { title: "MIKOS · Gastos y utilidad" };
export default async function Page() {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  if (s.role !== "admin") redirect("/admin");
  return (<><h1 className="p-h1">Gastos y utilidad</h1><Gastos /></>);
}

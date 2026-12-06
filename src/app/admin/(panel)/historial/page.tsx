import { redirect } from "next/navigation";
import History from "@/components/History";
import { getSession } from "@/lib/auth";
export const metadata = { title: "MIKOS · Historial" };
export default async function Page() {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  if (s.role !== "admin") redirect("/admin");
  return (<><h1 className="p-h1">Historial y ventas</h1><History /></>);
}

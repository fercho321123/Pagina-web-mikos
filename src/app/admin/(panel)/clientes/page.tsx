import { redirect } from "next/navigation";
import Clientes from "@/components/Clientes";
import { getSession } from "@/lib/auth";
export const metadata = { title: "MIKOS · Clientes" };
export default async function Page() {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  if (s.role !== "admin") redirect("/admin");
  return (<><h1 className="p-h1">Clientes</h1><Clientes /></>);
}

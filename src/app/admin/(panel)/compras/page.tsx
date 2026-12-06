import { redirect } from "next/navigation";
import Compras from "@/components/Compras";
import { getSession } from "@/lib/auth";
export const metadata = { title: "MIKOS · Compras y proveedores" };
export default async function Page() {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  if (s.role !== "admin") redirect("/admin");
  return (<><h1 className="p-h1">Compras y proveedores</h1><Compras /></>);
}

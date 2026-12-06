import { redirect } from "next/navigation";
import Caja from "@/components/Caja";
import { getSession } from "@/lib/auth";
export const metadata = { title: "MIKOS · Pagos y caja" };
export default async function Page() {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  return (<><h1 className="p-h1">Pagos y caja</h1><Caja /></>);
}

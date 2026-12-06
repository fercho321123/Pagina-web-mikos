import { redirect } from "next/navigation";
import Domicilios from "@/components/Domicilios";
import { getSession } from "@/lib/auth";
export const metadata = { title: "MIKOS · Domicilios" };
export default async function Page() {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  return (<><h1 className="p-h1">Domicilios</h1><Domicilios owner={s.role === "admin"} /></>);
}

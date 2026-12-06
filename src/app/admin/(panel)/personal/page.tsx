import { redirect } from "next/navigation";
import Personal from "@/components/Personal";
import { getSession } from "@/lib/auth";
export const metadata = { title: "MIKOS · Personal" };
export default async function Page() {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  return (<><h1 className="p-h1">Personal</h1><Personal /></>);
}

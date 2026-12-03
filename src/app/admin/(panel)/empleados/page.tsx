import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import StaffManager from "@/components/StaffManager";
export const metadata={title:"MIKOS · Empleados"};
export default async function Page(){const s=await getSession();if(!s)redirect("/admin/login");if(s.role!=="admin")redirect("/admin");return <><h1 className="p-h1">Empleados</h1><StaffManager/></>}

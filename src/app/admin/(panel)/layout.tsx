import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import LogoutButton from "@/components/LogoutButton";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  return (
    <div className="panel">
      <header className="p-top">
        <Link href="/admin" className="p-brand">MIKOS <small>pedidos</small></Link>
        <nav>
          <Link href="/admin">Pedidos</Link>
          <Link href="/admin/nuevo">Nuevo</Link>
          <Link href="/admin/historial">Historial</Link>
          <Link href="/admin/carta">Carta</Link>
          <Link href="/admin/empleados">empleados</Link>
          <Link href="/admin/ajustes">Ajustes</Link>
        </nav>
        <span className="who-am-i">{s.name}</span>
        <LogoutButton />
      </header>
      <main className="p-main">{children}</main>
    </div>
  );
}

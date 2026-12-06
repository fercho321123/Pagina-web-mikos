import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import LogoutButton from "@/components/LogoutButton";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  let low = 0;
  try {
    low = (await q<{ n: number }>(`select count(*)::int as n from inventory_items where active and ((min_stock > 0 and stock <= min_stock) or stock < 0)`))[0].n;
  } catch { /* la tabla aún no existe: ejecutar npm run db:migrate */ }
  return (
    <div className="panel">
      <header className="p-top">
        <Link href="/admin" className="p-brand">MIKOS <small>pedidos</small></Link>
        <nav>
          <Link href="/admin">Pedidos</Link>
          <Link href="/admin/nuevo">Nuevo</Link>
          {s.role === "admin" && <Link href="/admin/historial">Historial</Link>}
          <Link href="/admin/inventario">Inventario{low > 0 && <span className="nav-badge">{low}</span>}</Link>
          <Link href="/admin/carta">Carta</Link>
          <Link href="/admin/caja">Caja</Link>
          <Link href="/admin/domicilios">Domicilios</Link>
          {s.role === "admin" && <Link href="/admin/compras">Compras</Link>}
          {s.role === "admin" && <Link href="/admin/gastos">Gastos</Link>}
          {s.role === "admin" && <Link href="/admin/clientes">Clientes</Link>}
          {s.role === "admin" && <Link href="/admin/reportes">Reportes</Link>}
          <Link href="/admin/personal">Personal</Link>
          {s.role === "admin" && <Link href="/admin/negocio">Negocio</Link>}
          {s.role === "admin" && <Link href="/admin/empleados">Empleados</Link>}
          {s.role === "admin" && <Link href="/admin/ajustes">Ajustes</Link>}
        </nav>
        <span className="who-am-i">{s.name}</span>
        <LogoutButton />
      </header>
      <main className="p-main">{children}</main>
    </div>
  );
}

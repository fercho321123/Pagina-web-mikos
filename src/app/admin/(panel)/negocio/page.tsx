import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
export const metadata = { title: "MIKOS · Negocio" };

const MODS = [
  { t: "Pedidos", d: "Tablero de cocina, tirilla, seguimiento y pedidos manuales.", href: "/admin", live: true },
  { t: "Inventario", d: "Insumos, recetas, descuento automático por venta, mermas y conteo físico.", href: "/admin/inventario", live: true },
  { t: "Compras y proveedores", d: "Órdenes de compra, historial de precios por proveedor y lista de compras sugerida. Cada compra suma al inventario.", href: "/admin/compras", live: true },
  { t: "Pagos y caja", d: "Efectivo, Nequi, Daviplata y transferencias por pedido; cierre y arqueo de caja diario.", href: "/admin/caja", live: true },
  { t: "Gastos y utilidad", d: "Arriendo, servicios, publicidad y nómina. Utilidad real = ventas − costo de insumos − gastos.", href: "/admin/gastos", live: true },
  { t: "Domicilios", d: "Domiciliarios, zonas, valor por barrio, tiempos de entrega y efectivo por rendir.", href: "/admin/domicilios", live: true },
  { t: "Clientes", d: "Historial por cliente, frecuentes, cupones y recompra por WhatsApp.", href: "/admin/clientes", live: true },
  { t: "Reportes", d: "Más vendidos, horas pico y cancelaciones por motivo.", href: "/admin/reportes", live: true },
  { t: "Personal", d: "Turnos, quién abrió y cerró caja, y permisos por rol.", href: "/admin/personal", live: true },
];

export default async function Page() {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  if (s.role !== "admin") redirect("/admin");
  return (
    <>
      <h1 className="p-h1">Todo el negocio en un solo lugar</h1>
      <div className="modules">
        {MODS.map((m) => {
          const body = (<><h3>{m.t}</h3><p>{m.d}</p><span className="soon">{m.live ? "Activo" : "Próximamente"}</span></>);
          return m.live && m.href ? <Link key={m.t} href={m.href} className="mod live">{body}</Link> : <div key={m.t} className="mod">{body}</div>;
        })}
      </div>
    </>
  );
}

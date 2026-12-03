"use client";
import { useEffect } from "react";

export default function PrintTrigger({ id, auto }: { id: string; auto: boolean }) {
  useEffect(() => {
    const mark = () => { fetch(`/api/admin/orders/${id}/printed`, { method: "POST" }).catch(() => {}); };
    window.addEventListener("afterprint", mark, { once: true });
    if (auto) { const t = setTimeout(() => window.print(), 350); return () => clearTimeout(t); }
  }, [id, auto]);
  return (
    <div className="tk-actions no-print">
      <button className="btn btn-primary" onClick={() => window.print()}>🖨 Imprimir</button>
      <a className="btn" href="/admin">← Volver al panel</a>
    </div>
  );
}

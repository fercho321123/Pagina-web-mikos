
"use client";

import { useCallback, useEffect } from "react";

type PrintMode = "packing" | "kitchen";

export default function PrintTrigger({
  id,
  auto,
  mode,
}: {
  id: string;
  auto: boolean;
  mode: PrintMode;
}) {
  const print = useCallback(() => {
    const afterPrint = () => {
      // El contador general representa las tirillas de empaque.
      if (mode === "packing") {
        fetch(`/api/admin/orders/${id}/printed`, {
          method: "POST",
        }).catch(() => {});
      }
    };

    window.addEventListener("afterprint", afterPrint, {
      once: true,
    });

    window.print();
  }, [id, mode]);

  useEffect(() => {
    if (!auto) return;

    const timer = window.setTimeout(print, 350);

    return () => window.clearTimeout(timer);
  }, [auto, print]);

  return (
    <div className="tk-actions no-print">
      <button
        className="btn btn-primary"
        onClick={print}
      >
        🖨 Imprimir
      </button>

      <a className="btn" href="/admin">
        ← Volver al panel
      </a>
    </div>
  );
}

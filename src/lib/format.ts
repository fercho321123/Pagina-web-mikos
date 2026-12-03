export const TZ = "America/Bogota";

export const STATUS_LABEL: Record<string, string> = {
  NUEVO: "Nuevo",
  CONFIRMADO: "Confirmado",
  EN_PREPARACION: "En cocina",
  LISTO: "Listo",
  DESPACHADO: "En camino",
  ENTREGADO: "Entregado",
  CANCELADO: "Cancelado",
};

export const STATUS_FLOW = ["NUEVO", "CONFIRMADO", "EN_PREPARACION", "LISTO", "DESPACHADO", "ENTREGADO"] as const;

export const money = (n: number | null | undefined) => "$" + (n || 0).toLocaleString("es-CO");

export const fmtTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleTimeString("es-CO", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }) : "";

export const fmtDateTime = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString("es-CO", { timeZone: TZ, day: "2-digit", month: "short", hour: "numeric", minute: "2-digit", hour12: true })
    : "";

export const todayBogota = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ }); // YYYY-MM-DD

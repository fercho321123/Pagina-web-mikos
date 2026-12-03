"use client";
export default function LogoutButton() {
  return (
    <button className="link" onClick={async () => { await fetch("/api/admin/logout", { method: "POST" }); location.href = "/admin/login"; }}>
      Salir
    </button>
  );
}

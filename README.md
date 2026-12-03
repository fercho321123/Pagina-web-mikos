# MIKOS · Carta virtual + panel de pedidos

Carta pública (tu diseño de siempre) **+ base de datos + panel de pedidos** para cocina.

```
Cliente arma pedido ─► POST /api/orders ─► PostgreSQL (Neon) ─► Panel /admin (suena, tarjeta, tirilla)
                              └──────────► se abre WhatsApp con el mensaje (incluye el código MKS-0001)
```

## Qué incluye
- **Pedido guardado ANTES de abrir WhatsApp**: aunque el cliente no pulse "enviar" en WhatsApp, el pedido ya está en el panel.
- **Panel `/admin`** (clave): tablero Nuevos → En cocina → Listos → En camino, tarjeta con cliente, teléfono, dirección, productos, especificaciones, hora, pago y cuánto devolver.
- **Nada se pierde**: alarma sonora repetida cada 15 s y título parpadeante mientras haya pedidos sin atender; aviso rojo si se cae la conexión; bitácora de quién cambió cada estado; los pedidos nunca se borran (solo se cancelan con motivo).
- **Sin duplicados** si el cliente reintenta (token de idempotencia) y **respaldo sin internet**: si el celular del cliente no conecta, WhatsApp sale igual marcado "NO REGISTRADO" y el pedido se reintenta solo.
- **Precios validados en el servidor** con las mismas reglas de `config.js` (nadie puede alterar totales desde el navegador).
- **Tirilla** 80 mm / 58 mm (botón 🖨, reimpresión, o automática al aceptar).
- **Nuevo pedido manual** (llamadas/WhatsApp) con autocompletar de clientes frecuentes.
- **Carta → Disponibilidad**: marca "agotado" y desaparece de la carta del cliente. **Ajustes**: pausar pedidos, domicilio, horario.
- **Historial y ventas** por fecha, búsqueda, bitácora y exportar a Excel (CSV).
- **Seguimiento para el cliente** (`/seguimiento/…`): Recibido → Confirmado → En preparación → En camino → Entregado.
- Aviso opcional por **Telegram** al celular del dueño.

## Dónde cambiar precios y productos
Edita **`public/js/config.js`** (única fuente). Al hacer `git push` se vuelve a desplegar y el servidor usa los mismos precios.

## Despliegue (≈ 20 minutos) — Vercel + Neon
1. **Neon** (neon.tech) → crear proyecto (región São Paulo o US East) → copiar el *connection string* **pooled** (`…-pooler…`).
2. Subir esta carpeta a un repositorio de **GitHub**.
3. **Vercel** (vercel.com) → *Add New Project* → importar el repo → en *Environment Variables* poner:
   - `DATABASE_URL` (la de Neon), `ADMIN_PASSWORD` (clave larga), `SESSION_SECRET` (`openssl rand -base64 48`)
   - opcional `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`.
4. Crear las tablas (una sola vez, desde tu PC): copia `.env.example` a `.env.local`, rellénalo y ejecuta
   `npm install && npm run db:migrate`
5. *Deploy*. La carta queda en `https://tu-proyecto.vercel.app/` y el panel en `/admin`.
6. **Dominio propio**: Vercel → Settings → Domains → añade `mikos.co` (o `pedidos.mikos.co`) y crea en tu proveedor el registro DNS que te indica (A/CNAME). HTTPS automático.
7. Actualiza en `config.js` el número de WhatsApp si cambia.

**Por qué esta combinación:** Vercel y Neon son serverless con respaldo y alta disponibilidad (no hay servidor que "se caiga" ni que mantener). Neon free "duerme" tras 5 min sin uso y despierta en ~1 s; para negocio real el plan de pago (~USD 5–19/mes) evita pausas. Activa en Neon los respaldos (point-in-time restore).

## Uso diario (tablet de cocina)
- Abre `https://tudominio/admin`, entra, toca **🔔 Activar sonido** (el navegador lo exige una vez por sesión).
- Impresión silenciosa: en Chrome/Edge del equipo de caja, abre con el atajo `--kiosk-printing` y deja la tirilla como impresora predeterminada; así el botón 🖨 imprime sin diálogo. En **Ajustes** elige 80 mm o 58 mm.
- Si se agota algo: **Carta** → toca el producto. Si cierras: interruptor **Recibiendo pedidos**.
- Evita marcar agotadas todas las opciones de un grupo (el cliente no podría completar el producto).

## Desarrollo local
```
cp .env.example .env.local    # rellenar
npm install
npm run db:migrate
npm run dev                   # http://localhost:3000  (panel: /admin)
```
Stack: Next.js 16 (App Router) · React 19 · PostgreSQL (`pg`) · sesión JWT con `jose`.

## Seguridad
Clave del panel con cookie HttpOnly firmada, límite de intentos, límite de pedidos por IP, campo trampa anti-bots, validación total en servidor. Cambia `ADMIN_PASSWORD` si alguien se va del equipo.

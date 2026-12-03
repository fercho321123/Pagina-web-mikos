// Crea/actualiza las tablas en la base de datos indicada por DATABASE_URL.  Uso: npm run db:migrate
import "./env.mjs";
import fs from "node:fs";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) { console.error("Falta DATABASE_URL (ponla en .env.local)."); process.exit(1); }
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query(fs.readFileSync("db/schema.sql", "utf8"));
  const { rows } = await client.query("select count(*)::int as n from orders");
  console.log(`✔ Base de datos lista. Pedidos existentes: ${rows[0].n}`);
} finally { await client.end(); }

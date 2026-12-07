import { sql } from "drizzle-orm";
import { db, pool } from "./index.js";
import { users } from "./schema.js";

try {
  const { rows } = await db.execute<{ version: string; postgis_version: string }>(
    sql`select version(), postgis_version()`,
  );
  console.log(`Povezava deluje: ${rows[0].version.split(" on ")[0]}`);
  console.log(`PostGIS: ${rows[0].postgis_version}`);

  const count = await db.$count(users);
  console.log(`Tabela users obstaja, uporabnikov: ${count}`);
} catch (error) {
  console.error("Preizkus ni uspel:", error instanceof Error ? error.message : error);
  console.error("Ali baza teče (docker compose up -d db) in je shema usklajena (npm run db:push)?");
  process.exitCode = 1;
} finally {
  await pool.end();
}

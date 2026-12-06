import { pool } from "./index.js";

try {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis");
} finally {
  await pool.end();
}

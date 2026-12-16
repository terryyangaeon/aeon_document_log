import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const { Client } = pg;

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("DATABASE_URL is not set — skipping migrations.");
    return;
  }

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();

  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
        "id" VARCHAR(36) PRIMARY KEY NOT NULL,
        "checksum" VARCHAR(64) NOT NULL,
        "finished_at" TIMESTAMPTZ,
        "migration_name" VARCHAR(255) NOT NULL,
        "logs" TEXT,
        "rolled_back_at" TIMESTAMPTZ,
        "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "applied_steps_count" INTEGER NOT NULL DEFAULT 0
      );
    `);

    const appliedRes = await client.query(
      `SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`
    );
    const applied = new Set(appliedRes.rows.map((r) => r.migration_name));

    const migrationsDir = path.join(process.cwd(), "prisma", "migrations");
    if (!fs.existsSync(migrationsDir)) {
      console.log("No prisma/migrations directory found.");
      return;
    }

    const dirs = fs
      .readdirSync(migrationsDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();

    for (const dirName of dirs) {
      if (applied.has(dirName)) continue;

      const sqlPath = path.join(migrationsDir, dirName, "migration.sql");
      if (!fs.existsSync(sqlPath)) continue;

      const sql = fs.readFileSync(sqlPath, "utf8");
      const checksum = crypto.createHash("sha256").update(sql).digest("hex");

      console.log(`Applying migration: ${dirName}`);
      try {
        await client.query("BEGIN");
        await client.query(sql);
        await client.query(
          `INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, applied_steps_count)
           VALUES ($1, $2, now(), $3, 1)`,
          [crypto.randomUUID(), checksum, dirName]
        );
        await client.query("COMMIT");
        console.log(`Applied migration: ${dirName}`);
      } catch (err) {
        await client.query("ROLLBACK");
        // 42P07 = duplicate_table, 42701 = duplicate_column, 42710 = duplicate_object
        if (err && (err.code === "42P07" || err.code === "42701" || err.code === "42710")) {
          console.log(`Migration ${dirName} objects already exist — recording as applied.`);
          await client.query(
            `INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, applied_steps_count)
             VALUES ($1, $2, now(), $3, 1)`,
            [crypto.randomUUID(), checksum, dirName]
          );
        } else {
          throw err;
        }
      }
    }

    console.log("Database migrations complete.");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Migration runner error:", err);
  process.exit(1);
});

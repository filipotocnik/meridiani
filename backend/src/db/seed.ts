import { and, inArray, notInArray, sql } from "drizzle-orm";
import { db, pool } from "./index.js";
import { importFeatures } from "./importFeatures.js";
import { features, guessCountries, questions } from "./schema.js";
import { seedGuessCountries } from "./seedGuessCountries.js";
import { seedQuestions } from "./seedQuestions/index.js";
import { polarGuesses } from "./seedQuestions/polar_areas/terms.js";

const guesses = [...seedGuessCountries, ...polarGuesses];

// Ob ponovnem zagonu obstoječa vprašanja posodobi in odstrani tista, ki jih ni več v seznamu
try {
  await db.transaction(async (tx) => {
    const imported = await importFeatures(tx);
    const rows = await tx.select({ id: features.id, key: features.naturalKey }).from(features);
    const ids = new Map(rows.map(({ key, id }) => [key, id]));
    const missing = [...seedQuestions, ...guesses].filter(({ naturalKey }) => !imported.has(naturalKey));
    if (missing.length) {
      throw new Error(`Neznani geografski ključi: ${missing.map(({ id, naturalKey }) => `${id}: ${naturalKey}`).join(", ")}`);
    }
    const link = <T extends { naturalKey: string }>({ naturalKey, ...row }: T) =>
      ({ ...row, featureId: ids.get(naturalKey)! });
    await tx.delete(questions).where(
      notInArray(
        questions.id,
        seedQuestions.map(({ id }) => id),
      ),
    );
    await tx
      .insert(questions)
      .values(seedQuestions.map(link))
      .onConflictDoUpdate({
        target: questions.id,
        set: {
          category: sql`excluded.category`,
          region: sql`excluded.region`,
          prompt: sql`excluded.prompt`,
          fact: sql`excluded.fact`,
          featureId: sql`excluded.feature_id`,
        },
      });

    await tx.delete(guessCountries).where(
      notInArray(
        guessCountries.id,
        guesses.map(({ id }) => id),
      ),
    );
    await tx
      .insert(guessCountries)
      .values(guesses.map(link))
      .onConflictDoUpdate({
        target: guessCountries.id,
        set: {
          name: sql`excluded.name`,
          featureId: sql`excluded.feature_id`,
          aliases: sql`excluded.aliases`,
        },
      });
    await tx.delete(features).where(and(
      inArray(features.source, ["natural_earth", "wikidata", "placeholder", "marine_regions", "school_map", "gmba", "usgs", "pb2002", "smithsonian_gvp", "gurs_rpe", "drsv", "riveratlas"]),
      notInArray(features.naturalKey, [...imported]),
    ));
  });

  const count = await db.$count(questions);
  const guessCount = await db.$count(guessCountries);
  const featureCount = await db.$count(features);
  console.log(`Seed uspešen, geografskih objektov: ${featureCount}, vprašanj: ${count}, pojmov za ugibanje: ${guessCount}`);
} catch (error) {
  console.error("Seed ni uspel:", error instanceof Error ? error.message : error);
  console.error("Ali baza teče (docker compose up -d db) in je shema usklajena (npm run db:push)?");
  process.exitCode = 1;
} finally {
  await pool.end();
}

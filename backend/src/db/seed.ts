import { notInArray, sql } from "drizzle-orm";
import { hasCountryShape } from "../countryShapes.js";
import { db, pool } from "./index.js";
import { importFeatures } from "./importFeatures.js";
import { features, guessCountries, questions } from "./schema.js";
import { seedGuessCountries } from "./seedGuessCountries.js";
import { seedQuestions } from "./seedQuestions/index.js";

// Države brez obrisa bi se pokazale šele kot napaka ob oddaji odgovora, zato seed takrat ne piše v bazo
const missingShapes = [
  ...seedQuestions.flatMap(({ id, country }) =>
    country && !hasCountryShape(country) ? [`vprašanje ${id}: ${country}`] : [],
  ),
  ...seedGuessCountries.flatMap(({ id, mapCountries }) =>
    mapCountries.filter((country) => !hasCountryShape(country)).map((country) => `država za ugibanje ${id}: ${country}`),
  ),
];
if (missingShapes.length) {
  console.error(`Seed ni uspel, teh imen ni v src/data/world.geo.json:\n  ${missingShapes.join("\n  ")}`);
  await pool.end();
  process.exit(1);
}

// Ob ponovnem zagonu obstoječa vprašanja posodobi in odstrani tista, ki jih ni več v seznamu
try {
  await db.transaction(async (tx) => {
    await importFeatures(tx);
    await tx.delete(questions).where(
      notInArray(
        questions.id,
        seedQuestions.map(({ id }) => id),
      ),
    );
    await tx
      .insert(questions)
      .values(seedQuestions)
      .onConflictDoUpdate({
        target: questions.id,
        set: {
          category: sql`excluded.category`,
          region: sql`excluded.region`,
          prompt: sql`excluded.prompt`,
          hint: sql`excluded.hint`,
          fact: sql`excluded.fact`,
          lng: sql`excluded.lng`,
          lat: sql`excluded.lat`,
          country: sql`excluded.country`,
        },
      });

    await tx.delete(guessCountries).where(
      notInArray(
        guessCountries.id,
        seedGuessCountries.map(({ id }) => id),
      ),
    );
    await tx
      .insert(guessCountries)
      .values(seedGuessCountries)
      .onConflictDoUpdate({
        target: guessCountries.id,
        set: {
          name: sql`excluded.name`,
          mapCountries: sql`excluded.map_countries`,
          aliases: sql`excluded.aliases`,
        },
      });
  });

  const count = await db.$count(questions);
  const countryCount = await db.$count(guessCountries);
  const featureCount = await db.$count(features);
  console.log(`Seed uspešen, geografskih objektov: ${featureCount}, vprašanj: ${count}, držav za ugibanje: ${countryCount}`);
} catch (error) {
  console.error("Seed ni uspel:", error instanceof Error ? error.message : error);
  console.error("Ali baza teče (docker compose up -d db) in je shema usklajena (npm run db:push)?");
  process.exitCode = 1;
} finally {
  await pool.end();
}

import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: varchar("email", { length: 255 }).notNull(),
    username: varchar("username", { length: 50 }).notNull(),
    // Nikoli gesla, samo hash (bcrypt ali argon2), ki ga naredi API ob registraciji
    passwordHash: text("password_hash").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  // Unikatnost ne loči velikih in malih črk, da Luka@... in luka@... nista dva računa
  (t) => [
    uniqueIndex("users_email_lower_idx").on(sql`lower(${t.email})`),
    uniqueIndex("users_username_lower_idx").on(sql`lower(${t.username})`),
  ],
);

export const questionCategory = pgEnum("question_category", [
  "capitals",
  "countries",
  "landforms",
  "seas",
  "lakes",
  "rivers",
]);

// Celina, ki ji vprašanje pripada; seed jo nastavi iz mape v src/db/seedQuestions
export const questionRegion = pgEnum("question_region", [
  "europe",
  "asia",
  "africa",
  "north_america",
  "south_america",
  "oceania",
]);

export const featureKind = pgEnum("feature_kind", ["country", "capital", "river", "lake", "landform", "sea"]);

// Drizzle ima vgrajen tip za točke. Za splošno geometrijo pretvorbo GeoJSON opravi PostGIS.
const geometry = customType<{ data: string }>({
  dataType: () => "geometry(Geometry,4326)",
});

export const features = pgTable("features", {
  id: serial("id").primaryKey(),
  kind: featureKind("kind").notNull(),
  naturalKey: text("natural_key").notNull().unique(),
  name: text("name").notNull(),
  geom: geometry("geom").notNull(),
  geomDisplay: geometry("geom_display").notNull(),
  properties: jsonb("properties").$type<Record<string, unknown>>().notNull(),
  source: text("source").notNull(),
}, (t) => [index("features_geom_idx").using("gist", t.geom)]);

export const questions = pgTable("questions", {
  // Brez samodejnega štetja, ker seed določi stalne številke vprašanj
  id: integer("id").primaryKey(),
  category: questionCategory("category").notNull(),
  region: questionRegion("region").notNull(),
  prompt: text("prompt").notNull(),
  hint: text("hint").notNull(),
  fact: text("fact").notNull(),
  // Pravilni odgovor, ki ga API razkrije šele po oddanem odgovoru
  lng: doublePrecision("lng").notNull(),
  lat: doublePrecision("lat").notNull(),
  // Ime (properties.country) v src/data/world.geo.json, nastavljeno samo, ko je odgovor država
  country: text("country"),
});

export const guessCountries = pgTable("guess_countries", {
  // Brez samodejnega štetja, ker seed določi stalne številke držav
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  // Imena v src/data/world.geo.json, nekatere države so tam razdeljene na več delov
  mapCountries: text("map_countries").array().notNull(),
  // Druga sprejeta imena poleg name
  aliases: text("aliases").array().notNull().default(sql`'{}'::text[]`),
});

export const countryGuessGames = pgTable("country_guess_games", {
  id: uuid("id").primaryKey().defaultRandom(),
  // Prazen, ko igra gost
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  // Igra v vadbi se ne shrani na lestvico
  isPractice: boolean("is_practice").notNull().default(false),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  // Nastavljen, dokler je igra začasno ustavljena
  pausedAt: timestamp("paused_at", { withTimezone: true }),
  // Skupen čas prejšnjih pavz, ki se ne šteje v čas igre
  pausedMs: integer("paused_ms").notNull().default(0),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
});

export const countryGuessRoundStatus = pgEnum("country_guess_round_status", ["pending", "correct", "skipped"]);

export const countryGuessRounds = pgTable(
  "country_guess_rounds",
  {
    gameId: uuid("game_id")
      .notNull()
      .references(() => countryGuessGames.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    countryId: integer("country_id")
      .notNull()
      .references(() => guessCountries.id, { onDelete: "cascade" }),
    status: countryGuessRoundStatus("status").notNull().default("pending"),
    // Pravilen ali zadnji napačen odgovor igralca
    lastAnswer: text("last_answer"),
    // Čas igre brez pavz ob koncu runde, prazen, dokler je runda pending
    elapsedMs: integer("elapsed_ms"),
    points: integer("points").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.gameId, t.position] })],
);

// Rezultat končane igre prijavljenega igralca, iz katerega nastane lestvica
export const gameResults = pgTable(
  "game_results",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Id načina iz GAME_MODES na frontendu
    gameModeId: integer("game_mode_id").notNull(),
    points: integer("points").notNull(),
    correctAnswers: integer("correct_answers").notNull(),
    totalQuestions: integer("total_questions").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("game_results_mode_created_idx").on(t.gameModeId, t.createdAt)],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type QuestionRegion = (typeof questionRegion.enumValues)[number];
export type Question = typeof questions.$inferSelect;
export type NewQuestion = typeof questions.$inferInsert;
export type NewGuessCountry = typeof guessCountries.$inferInsert;
export type GameResult = typeof gameResults.$inferSelect;
export type NewGameResult = typeof gameResults.$inferInsert;

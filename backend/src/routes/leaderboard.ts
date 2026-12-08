import { and, asc, desc, eq, gte, max, SQL, sql } from "drizzle-orm";
import { Router } from "express";
import { readUserId } from "../auth.js";
import { db } from "../db/index.js";
import { gameResults, users } from "../db/schema.js";

const LEADERBOARD_SIZE = 10;

export const leaderboardRouter = Router();

// Pogoj za igralce iz razreda prijavljenega uporabnika ali napaka za odgovor
const classFilter = async (authorization: string | undefined): Promise<SQL | { status: number; error: string }> => {
  const userId = readUserId(authorization);
  if (!userId) {
    return { status: 401, error: "Za razredno lestvico je potrebna prijava" };
  }
  const [user] = await db
    .select({ school: users.school, grade: users.grade, classLetter: users.classLetter })
    .from(users)
    .where(eq(users.id, userId));
  if (!user?.school || !user.grade || !user.classLetter) {
    return { status: 400, error: "Uporabnik nima vpisane šole in razreda" };
  }
  // Ime šole primerjamo brez razlike med velikimi in malimi črkami
  return and(
    sql`lower(${users.school}) = lower(${user.school})`,
    eq(users.grade, user.grade),
    eq(users.classLetter, user.classLetter),
  )!;
};

// Najboljši rezultat vsakega igralca v zadnjih 7 dneh, vseh ali samo iz razreda prijavljenega
leaderboardRouter.get("/", async (req, res) => {
  if (!/^\d+$/.test(String(req.query.gameModeId))) {
    res.status(400).json({ error: "Parameter gameModeId mora biti število" });
    return;
  }
  const scope = req.query.scope ?? "all";
  if (scope !== "all" && scope !== "class") {
    res.status(400).json({ error: "Parameter scope mora biti all ali class" });
    return;
  }

  let scopeFilter: SQL | undefined;
  if (scope === "class") {
    const filter = await classFilter(req.headers.authorization);
    if (!(filter instanceof SQL)) {
      res.status(filter.status).json({ error: filter.error });
      return;
    }
    scopeFilter = filter;
  }

  const score = max(gameResults.points);
  const rows = await db
    .select({ name: users.username, score })
    .from(gameResults)
    .innerJoin(users, eq(gameResults.userId, users.id))
    .where(
      and(
        eq(gameResults.gameModeId, Number(req.query.gameModeId)),
        gte(gameResults.createdAt, sql`now() - interval '7 days'`),
        scopeFilter,
      ),
    )
    .groupBy(users.id, users.username)
    // Pri enakih točkah po imenu, da je vrstni red stalen
    .orderBy(desc(score), asc(users.username))
    .limit(LEADERBOARD_SIZE);

  res.json(rows.map((row, index) => ({ name: row.name, score: row.score ?? 0, rank: index + 1 })));
});

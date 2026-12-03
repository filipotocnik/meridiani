import { and, asc, desc, eq, gte, max, sql } from "drizzle-orm";
import { Router } from "express";
import { db } from "../db/index.js";
import { gameResults, users } from "../db/schema.js";

const LEADERBOARD_SIZE = 10;

export const leaderboardRouter = Router();

// Najboljši rezultat vsakega igralca v zadnjih 7 dneh
leaderboardRouter.get("/", async (req, res) => {
  if (!/^\d+$/.test(String(req.query.gameModeId))) {
    res.status(400).json({ error: "Parameter gameModeId mora biti število" });
    return;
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
      ),
    )
    .groupBy(users.id, users.username)
    // Pri enakih točkah po imenu, da je vrstni red stalen
    .orderBy(desc(score), asc(users.username))
    .limit(LEADERBOARD_SIZE);

  res.json(rows.map((row, index) => ({ name: row.name, score: row.score ?? 0, rank: index + 1 })));
});

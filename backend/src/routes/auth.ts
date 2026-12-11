import { eq, sql } from "drizzle-orm";
import { Router } from "express";
import { checkPassword, createToken, hashPassword, requireAuth } from "../auth.js";
import { db } from "../db/index.js";
import { users, type User } from "../db/schema.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[\p{L}\p{N}_.-]{3,50}$/u;
const MAX_EMAIL_LENGTH = 255;
const MIN_PASSWORD_LENGTH = 8;
// Zgornja meja, da zelo dolga gesla ne zasedejo strežnika z računanjem hasha
const MAX_PASSWORD_LENGTH = 128;
const NAME_PATTERN = /^\p{L}[\p{L}\p{M}' -]{0,99}$/u;
const MIN_SCHOOL_LENGTH = 2;
const MAX_SCHOOL_LENGTH = 150;
const GRADES = [1, 2, 3, 4];
const CLASS_LETTER_PATTERN = /^[A-H]$/;

const duplicateErrors: Record<string, string> = {
  users_email_lower_idx: "E-pošta je že v uporabi",
  users_username_lower_idx: "Uporabniško ime je že zasedeno",
};

const normalizeEmail = (email: string) => email.trim().toLowerCase();

// Presledki ne smejo ločiti iste šole na lestvici
const normalizeSchool = (school: string) => school.trim().replace(/\s+/g, " ");

// Hash gesla nikoli ne sme iz API-ja
const publicUser = ({ id, email, username, firstName, lastName, school, grade, classLetter, createdAt }: User) => ({
  id,
  email,
  username,
  firstName,
  lastName,
  school,
  grade,
  classLetter,
  createdAt,
});

type SchoolClass = { school: string; grade: number; classLetter: string };

type Profile = {
  firstName: string;
  lastName: string;
  schoolClass: SchoolClass | null;
};

type Registration = Profile & {
  email: string;
  username: string;
  password: string;
};

const isEmpty = (value: unknown) => value === undefined || value === null || value === "";

// Podatki, ki jih igralec vpiše ob registraciji in jih lahko spremeni v profilu
const parseProfile = (body: Record<string, unknown>): Profile | string => {
  const { firstName, lastName, school, grade, classLetter } = body;
  if (typeof firstName !== "string" || typeof lastName !== "string") {
    return "Telo zahteve mora vsebovati firstName in lastName";
  }
  if (!NAME_PATTERN.test(firstName.trim()) || !NAME_PATTERN.test(lastName.trim())) {
    return "Ime in priimek morata imeti od 1 do 100 znakov in lahko vsebujeta samo črke, presledke, vezaje in opuščaje";
  }

  const profile = { firstName: firstName.trim(), lastName: lastName.trim(), schoolClass: null };
  if (isEmpty(school) && isEmpty(grade) && isEmpty(classLetter)) {
    return profile;
  }
  if (
    typeof school !== "string" ||
    normalizeSchool(school).length < MIN_SCHOOL_LENGTH ||
    normalizeSchool(school).length > MAX_SCHOOL_LENGTH
  ) {
    return `Šola mora imeti od ${MIN_SCHOOL_LENGTH} do ${MAX_SCHOOL_LENGTH} znakov`;
  }
  if (typeof grade !== "number" || !GRADES.includes(grade)) {
    return "Letnik mora biti od 1 do 4";
  }
  if (typeof classLetter !== "string" || !CLASS_LETTER_PATTERN.test(classLetter.toUpperCase())) {
    return "Oddelek mora biti črka od A do H";
  }
  return {
    ...profile,
    schoolClass: { school: normalizeSchool(school), grade, classLetter: classLetter.toUpperCase() },
  };
};

const parseRegistration = (body: Record<string, unknown>): Registration | string => {
  const { email, username, password } = body;
  if (typeof email !== "string" || typeof username !== "string" || typeof password !== "string") {
    return "Telo zahteve mora vsebovati email, username, password, firstName in lastName";
  }
  if (email.trim().length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email.trim())) {
    return "E-pošta ni veljavna";
  }
  if (!USERNAME_PATTERN.test(username.trim())) {
    return "Uporabniško ime mora imeti od 3 do 50 znakov in lahko vsebuje samo črke, številke, pike, vezaje in podčrtaje";
  }
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    return `Geslo mora imeti od ${MIN_PASSWORD_LENGTH} do ${MAX_PASSWORD_LENGTH} znakov`;
  }

  const profile = parseProfile(body);
  return typeof profile === "string" ? profile : { email, username, password, ...profile };
};

export const authRouter = Router();

authRouter.post("/register", async (req, res) => {
  const registration = parseRegistration((req.body ?? {}) as Record<string, unknown>);
  if (typeof registration === "string") {
    res.status(400).json({ error: registration });
    return;
  }
  const { email, username, password, firstName, lastName, schoolClass } = registration;

  try {
    const [user] = await db
      .insert(users)
      .values({
        email: normalizeEmail(email),
        username: username.trim(),
        passwordHash: await hashPassword(password),
        firstName,
        lastName,
        ...schoolClass,
      })
      .returning();

    res.status(201).json({ token: createToken(user.id), user: publicUser(user) });
  } catch (error) {
    // Podvojene račune zanesljivo ujame samo baza, tudi pri hkratnih registracijah
    const { code, constraint } = ((error as Error).cause ?? {}) as { code?: string; constraint?: string };
    if (code === "23505" && constraint && duplicateErrors[constraint]) {
      res.status(409).json({ error: duplicateErrors[constraint] });
      return;
    }
    throw error;
  }
});

authRouter.post("/login", async (req, res) => {
  const { email, password } = (req.body ?? {}) as Record<string, unknown>;
  if (typeof email !== "string" || typeof password !== "string") {
    res.status(400).json({ error: "Telo zahteve mora vsebovati email in password" });
    return;
  }

  const [user] = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${normalizeEmail(email)}`);

  // Isto sporočilo za napačno e-pošto in geslo, da se ne da ugotoviti, kdo ima račun
  const validPassword =
    password.length <= MAX_PASSWORD_LENGTH && (await checkPassword(user?.passwordHash, password));
  if (!user || !validPassword) {
    res.status(401).json({ error: "Napačna e-pošta ali geslo" });
    return;
  }

  res.json({ token: createToken(user.id), user: publicUser(user) });
});

authRouter.get("/me", requireAuth, async (_req, res) => {
  const [user] = await db.select().from(users).where(eq(users.id, res.locals.userId));
  if (!user) {
    res.status(401).json({ error: "Prijava je potrebna" });
    return;
  }

  res.json({ user: publicUser(user) });
});

authRouter.patch("/me", requireAuth, async (req, res) => {
  const profile = parseProfile((req.body ?? {}) as Record<string, unknown>);
  if (typeof profile === "string") {
    res.status(400).json({ error: profile });
    return;
  }
  const { firstName, lastName, schoolClass } = profile;

  const [user] = await db
    .update(users)
    .set({
      firstName,
      lastName,
      // Prazna šola izbriše tudi letnik in oddelek
      school: schoolClass?.school ?? null,
      grade: schoolClass?.grade ?? null,
      classLetter: schoolClass?.classLetter ?? null,
    })
    .where(eq(users.id, res.locals.userId))
    .returning();
  if (!user) {
    res.status(401).json({ error: "Prijava je potrebna" });
    return;
  }

  res.json({ user: publicUser(user) });
});

// Preveri geslo prijavljenega uporabnika pred občutljivo spremembo
const checkCurrentPassword = async (userId: string, password: unknown) => {
  if (typeof password !== "string" || password.length > MAX_PASSWORD_LENGTH) {
    return false;
  }
  const [user] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, userId));
  return Boolean(user) && (await checkPassword(user.passwordHash, password));
};

authRouter.put("/me/password", requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = (req.body ?? {}) as Record<string, unknown>;
  if (typeof newPassword !== "string") {
    res.status(400).json({ error: "Telo zahteve mora vsebovati currentPassword in newPassword" });
    return;
  }
  if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > MAX_PASSWORD_LENGTH) {
    res.status(400).json({ error: `Geslo mora imeti od ${MIN_PASSWORD_LENGTH} do ${MAX_PASSWORD_LENGTH} znakov` });
    return;
  }
  if (!(await checkCurrentPassword(res.locals.userId, currentPassword))) {
    res.status(403).json({ error: "Trenutno geslo ni pravilno" });
    return;
  }

  await db
    .update(users)
    .set({ passwordHash: await hashPassword(newPassword) })
    .where(eq(users.id, res.locals.userId));
  res.status(204).end();
});

// Z računom se izbrišejo tudi vsi rezultati in igre
authRouter.delete("/me", requireAuth, async (req, res) => {
  const { password } = (req.body ?? {}) as Record<string, unknown>;
  if (!(await checkCurrentPassword(res.locals.userId, password))) {
    res.status(403).json({ error: "Geslo ni pravilno" });
    return;
  }

  await db.delete(users).where(eq(users.id, res.locals.userId));
  res.status(204).end();
});

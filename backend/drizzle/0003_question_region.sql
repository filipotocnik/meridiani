CREATE TYPE "public"."question_region" AS ENUM('europe', 'asia', 'africa', 'north_america', 'south_america', 'oceania');--> statement-breakpoint
-- Obstoječa vprašanja so vsa evropska; privzeto vrednost odstranimo takoj, da mora seed regijo vedno podati
ALTER TABLE "questions" ADD COLUMN "region" "question_region" DEFAULT 'europe' NOT NULL;--> statement-breakpoint
ALTER TABLE "questions" ALTER COLUMN "region" DROP DEFAULT;

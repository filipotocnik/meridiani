ALTER TABLE "country_guess_games" ADD COLUMN "user_id" uuid;--> statement-breakpoint
ALTER TABLE "country_guess_games" ADD COLUMN "is_practice" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "country_guess_rounds" ADD COLUMN "elapsed_ms" integer;--> statement-breakpoint
ALTER TABLE "country_guess_rounds" ADD COLUMN "points" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "country_guess_games" ADD CONSTRAINT "country_guess_games_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
CREATE TABLE "manor_game_counts" (
	"kind" text NOT NULL,
	"key" text DEFAULT '' NOT NULL,
	"day" date NOT NULL,
	"total" integer DEFAULT 0 NOT NULL,
	"firsts" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "manor_game_counts_kind_key_day_unique" ON "manor_game_counts" USING btree ("kind","key","day");
-- Challenges: one map (seed, numbers and rules) many players try, with its own board, until it ends. 'daily' is
-- everyone's map of the day (UTC); 'duel' is a player's finished run handed to friends (/c/<id>).
CREATE TABLE "challenges" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "day" DATE,
    "seed" INTEGER NOT NULL,
    "tune_id" INTEGER NOT NULL,
    "sim" TEXT NOT NULL,
    "created_by" TEXT,
    "ends_at" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "challenges_pkey" PRIMARY KEY ("id")
);
-- one daily per day and rules version: a release that changes the rules mid-day starts a fresh one
CREATE UNIQUE INDEX "challenges_day_sim_key" ON "challenges"("day", "sim");
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_tune_id_fkey" FOREIGN KEY ("tune_id") REFERENCES "tunes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "runs" ADD COLUMN "challenge_id" TEXT;
ALTER TABLE "runs" ADD CONSTRAINT "runs_challenge_id_fkey" FOREIGN KEY ("challenge_id") REFERENCES "challenges"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "runs_challenge_id_idx" ON "runs"("challenge_id");

alter table challenges add constraint challenges_kind_check check ((kind = 'daily') = (day is not null) and kind in ('daily', 'duel'));
alter table challenges add constraint challenges_seed_check check (seed > 0);

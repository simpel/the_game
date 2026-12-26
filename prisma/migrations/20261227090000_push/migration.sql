-- Phones that asked to be told things (online/devices.ts), and who has been told they were passed (server/notify.ts).
CREATE TABLE "devices" (
    "token" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "season" BOOLEAN NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "tz" TEXT NOT NULL,
    "season_told" INTEGER NOT NULL DEFAULT 0,
    "seen_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "devices_pkey" PRIMARY KEY ("token")
);
CREATE INDEX "devices_user_id_idx" ON "devices"("user_id");
ALTER TABLE "devices" ADD CONSTRAINT "devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
alter table devices add constraint devices_platform_check check (platform in ('ios', 'android'));

CREATE TABLE "passed_told" (
    "user_id" TEXT NOT NULL,
    "challenge_id" TEXT NOT NULL,
    "at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "passed_told_pkey" PRIMARY KEY ("user_id","challenge_id")
);
ALTER TABLE "passed_told" ADD CONSTRAINT "passed_told_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "passed_told" ADD CONSTRAINT "passed_told_challenge_id_fkey" FOREIGN KEY ("challenge_id") REFERENCES "challenges"("id") ON DELETE CASCADE ON UPDATE CASCADE;

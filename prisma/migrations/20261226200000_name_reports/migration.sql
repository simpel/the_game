-- Names players report (online/reports.ts). A reset name stays here: nobody can take it again.
CREATE TABLE "name_reports" (
    "id" BIGSERIAL NOT NULL,
    "profile_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "reported_by" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verdict" TEXT,

    CONSTRAINT "name_reports_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "name_reports_profile_id_idx" ON "name_reports"("profile_id");
CREATE INDEX "name_reports_reported_by_idx" ON "name_reports"("reported_by");
ALTER TABLE "name_reports" ADD CONSTRAINT "name_reports_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "name_reports" ADD CONSTRAINT "name_reports_reported_by_fkey" FOREIGN KEY ("reported_by") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
alter table name_reports add constraint name_reports_verdict_check check (verdict in ('kept', 'reset'));
create index name_reports_open_idx on name_reports (created_at) where verdict is null;
create index name_reports_reset_idx on name_reports (lower(name)) where verdict = 'reset';

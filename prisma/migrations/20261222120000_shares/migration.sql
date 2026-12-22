-- Shared runs: a short public link per run (/r/<id>) and the picture its preview shows.
CREATE TABLE "shares" (
    "id" TEXT NOT NULL,
    "run_id" BIGINT NOT NULL,
    "image" BYTEA NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shares_pkey" PRIMARY KEY ("id")
);

-- one link per run
CREATE UNIQUE INDEX "shares_run_id_key" ON "shares"("run_id");

ALTER TABLE "shares" ADD CONSTRAINT "shares_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

alter table shares add constraint shares_image_check check (octet_length(image) <= 400000);

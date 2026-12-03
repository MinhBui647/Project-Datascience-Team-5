-- EPL Clean Storage v3 (PostgreSQL 14+ / CockroachDB).
-- Generic storage: any tabular dataset with any columns, no schema change needed.
-- Additive only: creates schema "clean", never touches schema "raw".

CREATE SCHEMA IF NOT EXISTS clean;

-- One row per publish.
CREATE TABLE IF NOT EXISTS clean.builds (
    build_id        TEXT PRIMARY KEY,
    published_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    published_by    TEXT NOT NULL DEFAULT current_user,
    is_published    BOOLEAN NOT NULL DEFAULT TRUE,
    note            TEXT,
    raw_snapshot_id BIGINT,
    qa_report       JSONB,
    source_manifest JSONB
);

-- One row per dataset stored by a publish.
CREATE TABLE IF NOT EXISTS clean.datasets (
    build_id       TEXT NOT NULL REFERENCES clean.builds (build_id),
    dataset        TEXT NOT NULL,
    source_file    TEXT NOT NULL,
    column_list    JSONB NOT NULL,   -- [{"name": ..., "type": ...}] in file order
    key_columns    JSONB,            -- declared unique key, if any
    row_count      BIGINT NOT NULL,
    content_sha256 TEXT NOT NULL,
    PRIMARY KEY (build_id, dataset)
);

-- One row per data row. Values are the text of the source file, missing is null.
CREATE TABLE IF NOT EXISTS clean.records (
    build_id TEXT NOT NULL,
    dataset  TEXT NOT NULL,
    row_no   BIGINT NOT NULL,
    data     JSONB NOT NULL,
    PRIMARY KEY (build_id, dataset, row_no),
    FOREIGN KEY (build_id, dataset) REFERENCES clean.datasets (build_id, dataset)
);

-- Newest published version of every dataset (each dataset is versioned on its own).
CREATE OR REPLACE VIEW clean.latest_datasets AS
SELECT DISTINCT ON (d.dataset)
       d.dataset, d.build_id, d.source_file, d.column_list, d.key_columns, d.row_count,
       d.content_sha256, b.published_at, b.published_by, b.raw_snapshot_id
FROM clean.datasets d
JOIN clean.builds b ON b.build_id = d.build_id
WHERE b.is_published
ORDER BY d.dataset, b.published_at DESC, d.build_id DESC;

CREATE OR REPLACE VIEW clean.latest_records AS
SELECT r.dataset, r.build_id, r.row_no, r.data
FROM clean.records r
JOIN clean.latest_datasets l ON l.build_id = r.build_id AND l.dataset = r.dataset;

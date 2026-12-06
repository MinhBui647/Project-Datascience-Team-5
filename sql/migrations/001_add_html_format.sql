-- Allow WhoScored HTML pages in an EXISTING epl_raw_storage_v2 database.
-- Only widens two CHECK constraints; no row is changed. New databases already
-- get this from sql/schema/raw_schema_v2.sql.
BEGIN;
ALTER TABLE raw.raw_files DROP CONSTRAINT ck_file_format;
ALTER TABLE raw.raw_files ADD CONSTRAINT ck_file_format
    CHECK (file_format IN ('csv','csv.gz','json','tar.gz','html'));
ALTER TABLE raw.raw_records DROP CONSTRAINT ck_record_kind;
ALTER TABLE raw.raw_records ADD CONSTRAINT ck_record_kind
    CHECK (record_kind IN ('csv_row','json_item','json_object','json_scalar','tar_json','html_document'));
COMMIT;

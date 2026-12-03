-- Accounts for schema "clean". Run once as an admin, after publish_clean.py --init.
-- Replace both passwords before running. Never commit real passwords.
-- Create the users with SQL: users created in the CockroachDB Cloud console get the admin role.

CREATE USER epl_clean_writer WITH PASSWORD 'CHANGE_ME_WRITER';
CREATE USER epl_clean_reader WITH PASSWORD 'CHANGE_ME_READER';

GRANT CONNECT ON DATABASE epl_raw_storage_v2 TO epl_clean_writer, epl_clean_reader;
GRANT USAGE ON SCHEMA clean TO epl_clean_writer, epl_clean_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA clean TO epl_clean_writer, epl_clean_reader;

-- Writer: publish new builds, withdraw / restore them. No change or delete of stored data.
GRANT INSERT ON TABLE clean.builds, clean.datasets, clean.records TO epl_clean_writer;
GRANT UPDATE ON TABLE clean.builds TO epl_clean_writer;

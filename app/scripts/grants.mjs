import pg from 'pg'

const ca = process.env.DATABASE_CA
const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    ssl: ca ? { ca } : undefined,
})
await client.connect()
await client.query(`
    DO $$ BEGIN
        IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'myvc_reader') THEN
            GRANT USAGE ON SCHEMA public, drizzle TO myvc_reader;
            GRANT SELECT ON ALL TABLES IN SCHEMA public, drizzle TO myvc_reader;
            ALTER DEFAULT PRIVILEGES IN SCHEMA public, drizzle GRANT SELECT ON TABLES TO myvc_reader;
        END IF;
    END $$
`)
await client.end()

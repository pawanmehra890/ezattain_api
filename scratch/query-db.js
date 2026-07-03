const { Client } = require('pg');
require('dotenv').config();

async function run() {
  const client = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    user: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD || 'apple',
    database: process.env.DB_NAME || 'ezattain',
  });

  try {
    await client.connect();
    console.log('Connected to PostgreSQL successfully.');

    const res = await client.query(
      "SELECT oid, relname, relkind FROM pg_class WHERE relname ILIKE '%151be8e%'"
    );
    console.log('Class find result:', res.rows);

    const res2 = await client.query(
      "SELECT schemaname, tablename, indexname FROM pg_indexes WHERE tablename = 'night_roster_employee_selections'"
    );
    console.log('night_roster_employee_selections indexes:', res2.rows);

  } catch (err) {
    console.error('Error running query:', err);
  } finally {
    await client.end();
  }
}

run();

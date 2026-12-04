import { Pool } from 'pg';
import { createPgConfig } from '@electric-sql/pglite/node-postgres';
import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';

const pool = new Pool(createPgConfig('memory://'));
const auth = betterAuth({
  baseURL: 'http://localhost:3000',
  secret: 'probe-secret-0123456789abcdef0123456789',
  database: pool,
  emailAndPassword: { enabled: true },
  user: {
    additionalFields: {
      role: { type: 'string', required: true, defaultValue: 'student', input: true }
    }
  }
});

const { runMigrations } = await getMigrations(auth.options);
await runMigrations();
console.log('migrations ran');
const tables = await pool.query("select table_name, column_name, data_type from information_schema.columns where table_schema='public' order by table_name, ordinal_position");
for (const row of tables.rows) console.log(row.table_name, '|', row.column_name, '|', row.data_type);
const res = await auth.api.signUpEmail({ body: { email: 'a@b.com', password: 'password123', name: 'A', role: 'instructor' } });
console.log('signed up', res.user);
const session = await auth.api.getSession({ headers: new Headers({ cookie: '' }) });
console.log('session', session);
await pool.end();

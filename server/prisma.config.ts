import 'dotenv/config';

import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // env() would throw when DATABASE_URL is unset, but `prisma generate` (CI build) does not need it
  datasource: { url: process.env.DATABASE_URL },
});

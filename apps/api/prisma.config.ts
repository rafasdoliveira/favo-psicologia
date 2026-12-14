import { defineConfig } from 'prisma/config'

try {
  process.loadEnvFile()
} catch {
  // No .env in CI: DATABASE_URL comes from the environment
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // prisma generate runs without a database (postinstall, CI); only migrate needs the URL
  ...(process.env.DATABASE_URL ? { datasource: { url: process.env.DATABASE_URL } } : {}),
})

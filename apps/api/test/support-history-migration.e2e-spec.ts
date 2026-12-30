import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { Client } from 'pg'

const MIGRATIONS = join(__dirname, '../prisma/migrations')
const TESTED = '20261230230811_follow_support_tickets_as_a_history'
const USER = '00000000-0000-4000-8000-0000000000a1'
const ACCOUNT = '00000000-0000-4000-8000-0000000000b1'
const ticketId = (last: number) => `00000000-0000-4000-8000-00000000000${last}`

const sqlOf = (name: string) => readFileSync(join(MIGRATIONS, name, 'migration.sql'), 'utf8')

// SPEC-024 · The tickets that existed before the history (needs the database from docker-compose.yml)
describe('migration of the support tickets to a history', () => {
  let db: Client

  // In a schema of its own, inside a transaction that is never committed: nothing is left in the database
  beforeAll(async () => {
    db = new Client({ connectionString: process.env.DATABASE_URL })
    await db.connect()
    await db.query('BEGIN; CREATE SCHEMA before_history; SET LOCAL search_path TO before_history')
    const names = readdirSync(MIGRATIONS).filter((name) => statSync(join(MIGRATIONS, name)).isDirectory()).sort()
    for (const name of names.slice(0, names.indexOf(TESTED))) await db.query(sqlOf(name))
  }, 30_000)

  afterAll(async () => {
    await db.query('ROLLBACK')
    await db.end()
  })

  it('AC-25 · numbers them in the order they were opened, and says who closed and since when each one waits', async () => {
    // Arrange
    await db.query(`INSERT INTO users (id, name, email, crp, crp_key, password_hash, terms_accepted_at, terms_version, updated_at)
      VALUES ('${USER}', 'Pessoa Teste', 'pessoa@example.com', '06/123456', '06/123456', 'x', now(), '2026-12-01', now())`)
    await db.query(`INSERT INTO accounts (id, name, search_key, updated_at) VALUES ('${ACCOUNT}', 'Conta Teste', 'conta teste', now())`)
    // Not in the order they were opened
    for (const [id, subject, status, opened, last] of [
      [ticketId(1), 'Impressão  da Ação', 'closed', '2026-12-02', '2026-12-05'],
      [ticketId(2), 'Agenda', 'open', '2026-12-01', '2026-12-01'],
      [ticketId(3), 'Senha', 'answered', '2026-12-03', '2026-12-04'],
    ]) {
      await db.query(
        'INSERT INTO support_tickets (id, account_id, user_id, subject, status, created_at, last_message_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [id, ACCOUNT, USER, subject, status, opened, last],
      )
    }

    // Act
    await db.query(sqlOf(TESTED))

    // Assert
    const { rows } = await db.query(`SELECT id, number, search_key, closed_by, closed_at, last_activity_at = last_message_at AS active_at_last,
      waiting_since = last_message_at AS waits_since_last, nextval('support_tickets_number_seq')::int - number AS ahead FROM support_tickets ORDER BY number`)
    const same = { closed_at: null, active_at_last: true, waits_since_last: true }
    expect(rows).toEqual([
      { ...same, id: ticketId(2), number: 1001, search_key: 'agenda', closed_by: null, ahead: 3 },
      { ...same, id: ticketId(1), number: 1002, search_key: 'impressao da acao', closed_by: 'platform', ahead: 3 },
      { ...same, id: ticketId(3), number: 1003, search_key: 'senha', closed_by: null, ahead: 3 },
    ])
  })
})

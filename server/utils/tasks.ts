import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

export const taskStatuses = ['todo', 'in_progress', 'on_hold', 'done'] as const
export type TaskStatus = (typeof taskStatuses)[number]

export interface Task {
  id: string
  title: string
  description: string | null
  jiraKey: string | null
  link: string | null
  sprint: string
  status: TaskStatus
  position: number
  createdAt: string
  updatedAt: string
}

let database: Database.Database | undefined

export function useTasksDatabase() {
  if (database) return database
  const path = resolve(process.env.DATABASE_PATH || './data/taken.db')
  mkdirSync(dirname(path), { recursive: true })
  database = new Database(path)
  database.pragma('journal_mode = WAL')
  database.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      jira_key TEXT,
      link TEXT,
      sprint TEXT NOT NULL DEFAULT '26-16',
      status TEXT NOT NULL DEFAULT 'todo' CHECK(status IN ('todo', 'in_progress', 'on_hold', 'done')),
      position INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_tasks_status_position ON tasks(status, position);
  `)

  const columns = database.prepare('PRAGMA table_info(tasks)').all() as { name: string }[]
  if (!columns.some(column => column.name === 'sprint')) database.exec("ALTER TABLE tasks ADD COLUMN sprint TEXT NOT NULL DEFAULT '26-16'")
  if (!columns.some(column => column.name === 'link')) database.exec('ALTER TABLE tasks ADD COLUMN link TEXT')
  return database
}

export function isTaskStatus(value: unknown): value is TaskStatus {
  return typeof value === 'string' && taskStatuses.includes(value as TaskStatus)
}

export function mapTask(row: Record<string, unknown>): Task {
  return {
    id: String(row.id),
    title: String(row.title),
    description: row.description ? String(row.description) : null,
    jiraKey: row.jira_key ? String(row.jira_key) : null,
    link: row.link ? String(row.link) : null,
    sprint: String(row.sprint || '26-16'),
    status: row.status as TaskStatus,
    position: Number(row.position),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  }
}

export function normaliseLink(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const link = new URL(value.trim())
    return ['http:', 'https:'].includes(link.protocol) ? link.href : null
  } catch {
    return null
  }
}

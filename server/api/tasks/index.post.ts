import { createError, readBody } from 'h3'
import { mapTask, useTasksDatabase } from '../../utils/tasks'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ title?: unknown, description?: unknown, jiraKey?: unknown, sprint?: unknown }>(event)
  const title = typeof body?.title === 'string' ? body.title.trim() : ''
  if (!title) throw createError({ statusCode: 400, statusMessage: 'Een titel is verplicht.' })

  const db = useTasksDatabase()
  const id = crypto.randomUUID()
  const description = typeof body.description === 'string' ? body.description.trim() || null : null
  const jiraKey = typeof body.jiraKey === 'string' ? body.jiraKey.trim().toUpperCase() || null : null
  const sprint = typeof body.sprint === 'string' && /^26-(1[6-9]|2[0-9]|30)$/.test(body.sprint) ? body.sprint : '26-16'
  const position = (db.prepare("SELECT COALESCE(MAX(position), -1) + 1 AS position FROM tasks WHERE status = 'todo'").get() as { position: number }).position
  db.prepare('INSERT INTO tasks (id, title, description, jira_key, sprint, status, position) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(id, title, description, jiraKey, sprint, 'todo', position)
  return mapTask(db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as Record<string, unknown>)
})

import { createError, readBody } from 'h3'
import { isTaskStatus, mapTask, normaliseLink, type TaskStatus, useTasksDatabase } from '../../utils/tasks'

export default defineEventHandler(async (event) => {
  const body = await readBody<{ title?: unknown, description?: unknown, jiraKey?: unknown, link?: unknown, sprint?: unknown, status?: unknown }>(event)
  const title = typeof body?.title === 'string' ? body.title.trim() : ''
  if (!title) throw createError({ statusCode: 400, statusMessage: 'Een titel is verplicht.' })

  const db = useTasksDatabase()
  const id = crypto.randomUUID()
  const description = typeof body.description === 'string' ? body.description.trim() || null : null
  const jiraKey = typeof body.jiraKey === 'string' ? body.jiraKey.trim().toUpperCase() || null : null
  const link = normaliseLink(body.link)
  if (body.link !== undefined && body.link !== '' && !link) throw createError({ statusCode: 400, statusMessage: 'Vul een geldige http(s)-link in.' })
  const sprint = typeof body.sprint === 'string' && /^26-(1[6-9]|2[0-9]|30)$/.test(body.sprint) ? body.sprint : '26-16'
  if (body.status !== undefined && !isTaskStatus(body.status)) throw createError({ statusCode: 400, statusMessage: 'Ongeldige status.' })
  const status = (body.status as TaskStatus | undefined) || 'todo'
  const position = (db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS position FROM tasks WHERE status = ?').get(status) as { position: number }).position
  db.prepare('INSERT INTO tasks (id, title, description, jira_key, link, sprint, status, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, title, description, jiraKey, link, sprint, status, position)
  return mapTask(db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as Record<string, unknown>)
})

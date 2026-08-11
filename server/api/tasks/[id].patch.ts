import { createError, getRouterParam, readBody } from 'h3'
import { isTaskStatus, mapTask, type TaskStatus, useTasksDatabase } from '../../utils/tasks'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const body = await readBody<{ title?: unknown, description?: unknown, jiraKey?: unknown, status?: unknown }>(event)
  const db = useTasksDatabase()
  const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as Record<string, unknown> | undefined
  if (!existing) throw createError({ statusCode: 404, statusMessage: 'Taak niet gevonden.' })
  if (body.status !== undefined && !isTaskStatus(body.status)) throw createError({ statusCode: 400, statusMessage: 'Ongeldige status.' })

  const title = typeof body.title === 'string' ? body.title.trim() : String(existing.title)
  if (!title) throw createError({ statusCode: 400, statusMessage: 'Een titel is verplicht.' })
  const status = (body.status as TaskStatus | undefined) || (existing.status as TaskStatus)
  const changedColumn = status !== existing.status
  const position = changedColumn
    ? (db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS position FROM tasks WHERE status = ?').get(status) as { position: number }).position
    : Number(existing.position)
  const description = typeof body.description === 'string' ? body.description.trim() || null : existing.description
  const jiraKey = typeof body.jiraKey === 'string' ? body.jiraKey.trim().toUpperCase() || null : existing.jira_key
  db.prepare('UPDATE tasks SET title = ?, description = ?, jira_key = ?, status = ?, position = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(title, description, jiraKey, status, position, id)
  return mapTask(db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as Record<string, unknown>)
})

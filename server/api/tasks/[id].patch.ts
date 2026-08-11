import { createError, getRouterParam, readBody } from 'h3'
import { isTaskStatus, mapTask, normaliseLink, type TaskStatus, useTasksDatabase } from '../../utils/tasks'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const body = await readBody<{ title?: unknown, description?: unknown, jiraKey?: unknown, link?: unknown, sprint?: unknown, status?: unknown }>(event)
  const db = useTasksDatabase()
  const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as Record<string, unknown> | undefined
  if (!existing) throw createError({ statusCode: 404, statusMessage: 'Taak niet gevonden.' })
  if (body.status !== undefined && !isTaskStatus(body.status)) throw createError({ statusCode: 400, statusMessage: 'Ongeldige status.' })
  if (body.sprint !== undefined && (typeof body.sprint !== 'string' || !/^26-(1[6-9]|2[0-9]|30)$/.test(body.sprint))) {
    throw createError({ statusCode: 400, statusMessage: 'Ongeldige sprint.' })
  }
  if (body.link !== undefined && body.link !== '' && !normaliseLink(body.link)) {
    throw createError({ statusCode: 400, statusMessage: 'Vul een geldige http(s)-link in.' })
  }

  const title = typeof body.title === 'string' ? body.title.trim() : String(existing.title)
  if (!title) throw createError({ statusCode: 400, statusMessage: 'Een titel is verplicht.' })
  const status = (body.status as TaskStatus | undefined) || (existing.status as TaskStatus)
  const changedColumn = status !== existing.status
  const position = changedColumn
    ? (db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS position FROM tasks WHERE status = ?').get(status) as { position: number }).position
    : Number(existing.position)
  const description = typeof body.description === 'string' ? body.description.trim() || null : existing.description
  const jiraKey = typeof body.jiraKey === 'string' ? body.jiraKey.trim().toUpperCase() || null : existing.jira_key
  const link = body.link !== undefined ? normaliseLink(body.link) : existing.link
  const sprint = typeof body.sprint === 'string' ? body.sprint : String(existing.sprint || '26-16')
  db.prepare('UPDATE tasks SET title = ?, description = ?, jira_key = ?, link = ?, sprint = ?, status = ?, position = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(title, description, jiraKey, link, sprint, status, position, id)
  return mapTask(db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as Record<string, unknown>)
})

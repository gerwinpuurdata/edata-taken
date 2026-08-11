import { createError, getQuery } from 'h3'
import { mapTask, useTasksDatabase } from '../../utils/tasks'

export default defineEventHandler((event) => {
  const sprint = getQuery(event).s
  if (sprint !== undefined && (typeof sprint !== 'string' || !/^26-(1[6-9]|2[0-9]|30)$/.test(sprint))) {
    throw createError({ statusCode: 400, statusMessage: 'Ongeldige sprint.' })
  }

  const database = useTasksDatabase()
  const statement = database.prepare(`
    SELECT * FROM tasks
    ${sprint ? 'WHERE sprint = ?' : ''}
    ORDER BY CASE status WHEN 'todo' THEN 1 WHEN 'in_progress' THEN 2 WHEN 'on_hold' THEN 3 ELSE 4 END,
      position ASC, created_at DESC
  `)
  const rows = (sprint ? statement.all(sprint) : statement.all()) as Record<string, unknown>[]
  return rows.map(mapTask)
})

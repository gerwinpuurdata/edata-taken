import { createError, getRouterParam } from 'h3'
import { useTasksDatabase } from '../../utils/tasks'

export default defineEventHandler((event) => {
  const result = useTasksDatabase().prepare('DELETE FROM tasks WHERE id = ?').run(getRouterParam(event, 'id'))
  if (!result.changes) throw createError({ statusCode: 404, statusMessage: 'Taak niet gevonden.' })
  return { success: true }
})

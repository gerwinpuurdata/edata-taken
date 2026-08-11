import { mapTask, useTasksDatabase } from '../../utils/tasks'

export default defineEventHandler(() => {
  const rows = useTasksDatabase().prepare(`
    SELECT * FROM tasks
    ORDER BY CASE status WHEN 'todo' THEN 1 WHEN 'in_progress' THEN 2 WHEN 'on_hold' THEN 3 ELSE 4 END,
      position ASC, created_at DESC
  `).all() as Record<string, unknown>[]
  return rows.map(mapTask)
})

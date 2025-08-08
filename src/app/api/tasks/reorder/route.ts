import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'

export async function PATCH(request: Request) {
  const { userId } = await auth()

  if (!userId) {
    return new NextResponse('Unauthorized', { status: 401 })
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  try {
    const body = await request.json()
    const { taskUpdates } = body

    // Validate request format
    if (!taskUpdates || !Array.isArray(taskUpdates)) {
      return NextResponse.json({
        error: 'Invalid request format',
        expected: {
          taskUpdates: [
            { id: 'task-id', display_order: 1 },
            { id: 'task-id-2', display_order: 2 }
          ]
        }
      }, { status: 400 })
    }

    // Validate each task update
    for (const update of taskUpdates) {
      if (!update.id || typeof update.display_order !== 'number') {
        return NextResponse.json({
          error: 'Each task update must have id (string) and display_order (number)',
          received: update
        }, { status: 400 })
      }
    }

    // Extract all task IDs for validation
    const taskIds = taskUpdates.map(update => update.id)

    // Verify all tasks exist and belong to the current user
    const { data: existingTasks, error: fetchError } = await supabase
      .from('tasks')
      .select('id, title')
      .eq('user_id', userId)
      .in('id', taskIds)

    if (fetchError) {
      console.error('Error fetching tasks for validation:', fetchError)
      return new NextResponse('Failed to validate tasks', { status: 500 })
    }

    // Check if all requested tasks were found
    const foundTaskIds = existingTasks?.map(task => task.id) || []
    const missingTaskIds = taskIds.filter(id => !foundTaskIds.includes(id))

    if (missingTaskIds.length > 0) {
      return NextResponse.json({
        error: 'Some tasks not found or do not belong to user',
        missingTaskIds,
        foundTasks: existingTasks?.length || 0,
        requestedTasks: taskIds.length
      }, { status: 404 })
    }

    // Perform bulk update using Supabase's upsert functionality
    const updatePromises = taskUpdates.map(async (update) => {
      const { error } = await supabase
        .from('tasks')
        .update({ display_order: update.display_order })
        .eq('id', update.id)
        .eq('user_id', userId)

      if (error) {
        throw new Error(`Failed to update task ${update.id}: ${error.message}`)
      }

      return { id: update.id, display_order: update.display_order }
    })

    // Execute all updates
    const results = await Promise.all(updatePromises)

    // Fetch updated tasks to return current state
    const { data: updatedTasks, error: refetchError } = await supabase
      .from('tasks')
      .select('id, title, display_order')
      .eq('user_id', userId)
      .in('id', taskIds)
      .order('display_order', { ascending: true })

    if (refetchError) {
      console.error('Error refetching updated tasks:', refetchError)
      // Still return success since updates worked
    }

    return NextResponse.json({
      message: 'Tasks reordered successfully',
      updatedCount: results.length,
      updates: results,
      updatedTasks: updatedTasks || [],
      note: 'Tasks have been reordered according to new display_order values'
    })

  } catch (error) {
    console.error('[TASKS_REORDER]', error)
    
    if (error instanceof Error && error.message.includes('Failed to update task')) {
      return NextResponse.json({
        error: 'Bulk update failed',
        details: error.message
      }, { status: 500 })
    }

    return new NextResponse('Internal Server Error', { status: 500 })
  }
}

// Also support POST for convenience (some clients prefer POST for bulk operations)
export async function POST(request: Request) {
  return PATCH(request)
} 
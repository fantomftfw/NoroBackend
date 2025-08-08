import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ taskId: string }> }
) {
  const { userId } = await auth()

  if (!userId) {
    return new NextResponse('Unauthorized', { status: 401 })
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  try {
    const { taskId } = await params
    const body = await request.json()
    const {
      title,
      task_type,
      due_date,
      estimated_time,
      reminder_date,
      tag,
      notes,
      is_completed,
      is_archived,
      subtasks
    } = body

    // Validate task_type if provided
    if (task_type && !['anyday', 'scheduled', 'anytime'].includes(task_type)) {
      return new NextResponse('Invalid task_type. Must be anyday, scheduled, or anytime', { status: 400 })
    }

    // First, verify the task exists and belongs to the current user
    const { data: existingTask, error: fetchError } = await supabase
      .from('tasks')
      .select('id')
      .eq('id', taskId)
      .eq('user_id', userId)
      .single()

    if (fetchError || !existingTask) {
      return new NextResponse('Task not found', { status: 404 })
    }

    // Prepare update data - only include fields that are provided
    const updateData: any = {}
    if (title !== undefined) updateData.title = title
    if (task_type !== undefined) updateData.task_type = task_type
    if (due_date !== undefined) updateData.due_date = due_date
    if (estimated_time !== undefined) updateData.estimated_time = estimated_time
    if (reminder_date !== undefined) updateData.reminder_date = reminder_date
    if (tag !== undefined) updateData.tag = tag
    if (notes !== undefined) updateData.notes = notes
    if (is_completed !== undefined) updateData.is_completed = is_completed
    if (is_archived !== undefined) updateData.is_archived = is_archived

    // Update the main task
    const { data: updatedTask, error: updateError } = await supabase
      .from('tasks')
      .update(updateData)
      .eq('id', taskId)
      .eq('user_id', userId)
      .select()
      .single()

    if (updateError) {
      console.error('Error updating task:', updateError)
      return new NextResponse('Failed to update task', { status: 500 })
    }

    // Handle subtasks if provided
    let updatedSubtasks = []
    if (subtasks !== undefined) {
      // First, get existing subtasks
      const { data: existingSubtasks } = await supabase
        .from('subtasks')
        .select('*')
        .eq('task_id', taskId)

      const existingSubtaskIds = existingSubtasks?.map(st => st.id) || []
      const providedSubtaskIds = subtasks
        .filter((st: any) => st.id)
        .map((st: any) => st.id)

      // Delete subtasks that are no longer in the provided list
      const subtasksToDelete = existingSubtaskIds.filter(id => !providedSubtaskIds.includes(id))
      if (subtasksToDelete.length > 0) {
        await supabase
          .from('subtasks')
          .delete()
          .in('id', subtasksToDelete)
      }

      // Process each subtask
      for (const subtask of subtasks) {
        if (subtask.id) {
          // Update existing subtask
          const { data: updatedSubtask } = await supabase
            .from('subtasks')
            .update({
              title: subtask.title,
              estimated_time: subtask.estimated_time || null,
              is_completed: subtask.is_completed || false
            })
            .eq('id', subtask.id)
            .eq('task_id', taskId)
            .select()
            .single()

          if (updatedSubtask) {
            updatedSubtasks.push(updatedSubtask)
          }
        } else {
          // Create new subtask
          const { data: newSubtask } = await supabase
            .from('subtasks')
            .insert({
              task_id: taskId,
              title: subtask.title,
              estimated_time: subtask.estimated_time || null,
              is_completed: subtask.is_completed || false
            })
            .select()
            .single()

          if (newSubtask) {
            updatedSubtasks.push(newSubtask)
          }
        }
      }
    } else {
      // If subtasks weren't provided, get existing subtasks to return complete data
      const { data: existingSubtasks } = await supabase
        .from('subtasks')
        .select('*')
        .eq('task_id', taskId)

      updatedSubtasks = existingSubtasks || []
    }

    // Return the complete updated task with its subtasks
    return NextResponse.json({
      ...updatedTask,
      subtasks: updatedSubtasks
    })

  } catch (error) {
    console.error('[TASK_PUT]', error)
    return new NextResponse('Internal Server Error', { status: 500 })
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ taskId: string }> }
) {
  const { userId } = await auth()

  if (!userId) {
    return new NextResponse('Unauthorized', { status: 401 })
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  try {
    const { taskId } = await params

    // First, verify the task exists and belongs to the current user
    const { data: existingTask, error: fetchError } = await supabase
      .from('tasks')
      .select('id')
      .eq('id', taskId)
      .eq('user_id', userId)
      .single()

    if (fetchError || !existingTask) {
      return new NextResponse('Task not found', { status: 404 })
    }

    // Delete associated subtasks first (due to foreign key constraint)
    const { error: subtaskDeleteError } = await supabase
      .from('subtasks')
      .delete()
      .eq('task_id', taskId)

    if (subtaskDeleteError) {
      console.error('Error deleting subtasks:', subtaskDeleteError)
      return new NextResponse('Failed to delete task subtasks', { status: 500 })
    }

    // Delete the main task
    const { error: taskDeleteError } = await supabase
      .from('tasks')
      .delete()
      .eq('id', taskId)
      .eq('user_id', userId)

    if (taskDeleteError) {
      console.error('Error deleting task:', taskDeleteError)
      return new NextResponse('Failed to delete task', { status: 500 })
    }

    return NextResponse.json({ 
      message: "Task deleted successfully" 
    }, { status: 200 })

  } catch (error) {
    console.error('[TASK_DELETE]', error)
    return new NextResponse('Internal Server Error', { status: 500 })
  }
} 
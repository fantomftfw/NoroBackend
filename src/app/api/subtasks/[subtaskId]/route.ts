import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ subtaskId: string }> }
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
    const { subtaskId } = await params
    const body = await request.json()
    const { title, estimated_time, is_completed } = body

    // Validate input
    if (title !== undefined && (!title || title.trim() === '')) {
      return NextResponse.json({
        error: 'Subtask title cannot be empty',
        received: { title }
      }, { status: 400 })
    }

    if (estimated_time !== undefined && (typeof estimated_time !== 'number' || estimated_time < 0)) {
      return NextResponse.json({
        error: 'estimated_time must be a positive number (minutes)',
        received: { estimated_time }
      }, { status: 400 })
    }

    if (is_completed !== undefined && typeof is_completed !== 'boolean') {
      return NextResponse.json({
        error: 'is_completed must be a boolean',
        received: { is_completed }
      }, { status: 400 })
    }

    // First, verify the subtask exists and belongs to user's task
    const { data: existingSubtask, error: fetchError } = await supabase
      .from('subtasks')
      .select(`
        *,
        tasks!inner(id, title, user_id)
      `)
      .eq('id', subtaskId)
      .eq('tasks.user_id', userId)
      .single()

    if (fetchError || !existingSubtask) {
      return NextResponse.json({
        error: 'Subtask not found or access denied',
        subtaskId: subtaskId
      }, { status: 404 })
    }

    // Prepare update data - only include fields that are provided
    const updateData: any = {}
    if (title !== undefined) updateData.title = title.trim()
    if (estimated_time !== undefined) updateData.estimated_time = estimated_time
    if (is_completed !== undefined) updateData.is_completed = is_completed

    // Update the subtask
    const { data: updatedSubtask, error: updateError } = await supabase
      .from('subtasks')
      .update(updateData)
      .eq('id', subtaskId)
      .select()
      .single()

    if (updateError) {
      console.error('Error updating subtask:', updateError)
      return NextResponse.json({
        error: 'Failed to update subtask',
        details: updateError.message
      }, { status: 500 })
    }

    // Get updated subtask statistics for the parent task
    const { data: allSubtasks } = await supabase
      .from('subtasks')
      .select('id, is_completed')
      .eq('task_id', existingSubtask.task_id)

    const subtaskStats = {
      total: allSubtasks?.length || 0,
      completed: allSubtasks?.filter(st => st.is_completed).length || 0,
      remaining: allSubtasks?.filter(st => !st.is_completed).length || 0
    }

    // Calculate completion percentage
    const completionPercentage = subtaskStats.total > 0 
      ? Math.round((subtaskStats.completed / subtaskStats.total) * 100)
      : 0

    return NextResponse.json({
      message: 'Subtask updated successfully',
      subtask: updatedSubtask,
      parentTask: {
        id: existingSubtask.tasks.id,
        title: existingSubtask.tasks.title
      },
      subtaskStats,
      completionPercentage,
      wasCompleted: is_completed === true && !existingSubtask.is_completed,
      note: is_completed === true && !existingSubtask.is_completed 
        ? '🎉 Subtask completed! Great progress!' 
        : 'Subtask updated'
    })

  } catch (error) {
    console.error('[SUBTASK_UPDATE]', error)
    return new NextResponse('Internal Server Error', { status: 500 })
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ subtaskId: string }> }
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
    const { subtaskId } = await params

    // First, verify the subtask exists and belongs to user's task
    const { data: existingSubtask, error: fetchError } = await supabase
      .from('subtasks')
      .select(`
        *,
        tasks!inner(id, title, user_id)
      `)
      .eq('id', subtaskId)
      .eq('tasks.user_id', userId)
      .single()

    if (fetchError || !existingSubtask) {
      return NextResponse.json({
        error: 'Subtask not found or access denied',
        subtaskId: subtaskId
      }, { status: 404 })
    }

    // Delete the subtask
    const { error: deleteError } = await supabase
      .from('subtasks')
      .delete()
      .eq('id', subtaskId)

    if (deleteError) {
      console.error('Error deleting subtask:', deleteError)
      return NextResponse.json({
        error: 'Failed to delete subtask',
        details: deleteError.message
      }, { status: 500 })
    }

    // Get updated subtask statistics for the parent task
    const { data: remainingSubtasks } = await supabase
      .from('subtasks')
      .select('id, is_completed')
      .eq('task_id', existingSubtask.task_id)

    const subtaskStats = {
      total: remainingSubtasks?.length || 0,
      completed: remainingSubtasks?.filter(st => st.is_completed).length || 0,
      remaining: remainingSubtasks?.filter(st => !st.is_completed).length || 0
    }

    return NextResponse.json({
      message: 'Subtask deleted successfully',
      deletedSubtask: {
        id: existingSubtask.id,
        title: existingSubtask.title
      },
      parentTask: {
        id: existingSubtask.tasks.id,
        title: existingSubtask.tasks.title
      },
      subtaskStats,
      note: `Removed "${existingSubtask.title}" from "${existingSubtask.tasks.title}"`
    })

  } catch (error) {
    console.error('[SUBTASK_DELETE]', error)
    return new NextResponse('Internal Server Error', { status: 500 })
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ subtaskId: string }> }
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
    const { subtaskId } = await params

    // Get subtask with parent task info
    const { data: subtask, error: fetchError } = await supabase
      .from('subtasks')
      .select(`
        *,
        tasks!inner(id, title, user_id)
      `)
      .eq('id', subtaskId)
      .eq('tasks.user_id', userId)
      .single()

    if (fetchError || !subtask) {
      return NextResponse.json({
        error: 'Subtask not found or access denied',
        subtaskId: subtaskId
      }, { status: 404 })
    }

    return NextResponse.json({
      subtask: {
        id: subtask.id,
        title: subtask.title,
        estimated_time: subtask.estimated_time,
        is_completed: subtask.is_completed,
        created_at: subtask.created_at
      },
      parentTask: {
        id: subtask.tasks.id,
        title: subtask.tasks.title
      }
    })

  } catch (error) {
    console.error('[SUBTASK_GET]', error)
    return new NextResponse('Internal Server Error', { status: 500 })
  }
} 
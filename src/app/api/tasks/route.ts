import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'

export async function GET() {
  const { userId } = await auth()

  if (!userId) {
    return new NextResponse('Unauthorized', { status: 401 })
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )

  try {
    const { data: tasks, error } = await supabase
      .from('tasks')
      .select('*')
      .eq('user_id', userId)

    if (error) {
      console.error('Error fetching tasks:', error)
      return new NextResponse('Internal Server Error', { status: 500 })
    }

    return NextResponse.json(tasks)
  } catch (error) {
    console.error('[TASKS_GET]', error)
    return new NextResponse('Internal Server Error', { status: 500 })
  }
}

export async function POST(request: Request) {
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
    const {
      title,
      task_type = 'anyday',
      due_date,
      estimated_time,
      reminder_date,
      tag,
      notes,
      subtasks = []
    } = body

    // Validate required fields
    if (!title) {
      return new NextResponse('Task title is required', { status: 400 })
    }

    if (!['anyday', 'scheduled', 'anytime'].includes(task_type)) {
      return new NextResponse('Invalid task_type. Must be anyday, scheduled, or anytime', { status: 400 })
    }

    // Get the highest display_order for this user to append the new task
    const { data: lastTask } = await supabase
      .from('tasks')
      .select('display_order')
      .eq('user_id', userId)
      .order('display_order', { ascending: false })
      .limit(1)
      .single()

    const newDisplayOrder = (lastTask?.display_order || 0) + 1

    // Start a transaction by creating the main task first
    const { data: task, error: taskError } = await supabase
      .from('tasks')
      .insert({
        user_id: userId,
        title,
        task_type,
        due_date,
        estimated_time,
        reminder_date,
        tag,
        notes,
        display_order: newDisplayOrder,
        is_completed: false,
        is_archived: false
      })
      .select()
      .single()

    if (taskError) {
      console.error('Error creating task:', taskError)
      return new NextResponse('Failed to create task', { status: 500 })
    }

    // If subtasks are provided, create them
    const createdSubtasks = []
    if (subtasks.length > 0) {
      const subtaskData = subtasks.map((subtask: any) => ({
        task_id: task.id,
        title: subtask.title,
        estimated_time: subtask.estimated_time || null,
        is_completed: false
      }))

      const { data: insertedSubtasks, error: subtaskError } = await supabase
        .from('subtasks')
        .insert(subtaskData)
        .select()

      if (subtaskError) {
        console.error('Error creating subtasks:', subtaskError)
        // Note: Task was already created, but subtasks failed
        // In a real app, you might want to implement proper transaction rollback
      } else {
        createdSubtasks.push(...insertedSubtasks)
      }
    }

    // Return the complete task with its subtasks
    return NextResponse.json({
      ...task,
      subtasks: createdSubtasks
    })

  } catch (error) {
    console.error('[TASKS_POST]', error)
    return new NextResponse('Internal Server Error', { status: 500 })
  }
} 
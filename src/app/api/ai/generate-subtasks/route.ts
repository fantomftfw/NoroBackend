import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { GoogleGenerativeAI } from '@google/generative-ai'

export async function POST(request: Request) {
  const { userId } = await auth()

  if (!userId) {
    return new NextResponse('Unauthorized', { status: 401 })
  }

  try {
    const body = await request.json()
    const { taskTitle, taskDescription, taskType, additionalContext } = body

    // Validate required fields
    if (!taskTitle || taskTitle.trim() === '') {
      return NextResponse.json({
        error: 'Task title is required',
        expected: {
          taskTitle: 'string (required)',
          taskDescription: 'string (optional)', 
          taskType: 'anyday | scheduled | anytime (optional)',
          additionalContext: 'string (optional)'
        }
      }, { status: 400 })
    }

    // Initialize Gemini AI
    if (!process.env.GEMINI_API_KEY) {
      console.error('GEMINI_API_KEY not configured')
      return NextResponse.json({
        error: 'AI service not available',
        suggestions: getFallbackSubtasks(taskTitle) // Provide fallback
      }, { status: 503 })
    }

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" })

    // Build AI prompt for ADHD-friendly subtask generation
    const prompt = buildSubtaskPrompt(taskTitle, taskDescription, taskType, additionalContext)

    // Generate subtasks using AI
    const result = await model.generateContent(prompt)
    const response = await result.response
    const aiText = response.text()

    // Parse AI response into structured subtasks
    const suggestions = parseAISubtasks(aiText)

    // Validate and format suggestions
    const formattedSuggestions = suggestions.map((suggestion, index) => ({
      id: `ai_suggestion_${index + 1}`,
      title: suggestion.title || `Step ${index + 1}`,
      estimated_time: suggestion.estimated_time || estimateTime(suggestion.title || '', taskType),
      source: 'ai_generated',
      confidence: suggestion.confidence || 'medium'
    }))

    return NextResponse.json({
      message: 'AI subtask suggestions generated',
      taskInfo: {
        title: taskTitle,
        description: taskDescription,
        type: taskType
      },
      suggestions: formattedSuggestions,
      totalSuggestions: formattedSuggestions.length,
      totalEstimatedTime: formattedSuggestions.reduce((sum, s) => sum + s.estimated_time, 0),
      note: 'These are AI-generated suggestions. Review and edit before saving your task.',
      aiModel: 'gemini-1.5-flash'
    })

  } catch (error) {
    console.error('[AI_GENERATE_SUBTASKS]', error)
    
    // Provide fallback if AI fails
    const fallbackSuggestions = getFallbackSubtasks(
      typeof request === 'object' ? 'Task' : 'Task'
    )

    return NextResponse.json({
      message: 'AI temporarily unavailable, providing basic suggestions',
      suggestions: fallbackSuggestions,
      note: 'Using fallback suggestions. AI service will be restored shortly.',
      fallback: true
    }, { status: 200 }) // Still 200 since we provide value
  }
}

function buildSubtaskPrompt(title: string, description?: string, taskType?: string, context?: string): string {
  const basePrompt = `
You are an AI assistant helping people with ADHD break down tasks into manageable subtasks.

ADHD-Friendly Principles:
- Break tasks into small, specific, actionable steps
- Each subtask should be completable in 5-60 minutes
- Use clear, concrete language (avoid vague terms)
- Start with the easiest/quickest steps to build momentum
- Include preparation steps that are often forgotten

Task to break down:
Title: "${title}"
${description ? `Description: "${description}"` : ''}
${taskType ? `Type: ${taskType}` : ''}
${context ? `Additional context: "${context}"` : ''}

Please generate 3-6 subtasks. For each subtask, provide:
1. A clear, actionable title
2. Estimated time in minutes
3. Confidence level (high/medium/low)

Format your response as a JSON array:
[
  {"title": "Specific action step", "estimated_time": 20, "confidence": "high"},
  {"title": "Another clear step", "estimated_time": 15, "confidence": "medium"}
]

Focus on making each step crystal clear and achievable for someone with ADHD.`

  return basePrompt
}

function parseAISubtasks(aiText: string): Array<{title: string, estimated_time: number, confidence: string}> {
  try {
    // Try to extract JSON from AI response
    const jsonMatch = aiText.match(/\[[\s\S]*\]/)
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0])
      if (Array.isArray(parsed)) {
        return parsed.filter(item => item.title) // Ensure valid subtasks
      }
    }

    // Fallback: Parse line by line if JSON parsing fails
    const lines = aiText.split('\n').filter(line => line.trim())
    const subtasks = []
    
    for (const line of lines) {
      if (line.includes('•') || line.includes('-') || line.includes('1.') || line.includes('2.')) {
        const cleaned = line.replace(/^[\d\.\-\•\s]+/, '').trim()
        if (cleaned.length > 3) {
          subtasks.push({
            title: cleaned,
            estimated_time: estimateTime(cleaned),
            confidence: 'medium'
          })
        }
      }
    }

    return subtasks.slice(0, 6) // Limit to 6 subtasks
  } catch (error) {
    console.error('Error parsing AI response:', error)
    return []
  }
}

function estimateTime(title: string, taskType?: string): number {
  const lower = title.toLowerCase()
  
  // Research/planning tasks
  if (lower.includes('research') || lower.includes('plan') || lower.includes('look up')) {
    return 30
  }
  
  // Quick tasks
  if (lower.includes('call') || lower.includes('email') || lower.includes('check') || lower.includes('confirm')) {
    return 10
  }
  
  // Writing/creating tasks
  if (lower.includes('write') || lower.includes('create') || lower.includes('draft')) {
    return 25
  }
  
  // Meeting/appointment tasks
  if (lower.includes('meet') || lower.includes('appointment') || lower.includes('book')) {
    return 15
  }
  
  // Default based on task type
  if (taskType === 'anyday') return 20
  if (taskType === 'scheduled') return 30
  
  return 20 // Default
}

function getFallbackSubtasks(taskTitle: string): Array<{id: string, title: string, estimated_time: number, source: string}> {
  return [
    {
      id: 'fallback_1',
      title: 'Gather all necessary materials and information',
      estimated_time: 15,
      source: 'fallback'
    },
    {
      id: 'fallback_2', 
      title: 'Break down the main steps needed',
      estimated_time: 10,
      source: 'fallback'
    },
    {
      id: 'fallback_3',
      title: `Complete the core work for: ${taskTitle}`,
      estimated_time: 30,
      source: 'fallback'
    },
    {
      id: 'fallback_4',
      title: 'Review and finalize the results',
      estimated_time: 10,
      source: 'fallback'
    }
  ]
} 
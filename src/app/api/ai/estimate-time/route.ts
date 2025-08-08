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
    const { taskTitle, taskDescription, taskType, userContext } = body

    // Validate required fields
    if (!taskTitle || taskTitle.trim() === '') {
      return NextResponse.json({
        error: 'Task title is required',
        expected: {
          taskTitle: 'string (required)',
          taskDescription: 'string (optional)',
          taskType: 'anyday | scheduled | anytime (optional)',
          userContext: 'string (optional) - any additional context about complexity/familiarity'
        }
      }, { status: 400 })
    }

    // Initialize Gemini AI
    if (!process.env.GEMINI_API_KEY) {
      console.error('GEMINI_API_KEY not configured')
      return NextResponse.json({
        error: 'AI service not available',
        fallbackEstimate: getFallbackTimeEstimate(taskTitle)
      }, { status: 503 })
    }

    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY)
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" })

    // Build AI prompt for ADHD-friendly time estimation
    const prompt = buildTimeEstimationPrompt(taskTitle, taskDescription, taskType, userContext)

    // Generate time estimate using AI
    const result = await model.generateContent(prompt)
    const response = await result.response
    const aiText = response.text()

    // Parse AI response into structured time estimates
    const estimates = parseTimeEstimates(aiText)

    // Validate and format estimates
    const formattedEstimates = {
      optimistic: estimates.optimistic || getFallbackTimeEstimate(taskTitle, 'optimistic'),
      realistic: estimates.realistic || getFallbackTimeEstimate(taskTitle, 'realistic'),
      pessimistic: estimates.pessimistic || getFallbackTimeEstimate(taskTitle, 'pessimistic'),
      recommended: estimates.recommended || estimates.realistic || getFallbackTimeEstimate(taskTitle, 'realistic'),
      reasoning: estimates.reasoning || 'Time estimate based on task complexity and ADHD considerations',
      adhdFactors: estimates.adhdFactors || getDefaultADHDFactors()
    }

    return NextResponse.json({
      message: 'ADHD-friendly time estimate generated',
      taskInfo: {
        title: taskTitle,
        description: taskDescription,
        type: taskType
      },
      estimates: formattedEstimates,
      tips: getADHDTimeTips(formattedEstimates.recommended),
      note: 'Estimates include buffer time for ADHD-related challenges like distractions and hyperfocus.',
      aiModel: 'gemini-1.5-flash'
    })

  } catch (error) {
    console.error('[AI_ESTIMATE_TIME]', error)
    
    // Provide fallback if AI fails
    const fallbackEstimate = getFallbackTimeEstimate('task')

    return NextResponse.json({
      message: 'AI temporarily unavailable, providing basic estimate',
      estimates: {
        optimistic: Math.floor(fallbackEstimate * 0.7),
        realistic: fallbackEstimate,
        pessimistic: Math.floor(fallbackEstimate * 1.5),
        recommended: fallbackEstimate,
        reasoning: 'Basic estimate based on task keywords',
        adhdFactors: getDefaultADHDFactors()
      },
      tips: getADHDTimeTips(fallbackEstimate),
      note: 'Using fallback estimation. AI service will be restored shortly.',
      fallback: true
    }, { status: 200 })
  }
}

function buildTimeEstimationPrompt(title: string, description?: string, taskType?: string, context?: string): string {
  const prompt = `
You are an AI assistant specializing in time estimation for people with ADHD.

ADHD Time Estimation Challenges:
- Time blindness: Difficulty perceiving how long tasks actually take
- Underestimating: Often think tasks will take less time than reality
- Hyperfocus risk: May get absorbed and take much longer than planned
- Distraction buffer: Need extra time for interruptions and refocusing
- Task switching: Extra time needed to start/stop tasks
- Perfectionism: May spend extra time perfecting details

Task to estimate:
Title: "${title}"
${description ? `Description: "${description}"` : ''}
${taskType ? `Type: ${taskType}` : ''}
${context ? `User context: "${context}"` : ''}

Please provide time estimates in minutes that account for ADHD challenges:

1. Optimistic: Best-case scenario (if everything goes perfectly)
2. Realistic: Most likely duration including ADHD factors
3. Pessimistic: Worst-case with distractions/hyperfocus
4. Recommended: Your suggested planning time

Also explain:
- Your reasoning for these estimates
- Key ADHD factors that affect this task
- Specific tips for this type of task

Format as JSON:
{
  "optimistic": 30,
  "realistic": 45,
  "pessimistic": 70,
  "recommended": 50,
  "reasoning": "This task involves...",
  "adhdFactors": ["Time blindness", "Potential hyperfocus", "Distraction risk"],
  "tips": ["Break into 15-min chunks", "Set timers", "Remove distractions"]
}

Be realistic but encouraging. Help them plan for success!`

  return prompt
}

function parseTimeEstimates(aiText: string): any {
  try {
    // Try to extract JSON from AI response
    const jsonMatch = aiText.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0])
      
      // Validate that we have numeric estimates
      if (parsed.optimistic && parsed.realistic && parsed.pessimistic) {
        return parsed
      }
    }

    // Fallback: Try to extract numbers from text
    const numbers = aiText.match(/\d+/g)?.map(Number) || []
    if (numbers.length >= 3) {
      return {
        optimistic: numbers[0],
        realistic: numbers[1], 
        pessimistic: numbers[2],
        recommended: numbers[1],
        reasoning: 'Extracted from AI text analysis',
        adhdFactors: getDefaultADHDFactors()
      }
    }

    return {}
  } catch (error) {
    console.error('Error parsing AI time estimates:', error)
    return {}
  }
}

function getFallbackTimeEstimate(taskTitle: string, type: 'optimistic' | 'realistic' | 'pessimistic' = 'realistic'): number {
  const lower = taskTitle.toLowerCase()
  let baseTime = 30 // Default 30 minutes

  // Analyze task keywords for base estimate
  if (lower.includes('quick') || lower.includes('check') || lower.includes('call')) {
    baseTime = 15
  } else if (lower.includes('research') || lower.includes('plan') || lower.includes('write')) {
    baseTime = 45
  } else if (lower.includes('meeting') || lower.includes('appointment')) {
    baseTime = 60
  } else if (lower.includes('project') || lower.includes('develop') || lower.includes('create')) {
    baseTime = 90
  }

  // Apply ADHD multipliers based on type
  switch (type) {
    case 'optimistic':
      return Math.floor(baseTime * 0.7)
    case 'realistic':
      return Math.floor(baseTime * 1.3) // 30% buffer for ADHD challenges
    case 'pessimistic':
      return Math.floor(baseTime * 1.8) // 80% buffer for distractions/hyperfocus
    default:
      return baseTime
  }
}

function getDefaultADHDFactors(): string[] {
  return [
    'Time blindness',
    'Distraction buffer needed',
    'Task switching overhead',
    'Potential hyperfocus'
  ]
}

function getADHDTimeTips(estimatedTime: number): string[] {
  const tips = [
    'Use timers to stay aware of time passing',
    'Plan for 25% more time than you think you need',
    'Remove distractions from your workspace'
  ]

  if (estimatedTime > 45) {
    tips.push('Break task into smaller 15-20 minute chunks')
    tips.push('Take breaks every 25-30 minutes (Pomodoro technique)')
  }

  if (estimatedTime > 90) {
    tips.push('Consider spreading this across multiple sessions')
    tips.push('Plan this task when your energy is highest')
  }

  return tips
} 
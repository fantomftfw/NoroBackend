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
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single()

    if (error && error.code !== 'PGRST116') { // PGRST116 is "not found"
      console.error('Error fetching profile:', error)
      return new NextResponse('Internal Server Error', { status: 500 })
    }

    if (!profile) {
      return new NextResponse('Profile not found', { status: 404 })
    }

    return NextResponse.json(profile)
  } catch (error) {
    console.error('[PROFILE_GET]', error)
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
    const { full_name, avatar_url } = body

    const { data: profile, error } = await supabase
      .from('profiles')
      .insert({
        id: userId,
        full_name,
        avatar_url
      })
      .select()
      .single()

    if (error) {
      console.error('Error creating profile:', error)
      return new NextResponse('Failed to create profile', { status: 500 })
    }

    return NextResponse.json(profile, { status: 201 })
  } catch (error) {
    console.error('[PROFILE_POST]', error)
    return new NextResponse('Internal Server Error', { status: 500 })
  }
}

export async function PUT(request: Request) {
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
    const { full_name, avatar_url } = body

    // Validate input
    if (full_name !== undefined && (!full_name || full_name.trim() === '')) {
      return NextResponse.json({
        error: 'Full name cannot be empty',
        received: { full_name }
      }, { status: 400 })
    }

    if (avatar_url !== undefined && avatar_url && !isValidUrl(avatar_url)) {
      return NextResponse.json({
        error: 'Avatar URL must be a valid URL',
        received: { avatar_url }
      }, { status: 400 })
    }

    // Check if profile exists
    const { data: existingProfile, error: fetchError } = await supabase
      .from('profiles')
      .select('id')
      .eq('id', userId)
      .single()

    if (fetchError && fetchError.code !== 'PGRST116') {
      console.error('Error checking existing profile:', fetchError)
      return new NextResponse('Internal Server Error', { status: 500 })
    }

    if (!existingProfile) {
      return NextResponse.json({
        error: 'Profile not found. Create a profile first using POST /api/profile',
        suggestion: 'Use POST /api/profile to create your profile'
      }, { status: 404 })
    }

    // Prepare update data - only include fields that are provided
    const updateData: any = {}
    if (full_name !== undefined) updateData.full_name = full_name.trim()
    if (avatar_url !== undefined) updateData.avatar_url = avatar_url

    // If no fields to update
    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({
        error: 'No valid fields provided for update',
        validFields: ['full_name', 'avatar_url']
      }, { status: 400 })
    }

    // Update the profile
    const { data: updatedProfile, error: updateError } = await supabase
      .from('profiles')
      .update(updateData)
      .eq('id', userId)
      .select()
      .single()

    if (updateError) {
      console.error('Error updating profile:', updateError)
      return NextResponse.json({
        error: 'Failed to update profile',
        details: updateError.message
      }, { status: 500 })
    }

    return NextResponse.json({
      message: 'Profile updated successfully',
      profile: updatedProfile,
      updatedFields: Object.keys(updateData),
      note: 'Your profile has been updated'
    })

  } catch (error) {
    console.error('[PROFILE_PUT]', error)
    return new NextResponse('Internal Server Error', { status: 500 })
  }
}

function isValidUrl(string: string): boolean {
  try {
    new URL(string)
    return true
  } catch (_) {
    return false
  }
} 
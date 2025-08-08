import { NextResponse } from 'next/server'

export async function GET() {
  // This endpoint provides instructions for getting tokens
  // Since Postman can't access browser sessions directly
  
  return NextResponse.json({
    message: "Token generation instructions",
    instructions: [
      "1. Make sure you're signed in at http://localhost:3000",
      "2. Open browser Developer Tools (F12)",
      "3. Go to Console tab", 
      "4. Run: window.Clerk.session.getToken().then(token => { console.log('Token:', token); navigator.clipboard.writeText(token); console.log('Copied to clipboard!'); })",
      "5. Paste the token into Postman's authToken variable"
    ],
    note: "Browser-based token extraction is more reliable than server-side generation for testing purposes",
    quickCommand: "window.Clerk.session.getToken().then(token => { console.log('Token:', token); navigator.clipboard.writeText(token); console.log('Copied!'); })"
  })
} 
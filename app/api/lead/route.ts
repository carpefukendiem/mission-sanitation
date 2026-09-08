import { NextResponse } from "next/server"
import { handleLead } from "@/lib/lead"

export const runtime = "nodejs"

export async function POST(request: Request) {
  let json: unknown
  try {
    json = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 })
  }

  const result = await handleLead(json)
  return NextResponse.json(result.body, { status: result.status })
}

export async function GET() {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 })
}

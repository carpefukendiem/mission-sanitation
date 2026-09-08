import type { NextApiRequest, NextApiResponse } from "next"
import { handleLead } from "@/lib/lead"

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" })
  }

  const result = await handleLead(req.body)
  return res.status(result.status).json(result.body)
}

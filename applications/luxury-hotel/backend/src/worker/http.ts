export async function body(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const value = await req.json()
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export const badJson = () => Response.json({ error: 'Send a JSON object.' }, { status: 400 })

export const errors = (fieldErrors: Record<string, string>) =>
  Response.json({ error: 'Please check the highlighted fields.', fieldErrors }, { status: 422 })

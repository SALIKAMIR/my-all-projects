export interface AppUser {
  sub: string
  name: string
  email: string
  email_verified: boolean
  picture?: string
}

export interface Env {
  ASSETS: Fetcher
  DB?: D1Database
  FILES?: R2Bucket
  APP_ORIGIN?: string
  FREEBUFF_CLIENT_ID?: string
  OPENAI_API_KEY?: string
  ANTHROPIC_API_KEY?: string
  GEMINI_API_KEY?: string
  AI?: unknown
}

export type Variables = {
  user: AppUser
  db: D1Database
}

export type AppContext = { Bindings: Env; Variables: Variables }

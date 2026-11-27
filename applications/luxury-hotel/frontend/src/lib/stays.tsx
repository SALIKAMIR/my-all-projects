import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

type State = { saved: string[] }
const KEY = 'aurelle:saved:v1'
const EMPTY: State = { saved: [] }

function read(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return EMPTY
    const parsed = JSON.parse(raw) as Partial<State>
    return { saved: Array.isArray(parsed.saved) ? parsed.saved : [] }
  } catch {
    return EMPTY
  }
}

type Ctx = State & {
  toggleSaved: (id: string) => boolean
  isSaved: (id: string) => boolean
}
const StaysContext = createContext<Ctx | null>(null)

export function StaysProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(read)
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state))
    } catch {
      /* storage unavailable */
    }
  }, [state])

  const value = useMemo<Ctx>(
    () => ({
      ...state,
      toggleSaved: (id) => {
        const added = !state.saved.includes(id)
        setState((s) => ({ ...s, saved: added ? [...s.saved, id] : s.saved.filter((x) => x !== id) }))
        return added
      },
      isSaved: (id) => state.saved.includes(id),
    }),
    [state],
  )
  return <StaysContext.Provider value={value}>{children}</StaysContext.Provider>
}

export function useStays() {
  const ctx = useContext(StaysContext)
  if (!ctx) throw new Error('useStays needs <StaysProvider>')
  return ctx
}

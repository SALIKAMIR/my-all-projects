import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

// Prices are set in Swiss francs. EUR is shown at a fixed rate for guidance;
// the booking is always charged in CHF.
export type Currency = 'CHF' | 'EUR'
export const EUR_PER_CHF = 1.06
const KEY = 'aurelle:currency'

type Ctx = { currency: Currency; setCurrency: (c: Currency) => void; format: (chf: number, opts?: { cents?: boolean }) => string }
const CurrencyContext = createContext<Ctx | null>(null)

function read(): Currency {
  try {
    return localStorage.getItem(KEY) === 'EUR' ? 'EUR' : 'CHF'
  } catch {
    return 'CHF'
  }
}

export function formatMoney(chf: number, currency: Currency, cents = false) {
  const value = currency === 'EUR' ? chf * EUR_PER_CHF : chf
  const n = value.toLocaleString('en-GB', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })
  return currency === 'EUR' ? `€${n}` : `CHF ${n}`
}

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setState] = useState<Currency>(read)
  useEffect(() => {
    try {
      localStorage.setItem(KEY, currency)
    } catch {
      /* storage unavailable: keep it for this visit */
    }
  }, [currency])
  const format = useCallback((chf: number, opts?: { cents?: boolean }) => formatMoney(chf, currency, opts?.cents), [currency])
  return <CurrencyContext.Provider value={{ currency, setCurrency: setState, format }}>{children}</CurrencyContext.Provider>
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext)
  if (!ctx) throw new Error('useCurrency needs <CurrencyProvider>')
  return ctx
}

import { ArrowRight, KeyRound, LoaderCircle, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import { api } from '../api'

export function LoginPage({ onAuth }: { onAuth: (s: any) => void }) {
  const [mode, setMode] = useState<'login' | 'setup'>('login')
  const [checking, setChecking] = useState(true)
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    api('/api/auth/setup-status')
      .then((d: any) => {
        if (d.needsSetup) setMode('setup')
      })
      .catch(() => {})
      .finally(() => setChecking(false))
  }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const endpoint = mode === 'setup' ? '/api/auth/setup' : '/api/auth/login'
      const payload = mode === 'setup' ? form : { email: form.email, password: form.password }
      const data: any = await api(endpoint, { method: 'POST', body: JSON.stringify(payload) })
      onAuth(data.staff ?? { name: form.name || form.email, email: form.email, role: data.role ?? 'owner' })
      navigate('/admin')
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="pms relative grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      <div className="pms-ambient" aria-hidden />
      <div className="pms-grid" aria-hidden />

      {/* Photograph half */}
      <div className="relative hidden overflow-hidden lg:block">
        <img src="/images/exterior.webp" alt="The hotel at blue hour under falling snow" className="absolute inset-0 size-full scale-105 object-cover" />
        <div className="absolute inset-0 bg-[linear-gradient(120deg,rgb(5_7_11/0.15)_0%,rgb(5_7_11/0.72)_72%,rgb(5_7_11/0.95)_100%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(50%_40%_at_30%_30%,rgb(79_209_197/0.14),transparent)]" />
        <div className="relative flex h-full flex-col justify-between p-10 xl:p-14">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl border border-white/15 bg-white/5 font-display text-lg text-gold">E</span>
            <div>
              <div className="font-display text-lg tracking-wide text-white">ESSENZIAT</div>
              <div className="text-[9px] uppercase tracking-[0.26em] text-white/40">Hospitality OS</div>
            </div>
          </div>
          <div className="max-w-md">
            <p className="text-[10px] uppercase tracking-[0.24em] text-glow/80">A quiet command room</p>
            <h1 className="mt-4 font-display text-[42px] leading-[1.04] text-white xl:text-[52px]">
              Everything the house needs, <span className="font-display-italic text-glow">in one place.</span>
            </h1>
            <p className="mt-5 max-w-sm text-[13.5px] leading-relaxed text-white/55">
              Reservations, rooms, guest folios and the day's arrivals. Built on live property data.
            </p>
            <div className="mt-8 flex flex-wrap gap-4 text-[11px] text-white/45">
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-glow/70" /> Role-based access</span>
              <span className="inline-flex items-center gap-1.5"><KeyRound className="size-3.5 text-glow/70" /> Session secured</span>
            </div>
          </div>
        </div>
      </div>

      {/* Form half */}
      <div className="relative z-[2] flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-[380px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid size-9 place-items-center rounded-xl border border-white/10 bg-white/[0.04] font-display text-gold">E</span>
            <div>
              <div className="font-display text-base tracking-wide text-white">ESSENZIAT</div>
              <div className="text-[9px] uppercase tracking-[0.24em] text-white/35">Hospitality OS</div>
            </div>
          </div>

          <p className="text-[10px] uppercase tracking-[0.24em] text-glow/70">{mode === 'setup' ? 'First arrival' : 'Welcome back'}</p>
          <h2 className="mt-2 font-display text-[32px] leading-tight text-white">{mode === 'setup' ? 'Create the owner account' : 'Sign in'}</h2>
          <p className="mt-2 text-[12.5px] leading-relaxed text-white/40">
            {mode === 'setup' ? 'This account holds full access to the property. You can invite the team afterwards.' : 'Use the staff account issued to you by the property.'}
          </p>

          {checking ? (
            <div className="mt-10 flex items-center gap-2 text-[12px] text-white/35"><LoaderCircle className="size-4 animate-spin" /> Checking the house…</div>
          ) : (
            <form onSubmit={submit} className="mt-8 grid gap-4">
              {mode === 'setup' && (
                <label className="block">
                  <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-white/40">Your name</span>
                  <input
                    required
                    autoComplete="name"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-[13.5px] text-white placeholder:text-white/25 transition focus:border-glow/50 focus:bg-white/[0.05] focus:outline-none focus:ring-2 focus:ring-glow/15"
                    placeholder="Alex Moreau"
                  />
                </label>
              )}
              <label className="block">
                <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-white/40">Email</span>
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-[13.5px] text-white placeholder:text-white/25 transition focus:border-glow/50 focus:bg-white/[0.05] focus:outline-none focus:ring-2 focus:ring-glow/15"
                  placeholder="you@property.com"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-white/40">Password</span>
                <input
                  required
                  type="password"
                  autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
                  minLength={mode === 'setup' ? 10 : undefined}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-[13.5px] text-white placeholder:text-white/25 transition focus:border-glow/50 focus:bg-white/[0.05] focus:outline-none focus:ring-2 focus:ring-glow/15"
                  placeholder={mode === 'setup' ? 'At least 10 characters' : '••••••••••'}
                />
              </label>

              {error && <p role="alert" className="rounded-lg border border-negative/25 bg-negative/10 px-3 py-2 text-[12px] text-negative">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="group mt-1 inline-flex items-center justify-between gap-3 rounded-xl border border-glow/40 bg-gradient-to-r from-glow/20 to-glow-2/15 px-5 py-3.5 text-[12.5px] font-medium text-white shadow-[0_18px_40px_-20px_rgb(79_209_197/0.7)] transition hover:from-glow/25 hover:to-glow-2/20 disabled:opacity-50"
              >
                <span>{loading ? 'Opening…' : mode === 'setup' ? 'Create account' : 'Enter the workspace'}</span>
                {loading ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />}
              </button>
            </form>
          )}

          <p className="mt-8 text-[11px] leading-relaxed text-white/25">
            Access is limited to staff accounts. Every session is recorded in the audit log.
          </p>
        </div>
      </div>
    </div>
  )
}

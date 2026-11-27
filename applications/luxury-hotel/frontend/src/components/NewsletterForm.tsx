import { useState } from 'react'

import { postJson } from '../lib/api'
import { cx } from '../lib/cx'
import { ArrowButton } from './Button'

/** Footer email signup, posting to /api/subscribe. */
export function NewsletterForm({ className }: { className?: string }) {
  const [email, setEmail] = useState('')
  const [state, setState] = useState<{ status: 'idle' | 'loading' | 'done' | 'error'; message?: string }>({ status: 'idle' })
  return (
    <form
      noValidate
      className={className}
      onSubmit={async (e) => {
        e.preventDefault()
        setState({ status: 'loading' })
        const res = await postJson('/api/subscribe', { email })
        if (res.ok) {
          setState({ status: 'done', message: 'Thank you. The next letter comes with the first snow.' })
          setEmail('')
        } else setState({ status: 'error', message: res.fieldErrors?.email ?? res.error })
      }}
    >
      <label htmlFor="newsletter-email" className="caps text-white/70">
        Email address
      </label>
      <div className={cx('mt-3 flex items-center gap-4 border-b pb-2 transition-colors', state.status === 'error' ? 'border-[#ffb4a6]' : 'border-white/30 focus-within:border-white')}>
        <input
          id="newsletter-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          aria-invalid={state.status === 'error' || undefined}
          aria-describedby="newsletter-status"
          className="min-w-0 flex-1 bg-transparent py-2 text-[16px] text-white placeholder:text-white/45 focus:outline-none"
        />
        <ArrowButton type="submit" tone="light" loading={state.status === 'loading'}>
          Subscribe
        </ArrowButton>
      </div>
      <p id="newsletter-status" aria-live="polite" className={cx('mt-3 min-h-6 text-sm', state.status === 'error' ? 'text-[#ffc9bd]' : 'text-white/75')}>
        {state.message}
      </p>
    </form>
  )
}

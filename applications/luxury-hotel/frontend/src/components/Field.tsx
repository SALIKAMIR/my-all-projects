import { AlertCircle, Check, ChevronDown, CircleCheck } from 'lucide-react'
import { createContext, useContext, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'

import { cx } from '../lib/cx'

type FieldCtx = { id: string; describedBy?: string; invalid: boolean }
const Ctx = createContext<FieldCtx | null>(null)
const useField = () => useContext(Ctx)

/** Label, control, hint and error, wired together for screen readers. */
export function Field({ label, hint, error, optional, className, children }: { label: string; hint?: string; error?: string; optional?: boolean; className?: string; children: ReactNode }) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const errId = error ? `${id}-err` : undefined
  return (
    <Ctx.Provider value={{ id, describedBy: [errId, hintId].filter(Boolean).join(' ') || undefined, invalid: !!error }}>
      <div className={cx('flex flex-col gap-2', className)}>
        <label htmlFor={id} className="caps flex items-baseline justify-between text-muted">
          <span>{label}</span>
          {optional && <span className="text-2xs normal-case tracking-normal text-muted">Optional</span>}
        </label>
        {children}
        {error ? (
          <p id={errId} className="flex items-start gap-1.5 text-sm text-danger">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {error}
          </p>
        ) : (
          hint && (
            <p id={hintId} className="text-sm text-muted">
              {hint}
            </p>
          )
        )}
      </div>
    </Ctx.Provider>
  )
}

export const controlClass =
  'w-full rounded-none border-0 border-b border-line-strong bg-transparent px-0 py-2.5 text-[15px] text-ink placeholder:text-faint transition-colors duration-[var(--duration-fast)] hover:border-ink/60 focus:border-ink focus:outline-none focus-visible:outline-none focus-visible:border-glacier-deep focus-visible:shadow-[0_1px_0_0_var(--color-glacier-deep)] disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger data-[force=hover]:border-ink/60 data-[force=focus]:!outline-none data-[force=focus]:border-glacier-deep data-[force=focus]:shadow-[0_1px_0_0_var(--color-glacier-deep)]'

export function Input({ className, force, ...rest }: InputHTMLAttributes<HTMLInputElement> & { force?: 'hover' | 'focus' }) {
  const f = useField()
  return <input id={f?.id} aria-describedby={f?.describedBy} aria-invalid={f?.invalid || undefined} data-force={force} className={cx(controlClass, className)} {...rest} />
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const f = useField()
  return <textarea id={f?.id} aria-describedby={f?.describedBy} aria-invalid={f?.invalid || undefined} rows={4} className={cx(controlClass, 'resize-y leading-relaxed', className)} {...rest} />
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  const f = useField()
  return (
    <div className="relative">
      <select id={f?.id} aria-describedby={f?.describedBy} aria-invalid={f?.invalid || undefined} className={cx(controlClass, 'appearance-none pr-8', className)} {...rest}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-0 size-4 -translate-y-1/2 text-muted" strokeWidth={1.5} aria-hidden />
    </div>
  )
}

export function Checkbox({ label, error, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: ReactNode; error?: string }) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="flex min-h-10 cursor-pointer items-start gap-3 text-[15px] text-ink">
        <span className="relative mt-0.5 inline-flex size-5 shrink-0">
          <input
            id={id}
            type="checkbox"
            aria-invalid={!!error || undefined}
            aria-describedby={error ? `${id}-err` : undefined}
            className="peer size-5 cursor-pointer appearance-none rounded-[var(--radius-xs)] border border-line-strong bg-surface transition-colors checked:border-ink checked:bg-ink aria-[invalid=true]:border-danger"
            {...rest}
          />
          <Check className="pointer-events-none absolute inset-0 m-auto size-3.5 text-white opacity-0 peer-checked:opacity-100" strokeWidth={2.5} aria-hidden />
        </span>
        <span>{label}</span>
      </label>
      {error && (
        <p id={`${id}-err`} className="mt-1 flex items-start gap-1.5 pl-8 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

/** A form-level status line: an error, or a success with a reference. */
export function FormMessage({ tone, children }: { tone: 'error' | 'success'; children: ReactNode }) {
  const Icon = tone === 'error' ? AlertCircle : CircleCheck
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cx('flex items-start gap-3 border-l-2 px-4 py-3 text-[15px]', tone === 'error' ? 'border-danger bg-danger/6 text-danger' : 'border-success bg-success/8 text-success')}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  )
}

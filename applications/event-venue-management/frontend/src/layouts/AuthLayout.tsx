import { Link, Outlet } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Wordmark } from '../components/Wordmark';

const highlights = [
  ['Event lifecycle', 'Inquiry to post-event reporting in one workspace'],
  ['Venue control', 'Availability, conflicts and utilisation kept honest'],
  ['Operations desk', 'Staffing, vendors, setup schedules and checklists'],
  ['Finance ledger', 'Payments, expenses, invoices and receipts'],
];

export function AuthLayout() {
  const reduce = useReducedMotion();

  return (
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-ink px-12 py-10 text-[#f7f5f1] lg:flex lg:flex-col">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.18]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(247,245,241,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(247,245,241,0.18) 1px, transparent 1px)',
            backgroundSize: '88px 88px',
          }}
        />
        <div className="relative flex flex-1 flex-col">
          <Wordmark inverted />
          <div className="mt-auto max-w-lg">
            <p className="mb-5 text-[10.5px] uppercase tracking-[0.18em] text-[#9c958a]">Event &amp; venue management OS</p>
            <h1 className="font-display text-[46px] leading-[1.02] tracking-[-0.01em] text-[#fbf9f5]">
              Every event, venue and balance under one quiet roof.
            </h1>
            <p className="mt-5 max-w-md text-[13px] leading-relaxed text-[#b9b2a5]">
              ESSENZIAT gives event teams a single operating system for bookings, operations and financials — with the
              restraint of a well-run atelier.
            </p>
          </div>
          <div className="mt-12 grid grid-cols-2 gap-x-8 gap-y-5 border-t border-white/10 pt-7">
            {highlights.map(([title, description]) => (
              <div key={title}>
                <p className="text-[11.5px] font-medium text-[#f2eee7]">{title}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-[#8d877d]">{description}</p>
              </div>
            ))}
          </div>
          <p className="mt-10 text-[10.5px] tracking-[0.06em] text-[#6f6a62]">
            © {new Date().getFullYear()} ESSENZIAT DIGITAL · All rights reserved
          </p>
        </div>
      </aside>

      <main className="flex min-h-screen flex-col">
        <div className="flex items-center justify-between px-6 py-5 lg:hidden">
          <Link to="/login" aria-label="ESSENZIAT home">
            <Wordmark />
          </Link>
          <span className="text-[10.5px] uppercase tracking-[0.12em] text-faint">ESSENZIAT DIGITAL</span>
        </div>
        <motion.div
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-1 items-center justify-center px-5 py-8 sm:px-8"
        >
          <div className="w-full max-w-[420px]">
            <Outlet />
          </div>
        </motion.div>
        <div className="px-6 py-5 text-center text-[10.5px] text-faint lg:text-left">
          ESSENZIAT DIGITAL · Event &amp; Venue Management OS
        </div>
      </main>
    </div>
  );
}

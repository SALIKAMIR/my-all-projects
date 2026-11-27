import { SITE } from '@shared/content'

/** A one-event calendar file for a stay, downloaded in the browser. */
export function downloadICS({ title, from, to, reference }: { title: string; from: string; to: string; reference: string }) {
  const d = (iso: string) => iso.replaceAll('-', '')
  const body = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Aurelle Heights//Booking//EN',
    'BEGIN:VEVENT',
    `UID:${reference}@aurelleheights`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${d(from)}`,
    `DTEND;VALUE=DATE:${d(to)}`,
    `SUMMARY:${title}`,
    `LOCATION:${SITE.address.join(', ')}`,
    `DESCRIPTION:Reference ${reference}. ${SITE.phone}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
  const url = URL.createObjectURL(new Blob([body], { type: 'text/calendar' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${reference}.ics`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

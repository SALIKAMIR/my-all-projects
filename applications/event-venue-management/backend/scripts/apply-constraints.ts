/**
 * Applies database-level safeguards that Prisma's schema DSL cannot express:
 *  - btree_gist + exclusion constraint preventing two CONFIRMED bookings from
 *    overlapping on the same venue (a hard guarantee, independent of API validation)
 *  - CHECK constraints ensuring time ranges are ordered
 *  - supporting indexes for calendar and finance queries
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const statements = [
  `CREATE EXTENSION IF NOT EXISTS btree_gist`,
  `ALTER TABLE "Booking" DROP CONSTRAINT IF EXISTS booking_no_overlap_confirmed`,
  `ALTER TABLE "Booking" ADD CONSTRAINT booking_no_overlap_confirmed
     EXCLUDE USING gist ("venueId" WITH =, tsrange("startAt", "endAt") WITH &&)
     WHERE (status = 'CONFIRMED')`,
  `ALTER TABLE "Booking" DROP CONSTRAINT IF EXISTS booking_time_order`,
  `ALTER TABLE "Booking" ADD CONSTRAINT booking_time_order CHECK ("endAt" > "startAt")`,
  `ALTER TABLE "Event" DROP CONSTRAINT IF EXISTS event_time_order`,
  `ALTER TABLE "Event" ADD CONSTRAINT event_time_order CHECK ("endAt" > "startAt")`,
  `ALTER TABLE "ScheduleItem" DROP CONSTRAINT IF EXISTS schedule_time_order`,
  `ALTER TABLE "ScheduleItem" ADD CONSTRAINT schedule_time_order CHECK ("endAt" IS NULL OR "endAt" > "startAt")`,
  `ALTER TABLE "Invoice" DROP CONSTRAINT IF EXISTS invoice_due_after_issue`,
  `ALTER TABLE "Invoice" ADD CONSTRAINT invoice_due_after_issue CHECK ("dueDate" >= "issueDate")`,
  `CREATE INDEX IF NOT EXISTS booking_calendar_idx ON "Booking" ("orgId", "startAt", "endAt")`,
  `CREATE INDEX IF NOT EXISTS payment_org_date_idx ON "Payment" ("orgId", "paidAt")`,
  `CREATE INDEX IF NOT EXISTS event_org_start_idx ON "Event" ("orgId", "startAt")`,
];

async function main() {
  for (const statement of statements) {
    await prisma.$executeRawUnsafe(statement);
    console.info(`[db] applied: ${statement.split('\n')[0].slice(0, 90)}`);
  }
  console.info('[db] constraints and indexes are up to date.');
}

main()
  .catch((error) => {
    console.error('[db] failed to apply constraints', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

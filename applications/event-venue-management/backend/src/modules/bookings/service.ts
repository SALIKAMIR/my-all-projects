import type { BookingStatus, Prisma } from '@prisma/client';
import { prisma } from '../../database/prisma.js';
import { ApiError } from '../../utils/http.js';

/** Statuses that physically reserve a venue and must never be double-booked. */
const BLOCKING: BookingStatus[] = ['CONFIRMED', 'PENDING_APPROVAL', 'COMPLETED'];

type ConflictInput = {
  orgId: string;
  venueId: string;
  startAt: Date;
  endAt: Date;
  status: BookingStatus;
  excludeBookingId?: string;
};

export type ConflictInfo = {
  id: string;
  reference: string;
  startAt: Date;
  endAt: Date;
  status: BookingStatus;
};

/**
 * Returns bookings that clash with the requested window, taking the severity of the
 * incoming status into account. Confirmed windows cannot overlap any reservation;
 * tentative windows may only not overlap confirmed ones.
 */
export async function findConflicts(
  input: ConflictInput,
  db: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<ConflictInfo[]> {
  if (input.status === 'CANCELLED' || input.status === 'INQUIRY') return [];
  const relevant: BookingStatus[] =
    input.status === 'TENTATIVE' ? ['CONFIRMED', 'COMPLETED'] : BLOCKING;

  return db.booking.findMany({
    where: {
      orgId: input.orgId,
      venueId: input.venueId,
      status: { in: relevant },
      id: input.excludeBookingId ? { not: input.excludeBookingId } : undefined,
      startAt: { lt: input.endAt },
      endAt: { gt: input.startAt },
    },
    select: { id: true, reference: true, startAt: true, endAt: true, status: true },
    orderBy: { startAt: 'asc' },
  });
}

export async function assertNoConflict(input: ConflictInput, db?: Prisma.TransactionClient) {
  const conflicts = await findConflicts(input, db);
  if (conflicts.length > 0) {
    throw ApiError.conflict(
      'This venue is already reserved for part of the selected period.',
      conflicts.map((c) => ({
        reference: c.reference,
        status: c.status,
        startAt: c.startAt,
        endAt: c.endAt,
      })),
    );
  }
}

export async function nextBookingReference(orgId: string) {
  const year = new Date().getFullYear();
  const count = await prisma.booking.count({ where: { orgId } });
  let suffix = count + 1;
  let candidate = `BKG-${year}-${String(suffix).padStart(4, '0')}`;
  while (await prisma.booking.findFirst({ where: { orgId, reference: candidate } })) {
    suffix += 1;
    candidate = `BKG-${year}-${String(suffix).padStart(4, '0')}`;
  }
  return candidate;
}

/** Recomputes the denormalized advance paid on a booking from its payment records. */
export async function recalcBookingAdvance(bookingId: string, db: Prisma.TransactionClient | typeof prisma = prisma) {
  const aggregate = await db.payment.aggregate({ where: { bookingId }, _sum: { amount: true } });
  await db.booking.update({
    where: { id: bookingId },
    data: { advancePaid: aggregate._sum.amount ?? 0 },
  });
}

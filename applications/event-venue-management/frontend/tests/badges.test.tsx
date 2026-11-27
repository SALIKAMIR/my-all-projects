import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import {
  BookingStatusBadge,
  EventStatusBadge,
  InvoiceStatusBadge,
  PriorityBadge,
  TaskStatusBadge,
  VenueStatusBadge,
} from '../src/design-system/Badge';

describe('status badges', () => {
  it('humanises event, booking and task statuses', () => {
    render(
      <>
        <EventStatusBadge status="IN_PREPARATION" />
        <BookingStatusBadge status="PENDING_APPROVAL" />
        <TaskStatusBadge status="IN_PROGRESS" />
      </>,
    );
    expect(screen.getByText('In Preparation')).toBeInTheDocument();
    expect(screen.getByText('Pending Approval')).toBeInTheDocument();
    expect(screen.getByText('In Progress')).toBeInTheDocument();
  });

  it('renders priority, invoice and venue statuses', () => {
    render(
      <>
        <PriorityBadge priority="CRITICAL" />
        <InvoiceStatusBadge status="PARTIAL" />
        <VenueStatusBadge status="MAINTENANCE" />
      </>,
    );
    expect(screen.getByText('Critical')).toBeInTheDocument();
    expect(screen.getByText('Partial')).toBeInTheDocument();
    expect(screen.getByText('Maintenance')).toBeInTheDocument();
  });
});

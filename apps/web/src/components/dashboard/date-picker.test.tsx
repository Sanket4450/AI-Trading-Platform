import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';
import { DatePicker, DateTimePicker } from './date-picker';
import { DateFilter, DateRangeFilter } from './table-filters';

beforeAll(() => {
  Object.defineProperty(globalThis, 'ResizeObserver', {
    configurable: true,
    value: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  });
  Element.prototype.scrollIntoView = () => {};
});

describe('DatePicker', () => {
  it('opens the calendar from anywhere in the trigger input', async () => {
    render(<DatePicker id="fromDate" name="fromDate" defaultValue="2026-12-01" />);

    fireEvent.click(screen.getByRole('button', { name: /1 Dec 2026/i }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });
});

describe('DateTimePicker', () => {
  it('opens the calendar and time controls from the trigger input', async () => {
    render(<DateTimePicker id="expiresAt" name="expiresAt" defaultValue="2026-12-01T09:30" />);

    fireEvent.click(screen.getByRole('button', { name: /1 Dec 2026, 9:30/i }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByLabelText('Hour')).toBeInTheDocument();
    expect(screen.getByLabelText('Minute')).toBeInTheDocument();
  });
});

describe('table date filters', () => {
  it('opens the single-date calendar from its trigger', async () => {
    render(<DateFilter name="date" />);

    fireEvent.click(screen.getByRole('button', { name: /any date/i }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('opens the date-range calendar from its trigger', async () => {
    render(<DateRangeFilter />);

    fireEvent.click(screen.getByRole('button', { name: /date range/i }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('renders the common preset set on every page', async () => {
    render(<DateRangeFilter />);

    fireEvent.click(screen.getByRole('button', { name: /date range/i }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Last 7d' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Last 30d' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Last 90d' })).not.toBeInTheDocument();
  });
});

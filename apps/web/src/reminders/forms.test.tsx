// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { afterEach, it, expect, vi } from 'vitest';
import { ReminderForm } from './forms';
afterEach(cleanup);
it('keeps native date bounds in the draft zone across a workspace zone date change', () => {
  const props = {
    id: '12345678-1234-4234-8234-123456789012',
    initial: undefined,
    submit: vi.fn(),
    saved: vi.fn(),
    cancel: vi.fn(),
    reload: vi.fn(),
  };
  const { rerender } = render(
    <ReminderForm {...props} timeZone="UTC" localNow="2027-01-01T23:30" />,
  );
  const field = screen.getByLabelText('Datum och tid') as HTMLInputElement;
  const min = field.min,
    max = field.max;
  rerender(
    <ReminderForm
      {...props}
      timeZone="Europe/Stockholm"
      localNow="2027-01-02T00:30"
    />,
  );
  expect(field.min).toBe(min);
  expect(field.max).toBe(max);
  expect(screen.getByText('Tidszon: UTC')).toBeVisible();
});

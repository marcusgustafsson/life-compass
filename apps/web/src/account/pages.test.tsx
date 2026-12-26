// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, it, expect } from 'vitest';
import { AccountPage } from './account';
import { ErrorNotice } from './shared';
import { ApiError } from './api';
afterEach(cleanup);
const preferences = {
  compact: false,
  changeDensity: () => {},
  refresh: async () => {},
};
it('offers real provider registration and preserves the invitation return path without fictional login controls', () => {
  const path = '/join/' + 'A'.repeat(43);
  render(
    <MemoryRouter
      initialEntries={['/account?returnTo=' + encodeURIComponent(path)]}
    >
      <AccountPage
        {...preferences}
        session={{ mode: 'cognito', user: null, csrfToken: 'test' }}
      />
    </MemoryRouter>,
  );
  expect(screen.getByRole('link', { name: 'Skapa konto' })).toHaveAttribute(
    'href',
    '/auth/start?intent=signup&returnTo=' + encodeURIComponent(path),
  );
  expect(
    screen.queryByRole('heading', { name: 'Lokalt testkonto' }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByLabelText('E-post för testkonto'),
  ).not.toBeInTheDocument();
});
it('shows stable invitation and expired-session recovery messages', () => {
  const { rerender } = render(
    <ErrorNotice error={new ApiError(404, 'INVALID_INVITATION')} invitation />,
  );
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Inbjudan går inte att använda',
  );
  rerender(<ErrorNotice error={new ApiError(401, 'AUTH_REQUIRED')} />);
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Din inloggning har gått ut',
  );
  expect(screen.getByRole('link', { name: 'Logga in' })).toBeVisible();
});
it('rejects external return paths and explains disabled account configuration', () => {
  render(
    <MemoryRouter initialEntries={['/account?returnTo=https://elsewhere.test']}>
      <AccountPage
        {...preferences}
        session={{ mode: 'cognito', user: null, csrfToken: 'test' }}
      />
    </MemoryRouter>,
  );
  expect(screen.getByRole('link', { name: 'Logga in' })).toHaveAttribute(
    'href',
    '/auth/start?intent=login&returnTo=%2Fgroups',
  );
});
it('offers explicit demo sign-in only in development when requested', () => {
  const { rerender } = render(
    <MemoryRouter initialEntries={['/account?demo=1&returnTo=/overview']}>
      <AccountPage
        {...preferences}
        session={{ mode: 'development', user: null, csrfToken: 'test' }}
      />
    </MemoryRouter>,
  );
  expect(
    screen.getByRole('heading', { name: 'Utforska Samtid med Alex Demo' }),
  ).toBeVisible();
  expect(
    screen.getByRole('button', { name: 'Öppna demokontot' }),
  ).toBeVisible();
  expect(
    screen.getByText(/Allt innehåll i demokontot är påhittat/),
  ).toBeVisible();
  rerender(
    <MemoryRouter initialEntries={['/account?demo=1&returnTo=/overview']}>
      <AccountPage
        {...preferences}
        session={{ mode: 'cognito', user: null, csrfToken: 'test' }}
      />
    </MemoryRouter>,
  );
  expect(
    screen.queryByRole('button', { name: 'Öppna demokontot' }),
  ).not.toBeInTheDocument();
});

it('shows only sign-in on an invitation-only account and preserves the group link', () => {
  const path = '/join/' + 'A'.repeat(43);
  render(
    <MemoryRouter
      initialEntries={['/account?returnTo=' + encodeURIComponent(path)]}
    >
      <AccountPage
        {...preferences}
        session={{
          mode: 'cognito',
          inviteOnly: true,
          user: null,
          csrfToken: 'test',
        }}
      />
    </MemoryRouter>,
  );
  expect(
    screen.queryByRole('link', { name: 'Skapa konto' }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Logga in' })).toHaveAttribute(
    'href',
    '/auth/start?intent=login&returnTo=' + encodeURIComponent(path),
  );
});

it('lets an invited person pick a password, verify once and return to the same group', async () => {
  const { SignInRequired } = await import('./account');
  const { fireEvent } = await import('@testing-library/react');
  const { vi } = await import('vitest');
  const send = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ UserConfirmed: false }))
    .mockResolvedValueOnce(Response.json({}));
  vi.stubGlobal('fetch', send);
  const token = 'B'.repeat(43);
  const path = '/join/' + token;
  try {
    render(
      <MemoryRouter initialEntries={[path]}>
        <SignInRequired inviteOnly inviteClientId="publicclient" />
      </MemoryRouter>,
    );
    const login =
      '/auth/start?intent=login&returnTo=' + encodeURIComponent(path);
    expect(screen.getByRole('link', { name: 'Logga in' })).toHaveAttribute(
      'href',
      login,
    );
    fireEvent.change(screen.getByLabelText('E-postadress'), {
      target: { value: 'Guest@example.test' },
    });
    fireEvent.change(screen.getByLabelText('Välj lösenord'), {
      target: { value: 'Fictional-123456!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Skapa konto' }));
    const code = await screen.findByLabelText('Kod från mejlet');
    expect(screen.queryByLabelText('Välj lösenord')).toBeNull();
    expect(send.mock.calls[0]![0]).toBe(
      'https://cognito-idp.eu-north-1.amazonaws.com/',
    );
    expect(JSON.parse(send.mock.calls[0]![1].body)).toMatchObject({
      ClientId: 'publicclient',
      Username: 'guest@example.test',
      Password: 'Fictional-123456!',
      ValidationData: [{ Name: 'invitation', Value: token }],
    });
    fireEvent.change(code, { target: { value: '123456' } });
    fireEvent.click(
      screen.getByRole('button', { name: 'Bekräfta mejladress' }),
    );
    expect(
      await screen.findByRole('link', { name: 'Logga in och fortsätt' }),
    ).toHaveAttribute('href', login);
    expect(JSON.parse(send.mock.calls[1]![1].body)).toEqual({
      ClientId: 'publicclient',
      Username: 'guest@example.test',
      ConfirmationCode: '123456',
    });
  } finally {
    vi.unstubAllGlobals();
  }
});

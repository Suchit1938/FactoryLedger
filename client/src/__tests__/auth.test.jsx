import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../auth/AuthContext.jsx';
import ProtectedRoute from '../auth/ProtectedRoute.jsx';
import ToastProvider from '../components/ToastProvider.jsx';
import Login from '../pages/Login.jsx';

const mockLogin = vi.fn();
const mockMe = vi.fn();
const mockSetAuthToken = vi.fn();

vi.mock('../services/api', () => ({
  authApi: {
    login: (...args) => mockLogin(...args),
    me: (...args) => mockMe(...args),
  },
  setAuthToken: (...args) => mockSetAuthToken(...args),
}));

function renderApp(initialPath = '/dashboard') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/dashboard" element={<div>Owner Dashboard</div>} />
            </Route>
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Auth flow and route protection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockMe.mockResolvedValue({
      user: { id: 'u1', name: 'Owner', email: 'owner@factoryledger.local' },
    });
  });

  it('redirects unauthenticated users to /login', () => {
    renderApp('/dashboard');
    expect(screen.getByRole('heading', { name: 'FactoryLedger' })).toBeInTheDocument();
  });

  it('validates login fields before calling the API', async () => {
    const user = userEvent.setup();
    renderApp('/login');

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(screen.getAllByText('Email is required').length).toBeGreaterThan(0);
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('signs in with valid credentials and opens dashboard', async () => {
    const user = userEvent.setup();
    mockLogin.mockResolvedValue({
      token: 'jwt-token-123',
      user: { id: 'u1', name: 'Owner', email: 'owner@factoryledger.local' },
    });

    renderApp('/login');

    await user.type(screen.getByLabelText(/Email/i), 'owner@factoryledger.local');
    await user.type(screen.getByLabelText(/Password/i), 'ChangeMe123!');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => {
      expect(screen.getByText('Owner Dashboard')).toBeInTheDocument();
    });
    expect(localStorage.getItem('factoryledger.token')).toBe('jwt-token-123');
    expect(mockSetAuthToken).toHaveBeenCalledWith('jwt-token-123');
  });

  it('restores saved session when /auth/me succeeds', async () => {
    localStorage.setItem('factoryledger.token', 'saved-jwt');
    mockMe.mockResolvedValue({
      user: { id: 'u1', name: 'Owner', email: 'owner@factoryledger.local' },
    });

    renderApp('/dashboard');

    await waitFor(() => {
      expect(screen.getByText('Owner Dashboard')).toBeInTheDocument();
    });
  });

  it('redirects staff users away from owner-only routes', async () => {
    localStorage.setItem('factoryledger.token', 'staff-jwt');
    mockMe.mockResolvedValue({
      user: { id: 'u2', name: 'Clerk', email: 'clerk@factoryledger.local', role: 'staff' },
    });

    render(
      <MemoryRouter initialEntries={['/settings']}>
        <AuthProvider>
          <ToastProvider>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route element={<ProtectedRoute />}>
                <Route path="/dashboard" element={<div>Staff Dashboard</div>} />
                <Route element={<ProtectedRoute allowedRoles={['owner']} />}>
                  <Route path="/settings" element={<div>Owner Settings</div>} />
                </Route>
              </Route>
            </Routes>
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Staff Dashboard')).toBeInTheDocument();
    });
    expect(screen.queryByText('Owner Settings')).not.toBeInTheDocument();
  });
});

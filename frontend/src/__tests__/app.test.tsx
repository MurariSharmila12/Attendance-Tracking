import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const getMock = vi.fn();
const postMock = vi.fn();

vi.mock('../services/api', () => ({
  api: {
    get: (...args: unknown[]) => getMock(...args),
    post: (...args: unknown[]) => postMock(...args),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
  extractErrorMessage: (e: unknown) => (e instanceof Error ? e.message : 'error'),
  getApiBaseUrl: () => '/api/v1',
  STORAGE_ACCESS_KEY: 'calibo_access_token',
  STORAGE_REFRESH_KEY: 'calibo_refresh_token',
  STORAGE_USER_KEY: 'calibo_user_profile',
}));

import { StatusBadge } from '../components/common/StatusBadge';
import { LoginPage } from '../pages/auth/LoginPage';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../components/common/ToastProvider';
import { AttendanceMarkerView } from '../components/attendance/AttendanceMarkerView';

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter>
          <AuthProvider>{ui}</AuthProvider>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  getMock.mockReset();
  postMock.mockReset();
});

describe('StatusBadge', () => {
  it('renders text label alongside color for each status', () => {
    render(
      <div>
        <StatusBadge status="present" />
        <StatusBadge status="absent" />
        <StatusBadge status="on_leave" />
        <StatusBadge status="pending" />
      </div>
    );
    expect(screen.getByText('Present')).toBeInTheDocument();
    expect(screen.getByText('Absent')).toBeInTheDocument();
    expect(screen.getByText('Approved Leave')).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
  });
});

describe('LoginPage', () => {
  it('shows validation errors and has no role selector', async () => {
    renderWithProviders(<LoginPage />);
    expect(await screen.findByText('Welcome Back!')).toBeInTheDocument();
    expect(screen.getByText('Sign in to access your attendance dashboard.')).toBeInTheDocument();
    expect(screen.queryByText(/select role/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));
    expect(await screen.findByText('Please enter your email or username')).toBeInTheDocument();
    expect(postMock).not.toHaveBeenCalled();
  });

  it('toggles password visibility', async () => {
    renderWithProviders(<LoginPage />);
    const pwd = (await screen.findByLabelText('Password')) as HTMLInputElement;
    expect(pwd.type).toBe('password');
    fireEvent.click(screen.getByLabelText('Show password'));
    expect(pwd.type).toBe('text');
  });
});

describe('AttendanceMarkerView', () => {
  it('Mark All Present skips rows locked by approved leave', async () => {
    getMock.mockImplementation((url: string) => {
      if (url.startsWith('/batches')) {
        return Promise.resolve({
          data: { items: [{ id: 1, name: 'DIET Path-1 Batch-1', batch_code: 'BCH-2026-001', status: 'active' }] },
        });
      }
      if (url.startsWith('/attendance/eligible-learners')) {
        return Promise.resolve({
          data: {
            batch_id: 1,
            batch_name: 'DIET Path-1 Batch-1',
            batch_code: 'BCH-2026-001',
            attendance_date: '2026-12-11',
            is_working_day: true,
            already_submitted: false,
            learners: [
              { serial_number: 1, learner_id: 10, learner_code: 'LRN-0010', full_name: 'Priya Sharma', email: 'p@x.in', status: null, remarks: '', is_locked: false, leave_info: null },
              {
                serial_number: 2,
                learner_id: 11,
                learner_code: 'LRN-0011',
                full_name: 'Sneha Iyer',
                email: 's@x.in',
                status: 'on_leave',
                remarks: '',
                is_locked: true,
                leave_info: { leave_id: 5, status: 'approved', leave_type: 'full_day', reason: 'Medical' },
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: {} });
    });

    renderWithProviders(<AttendanceMarkerView initialBatchId={1} />);
    expect(await screen.findByText('Priya Sharma')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Mark All Present/i }));

    await waitFor(() => {
      expect(screen.getByText(/2<\/span> of|of/)).toBeInTheDocument();
    });
    // Present counter = 1 (only the unlocked learner), Approved leave counter = 1
    const presentCard = screen.getAllByText('Present').find((el) => el.tagName === 'P');
    expect(presentCard?.nextElementSibling?.textContent).toBe('1');
    const leaveCard = screen.getAllByText('Approved Leave').find((el) => el.tagName === 'P');
    expect(leaveCard?.nextElementSibling?.textContent).toBe('1');
  });
});

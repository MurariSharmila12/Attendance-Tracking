import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, Save, UserCircle } from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { StatusBadge } from '../../components/common/StatusBadge';
import { useToast } from '../../components/common/ToastProvider';
import { useAuth } from '../../context/AuthContext';
import { api, extractErrorMessage } from '../../services/api';
import { formatDateTime } from '../../utils/date';

export const ProfilePage: React.FC = () => {
  const { user, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [mobileNumber, setMobileNumber] = useState(user?.mobile_number || '');
  const [specialization, setSpecialization] = useState(user?.specialization || '');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch('/auth/me', {
        full_name: fullName,
        mobile_number: mobileNumber || null,
        specialization: user?.role === 'trainer' ? specialization : undefined,
      });
      await refreshProfile();
      showToast('Profile details updated successfully.', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="My Profile" breadcrumbs={[{ label: 'Account' }, { label: 'My Profile' }]}>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card-surface p-6 space-y-4">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 rounded-2xl bg-navy text-white flex items-center justify-center">
              <UserCircle className="h-8 w-8" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-ink">
                {user?.role === 'admin' ? 'Administrator' : user?.full_name}
              </h2>
              <p className="text-xs text-muted">{user?.email}</p>
              <div className="mt-1.5 flex items-center gap-2">
                <StatusBadge status={user?.status} />
                <span className="text-xs font-medium text-academic">{user?.role_display_name}</span>
              </div>
            </div>
          </div>

          <div className="border-t border-borderSoft pt-4 space-y-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted">Username</span>
              <span className="font-medium text-ink">{user?.username}</span>
            </div>
            {user?.trainer_code && (
              <div className="flex justify-between">
                <span className="text-muted">Trainer ID</span>
                <span className="font-medium text-ink">{user.trainer_code}</span>
              </div>
            )}
            {user?.learner_code && (
              <>
                <div className="flex justify-between">
                  <span className="text-muted">Learner ID</span>
                  <span className="font-medium text-ink">{user.learner_code}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Active Batch</span>
                  <span className="font-medium text-ink">{user.active_batch_name || 'Unassigned'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Course</span>
                  <span className="font-medium text-ink">{user.course_name || '—'}</span>
                </div>
              </>
            )}
            <div className="flex justify-between">
              <span className="text-muted">Last Login</span>
              <span className="font-medium text-ink">{formatDateTime(user?.last_login_at)}</span>
            </div>
          </div>

          <Link
            to="/change-password"
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-borderSoft py-2.5 text-sm font-medium text-ink hover:bg-slate-50 transition"
          >
            <KeyRound className="h-4 w-4 text-academic" />
            Change Password
          </Link>
        </div>

        <form onSubmit={handleSave} className="lg:col-span-2 card-surface p-6 space-y-5">
          <h3 className="text-base font-semibold text-ink">Update Personal Information</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-ink mb-1.5">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink mb-1.5">Mobile Number</label>
              <input
                type="text"
                value={mobileNumber}
                onChange={(e) => setMobileNumber(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-ink mb-1.5">Email Address</label>
              <input
                type="email"
                disabled
                value={user?.email || ''}
                className="w-full h-10 px-3 rounded-lg border border-borderSoft bg-slate-50 text-sm text-muted"
              />
            </div>
            {user?.role === 'trainer' && (
              <div>
                <label className="block text-sm font-medium text-ink mb-1.5">Specialization</label>
                <input
                  type="text"
                  value={specialization}
                  onChange={(e) => setSpecialization(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm"
                />
              </div>
            )}
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-academic px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </AppShell>
  );
};

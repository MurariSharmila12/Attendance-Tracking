import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  KeyRound,
  RotateCcw,
  Save,
  Search,
  Sliders,
  UserCircle,
} from 'lucide-react';
import { AppShell } from '../../components/layout/AppShell';
import { SystemSectionLayout } from '../../components/layout/SystemSectionLayout';
import { DataTable, ColumnDef } from '../../components/tables/DataTable';
import { CardSkeleton, ConfirmDialog, ErrorState } from '../../components/common/Feedback';
import { useToast } from '../../components/common/ToastProvider';
import { useAuth } from '../../context/AuthContext';
import { DEFAULT_USER_PREFS, UserPreferences, usePreferences } from '../../context/PreferencesContext';
import { api, extractErrorMessage } from '../../services/api';
import { formatDateTime } from '../../utils/date';

interface ActivityRow {
  id: number;
  action: string;
  entity_type: string;
  summary: string;
  actor_name: string;
  ip_address?: string | null;
  created_at: string;
}

export const AuditLogsPage: React.FC = () => {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['system-activity-logs', page],
    queryFn: async () => (await api.get<{ items: ActivityRow[]; total: number }>(`/audit-logs/activity?page=${page}&page_size=30`)).data,
  });

  const columns: ColumnDef<ActivityRow>[] = [
    { key: 'time', header: 'Timestamp', render: (r) => <span className="text-xs tabular-nums text-muted">{formatDateTime(r.created_at)}</span> },
    { key: 'actor', header: 'Actor', render: (r) => <span className="text-xs font-semibold text-ink">{r.actor_name}</span> },
    { key: 'action', header: 'Event', render: (r) => <span className="rounded-md bg-lightBlueBg px-2 py-0.5 font-mono text-[11px] font-semibold text-navy">{r.action}</span> },
    { key: 'summary', header: 'Summary', render: (r) => <span className="text-xs text-ink">{r.summary}</span> },
  ];

  return (
    <AppShell title="System Audit Logs" breadcrumbs={[{ label: 'System' }, { label: 'Audit Logs' }]}>
      <SystemSectionLayout>
        {isLoading ? (
          <CardSkeleton rows={6} />
        ) : isError ? (
          <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
        ) : (
          <DataTable columns={columns} data={data?.items || []} total={data?.total || 0} page={page} pageSize={30} onPageChange={setPage} rowKey={(r) => r.id} />
        )}
      </SystemSectionLayout>
    </AppShell>
  );
};

interface WorkingDayRow {
  day_of_week: number;
  day_name: string;
  is_working_day: boolean;
}

interface SettingsState {
  academy_name: string;
  contact_email: string;
  contact_phone: string;
  institution_address: string;
  academic_year: string;
  academic_year_start: string;
  academic_year_end: string;
  timezone: string;
  date_format: string;
  time_format: string;
  first_day_of_week: string;
  trainer_correction_window_days: number;
  trainer_final_leave_approval: boolean;
  past_date_leave_policy: string;
  past_date_leave_max_days: number;
  allow_multiple_trainers_per_batch: boolean;
  late_counts_as_attended: boolean;
  half_day_leave_policy: string;
  warning_threshold_enabled: boolean;
  warning_threshold_percent: number;
  critical_threshold_percent: number;
  submission_reminders_enabled: boolean;
  submission_deadline_time: string;
  allow_half_day_leave: boolean;
  require_leave_document: boolean;
  max_consecutive_leave_days: number;
  max_upload_size_mb: number;
  notif_in_app_leave: boolean;
  notif_in_app_corrections: boolean;
  notif_in_app_low_attendance: boolean;
  notif_in_app_holidays: boolean;
  report_default_period: string;
  report_default_format: string;
  report_rows_per_page: number;
  report_decimal_precision: number;
  report_include_branding: boolean;
  report_include_generated_at: boolean;
  report_include_filters: boolean;
  report_default_sort: string;
  session_timeout_minutes: number;
}

type SectionId =
  | 'profile'
  | 'general'
  | 'calendar'
  | 'attendance'
  | 'leave'
  | 'notifications';

const SECTIONS: Array<{
  id: SectionId;
  label: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  resetKeys?: string[];
}> = [
  {
    id: 'profile',
    label: 'My Profile',
    keywords: 'my profile full name phone mobile email role username account password',
    icon: UserCircle,
  },
  {
    id: 'general',
    label: 'General Settings',
    keywords: 'academy name email phone address timezone date time format week',
    icon: Building2,
    resetKeys: ['academy_name', 'contact_email', 'contact_phone', 'institution_address', 'academic_year', 'timezone', 'date_format', 'time_format', 'first_day_of_week'],
  },
  {
    id: 'calendar',
    label: 'Academic Calendar',
    keywords: 'calendar working days monday saturday sunday holiday semester start end',
    icon: CalendarDays,
    resetKeys: ['academic_year_start', 'academic_year_end'],
  },
  {
    id: 'attendance',
    label: 'Attendance Policies',
    keywords: 'attendance target warning critical threshold correction window late half day reminder deadline',
    icon: ClipboardCheck,
    resetKeys: ['trainer_correction_window_days', 'late_counts_as_attended', 'half_day_leave_policy', 'warning_threshold_enabled', 'warning_threshold_percent', 'critical_threshold_percent', 'submission_reminders_enabled', 'submission_deadline_time'],
  },
  {
    id: 'leave',
    label: 'Leave Policies',
    keywords: 'leave approval trainer authority past date upload document consecutive half day',
    icon: Sliders,
    resetKeys: ['trainer_final_leave_approval', 'past_date_leave_policy', 'past_date_leave_max_days', 'allow_half_day_leave', 'require_leave_document', 'max_consecutive_leave_days', 'max_upload_size_mb'],
  },
  {
    id: 'notifications',
    label: 'Notifications',
    keywords: 'notifications alerts email smtp in-app reminders',
    icon: Bell,
    resetKeys: ['notif_in_app_leave', 'notif_in_app_corrections', 'notif_in_app_low_attendance', 'notif_in_app_holidays'],
  },
];

export const SettingsPage: React.FC = () => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user, logout, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const { preferences, savePreferences } = usePreferences();

  const [activeSection, setActiveSection] = useState<SectionId>('general');
  const [searchQuery, setSearchQuery] = useState('');
  const [profileName, setProfileName] = useState(user?.full_name || '');
  const [profilePhone, setProfilePhone] = useState(user?.mobile_number || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [form, setForm] = useState<SettingsState | null>(null);
  const [initialForm, setInitialForm] = useState<SettingsState | null>(null);
  const [workingDays, setWorkingDays] = useState<WorkingDayRow[]>([]);
  const [initialWorkingDays, setInitialWorkingDays] = useState<WorkingDayRow[]>([]);
  const [prefsDraft, setPrefsDraft] = useState<UserPreferences>(preferences);
  const [saving, setSaving] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['academy-settings'],
    queryFn: async () =>
      (await api.get<{ settings: SettingsState; working_days: WorkingDayRow[]; smtp_configured?: boolean }>('/settings')).data,
  });

  const { data: historyData, refetch: refetchHistory } = useQuery({
    queryKey: ['settings-history'],
    queryFn: async () =>
      (await api.get<{ items: Array<{ id: number; action: string; summary: string; actor_name: string; details: Record<string, unknown>; created_at: string }> }>('/settings/history')).data,
  });

  useEffect(() => {
    if (data?.settings && !form) {
      setForm(data.settings);
      setInitialForm(data.settings);
      setWorkingDays(data.working_days || []);
      setInitialWorkingDays(data.working_days || []);
    }
  }, [data, form]);

  useEffect(() => {
    setPrefsDraft(preferences);
  }, [preferences]);

  useEffect(() => {
    if (user) {
      setProfileName(user.full_name || '');
      setProfilePhone(user.mobile_number || '');
    }
  }, [user]);

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      await api.patch('/auth/me', {
        full_name: profileName,
        mobile_number: profilePhone || null,
      });
      await refreshProfile();
      showToast('Profile updated successfully.', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const isAcademyDirty = useMemo(() => {
    if (!form || !initialForm) return false;
    return (
      JSON.stringify(form) !== JSON.stringify(initialForm) ||
      JSON.stringify(workingDays) !== JSON.stringify(initialWorkingDays)
    );
  }, [form, initialForm, workingDays, initialWorkingDays]);

  const isPrefsDirty = useMemo(
    () => JSON.stringify(prefsDraft) !== JSON.stringify(preferences),
    [prefsDraft, preferences]
  );

  const hasUnsavedChanges = isAcademyDirty || isPrefsDirty;

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasUnsavedChanges]);

  const visibleSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SECTIONS;
    return SECTIONS.filter(
      (s) => s.label.toLowerCase().includes(q) || s.keywords.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !hasUnsavedChanges) return;
    setSaving(true);
    try {
      if (isAcademyDirty) {
        await api.put('/settings', { ...form, working_days: workingDays });
        setInitialForm(form);
        setInitialWorkingDays(workingDays);
        qc.invalidateQueries({ queryKey: ['academy-settings'] });
        refetchHistory();
      }
      if (isPrefsDirty) {
        await savePreferences(prefsDraft);
      }
      showToast('Settings saved successfully.', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (initialForm) setForm(initialForm);
    setWorkingDays(initialWorkingDays);
    setPrefsDraft(preferences);
    showToast('Unsaved changes discarded.', 'info');
  };

  const currentSectionMeta = SECTIONS.find((s) => s.id === activeSection)!;

  const handleRestoreDefaults = async () => {
    setConfirmResetOpen(false);
    if (!currentSectionMeta.resetKeys?.length) return;
    setSaving(true);
    try {
      const res = await api.post<{ settings: SettingsState }>('/settings/reset-defaults', {
        keys: currentSectionMeta.resetKeys,
        section_name: currentSectionMeta.label,
      });
      setForm(res.data.settings);
      setInitialForm(res.data.settings);
      qc.invalidateQueries({ queryKey: ['academy-settings'] });
      refetchHistory();
      showToast(`Defaults restored for ${currentSectionMeta.label}.`, 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  // Live attendance calculation example
  const sampleWorking = 22;
  const samplePresent = 16;
  const sampleLate = 2;
  const sampleLeave = 2;
  const sampleCountable = sampleWorking - sampleLeave;
  const sampleAttended = samplePresent + (form?.late_counts_as_attended ? sampleLate : 0);
  const samplePct = ((sampleAttended / sampleCountable) * 100).toFixed(form?.report_decimal_precision ?? 2);

  if (isLoading || !form) {
    return (
      <AppShell title="Academy Settings" breadcrumbs={[{ label: 'Settings' }]}>
        <CardSkeleton rows={6} />
      </AppShell>
    );
  }

  if (isError) {
    return (
      <AppShell title="Academy Settings" breadcrumbs={[{ label: 'Settings' }]}>
        <ErrorState message={extractErrorMessage(error)} onRetry={() => refetch()} />
      </AppShell>
    );
  }

  return (
    <AppShell title="Academy Settings" breadcrumbs={[{ label: 'Settings' }]}>
      {/* Top Action Toolbar */}
      <div className="card-surface p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Search Settings"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              const q = e.target.value.trim().toLowerCase();
              const firstMatch = SECTIONS.find(
                (s) => s.label.toLowerCase().includes(q) || s.keywords.toLowerCase().includes(q)
              );
              if (firstMatch) setActiveSection(firstMatch.id);
            }}
            placeholder="Search settings..."
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-borderSoft text-xs bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasUnsavedChanges && (
            <span className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
              Unsaved changes
            </span>
          )}
          {Boolean(currentSectionMeta.resetKeys?.length) && (
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              disabled={saving}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-borderSoft bg-white text-xs font-medium text-ink hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Restore Defaults
            </button>
          )}
          <button
            type="button"
            onClick={handleCancel}
            disabled={!hasUnsavedChanges || saving}
            className="h-9 px-3 rounded-lg border border-borderSoft bg-white text-xs font-medium text-ink hover:bg-slate-50 disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!hasUnsavedChanges || saving}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#1D2B7B] hover:bg-[#162361] text-white text-xs font-semibold disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>

      <div className="space-y-5">
        {/* Horizontal Settings Navigation Bar (matching Attendance bar style) */}
        <nav
          aria-label="Settings categories"
          className="card-surface p-1.5 flex items-center gap-1.5 overflow-x-auto no-print"
        >
          {visibleSections.map((sec) => {
            const Icon = sec.icon;
            const active = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSection(sec.id)}
                className={`group relative inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-[13px] font-medium whitespace-nowrap transition-all duration-200 ${
                  active
                    ? 'bg-gradient-to-r from-[#1D2B7B] to-[#2563EB] text-white font-semibold shadow-sm'
                    : 'text-[#475569] hover:bg-[#EFF6FF] hover:text-[#1D2B7B]'
                }`}
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-lg transition-colors ${
                    active
                      ? 'bg-white/15 text-white'
                      : 'bg-slate-100 text-[#64748B] group-hover:bg-white group-hover:text-[#2563EB]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                </span>
                <span>{sec.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Section Form Content */}
        <form onSubmit={handleSave} className="w-full card-surface p-6 space-y-6">
          {/* 1. GENERAL SETTINGS */}
          {activeSection === 'general' && (
            <div className="space-y-5">
              <div className="border-b border-borderSoft pb-3">
                <h2 className="text-base font-bold text-navy">General Settings</h2>
                <p className="text-xs text-muted">Institution profile, timezone, and regional display formats.</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Academy Name</label>
                  <input type="text" value={form.academy_name} onChange={(e) => setForm({ ...form, academy_name: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Academic Year</label>
                  <input type="text" value={form.academic_year} onChange={(e) => setForm({ ...form, academic_year: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Official Contact Email</label>
                  <input type="email" value={form.contact_email} onChange={(e) => setForm({ ...form, contact_email: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Contact Number</label>
                  <input type="text" value={form.contact_phone} onChange={(e) => setForm({ ...form, contact_phone: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-ink mb-1">Institution Address</label>
                  <input type="text" value={form.institution_address} onChange={(e) => setForm({ ...form, institution_address: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Default Timezone</label>
                  <select value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white">
                    <option value="Asia/Kolkata">Asia/Kolkata (IST +05:30)</option>
                    <option value="UTC">UTC</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Date Display Format</label>
                  <select value={form.date_format} onChange={(e) => setForm({ ...form, date_format: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white">
                    <option value="DD-MM-YYYY">DD-MM-YYYY</option>
                    <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                    <option value="DD MMM YYYY">DD MMM YYYY</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Time Display Format</label>
                  <select value={form.time_format} onChange={(e) => setForm({ ...form, time_format: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white">
                    <option value="12h">12-hour clock (03:30 PM)</option>
                    <option value="24h">24-hour clock (15:30)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">First Day of Week</label>
                  <select value={form.first_day_of_week} onChange={(e) => setForm({ ...form, first_day_of_week: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white">
                    <option value="monday">Monday</option>
                    <option value="sunday">Sunday</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* 2. ACADEMIC CALENDAR */}
          {activeSection === 'calendar' && (
            <div className="space-y-5">
              <div className="border-b border-borderSoft pb-3 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h2 className="text-base font-bold text-navy">Academic Calendar</h2>
                  <p className="text-xs text-muted">Configure academic year dates and working weekdays (Mon–Sat default).</p>
                </div>
                <Link to="/admin/holidays" className="text-xs font-semibold text-[#1D2B7B] hover:underline">
                  Open Holiday Management →
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Academic Year Start Date</label>
                  <input type="date" value={form.academic_year_start} onChange={(e) => setForm({ ...form, academic_year_start: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Academic Year End Date</label>
                  <input type="date" value={form.academic_year_end} onChange={(e) => setForm({ ...form, academic_year_end: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-ink mb-2">Working Weekdays Configuration</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                  {workingDays.map((wd) => (
                    <label
                      key={wd.day_of_week}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 cursor-pointer text-xs font-medium transition ${
                        wd.is_working_day
                          ? 'border-[#1D2B7B]/40 bg-[#EAF0FF]/60 text-[#1D2B7B]'
                          : 'border-borderSoft bg-slate-50 text-muted'
                      }`}
                    >
                      <span>{wd.day_name.slice(0, 3)}</span>
                      <input
                        type="checkbox"
                        checked={wd.is_working_day}
                        onChange={(e) =>
                          setWorkingDays((prev) =>
                            prev.map((row) =>
                              row.day_of_week === wd.day_of_week
                                ? { ...row, is_working_day: e.target.checked }
                                : row
                            )
                          )
                        }
                        className="h-4 w-4 accent-[#1D2B7B]"
                      />
                      <span className="text-[10px]">{wd.is_working_day ? 'Working' : 'Off'}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 3. ATTENDANCE POLICIES */}
          {activeSection === 'attendance' && (
            <div className="space-y-5">
              <div className="border-b border-borderSoft pb-3">
                <h2 className="text-base font-bold text-navy">Attendance Policies</h2>
                <p className="text-xs text-muted">Configure attendance targets, correction window, and calculation rules.</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Minimum Attendance Target (%)</label>
                  <input type="number" min={1} max={100} value={form.warning_threshold_percent} onChange={(e) => setForm({ ...form, warning_threshold_percent: Number(e.target.value) })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Critical Attendance Threshold (%)</label>
                  <input type="number" min={1} max={100} value={form.critical_threshold_percent} onChange={(e) => setForm({ ...form, critical_threshold_percent: Number(e.target.value) })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Trainer Correction Window (Calendar Days)</label>
                  <input type="number" min={0} max={60} value={form.trainer_correction_window_days} onChange={(e) => setForm({ ...form, trainer_correction_window_days: Number(e.target.value) })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Half-Day Leave Handling</label>
                  <select value={form.half_day_leave_policy} onChange={(e) => setForm({ ...form, half_day_leave_policy: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white">
                    <option value="exclude_half_day">Exclude 0.5 day from working days</option>
                    <option value="half_present">Count 0.5 day as present</option>
                    <option value="exclude_full_day">Exclude full day</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Daily Submission Deadline (IST)</label>
                  <input type="time" value={form.submission_deadline_time} onChange={(e) => setForm({ ...form, submission_deadline_time: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
                </div>
                <div className="flex flex-col justify-center gap-2 pt-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-ink">
                    <input type="checkbox" checked={form.late_counts_as_attended} onChange={(e) => setForm({ ...form, late_counts_as_attended: e.target.checked })} className="h-4 w-4 accent-[#1D2B7B]" />
                    Treat Late status as attended in percentage numerator
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-ink">
                    <input type="checkbox" checked={form.submission_reminders_enabled} onChange={(e) => setForm({ ...form, submission_reminders_enabled: e.target.checked })} className="h-4 w-4 accent-[#1D2B7B]" />
                    Enable attendance submission reminders
                  </label>
                </div>
              </div>

              <div className="rounded-xl border border-[#1D2B7B]/20 bg-[#EAF0FF]/50 p-4 text-xs">
                <p className="font-semibold text-navy mb-1">Live Attendance Calculation Preview</p>
                <p className="text-muted">
                  Example: Working Days: <strong>{sampleWorking}</strong> · Present: <strong>{samplePresent}</strong> · Late:{' '}
                  <strong>{sampleLate}</strong> · Approved Leave: <strong>{sampleLeave}</strong> → Countable:{' '}
                  <strong>{sampleCountable}</strong> · Calculated Attendance:{' '}
                  <strong className="text-[#1D2B7B] text-sm">{samplePct}%</strong>
                </p>
              </div>
            </div>
          )}

          {/* 4. LEAVE POLICIES */}
          {activeSection === 'leave' && (
            <div className="space-y-5">
              <div className="border-b border-borderSoft pb-3">
                <h2 className="text-base font-bold text-navy">Leave Policies</h2>
                <p className="text-xs text-muted">Configure approval authority, past-date windows, and document rules.</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Past-Date Leave Policy</label>
                  <select value={form.past_date_leave_policy} onChange={(e) => setForm({ ...form, past_date_leave_policy: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white">
                    <option value="limited_days">Allow limited past days</option>
                    <option value="allow">Allow any past date</option>
                    <option value="disallow">Disallow past dates</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Maximum Past-Date Days</label>
                  <input type="number" min={0} max={90} value={form.past_date_leave_max_days} onChange={(e) => setForm({ ...form, past_date_leave_max_days: Number(e.target.value) })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Max Consecutive Leave Days (0 = Unlimited)</label>
                  <input type="number" min={0} max={90} value={form.max_consecutive_leave_days} onChange={(e) => setForm({ ...form, max_consecutive_leave_days: Number(e.target.value) })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Max Supporting Document Size (MB)</label>
                  <input type="number" min={1} max={20} value={form.max_upload_size_mb} onChange={(e) => setForm({ ...form, max_upload_size_mb: Number(e.target.value) })} className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm" />
                </div>
              </div>
              <div className="space-y-2.5 pt-1">
                <label className="flex items-center gap-2 text-xs font-medium text-ink">
                  <input type="checkbox" checked={form.trainer_final_leave_approval} onChange={(e) => setForm({ ...form, trainer_final_leave_approval: e.target.checked })} className="h-4 w-4 accent-[#1D2B7B]" />
                  Grant trainers final approval authority for their assigned batches
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-ink">
                  <input type="checkbox" checked={form.allow_half_day_leave} onChange={(e) => setForm({ ...form, allow_half_day_leave: e.target.checked })} className="h-4 w-4 accent-[#1D2B7B]" />
                  Allow learners to submit half-day leave applications
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-ink">
                  <input type="checkbox" checked={form.require_leave_document} onChange={(e) => setForm({ ...form, require_leave_document: e.target.checked })} className="h-4 w-4 accent-[#1D2B7B]" />
                  Require supporting document attachment for leave requests
                </label>
              </div>
            </div>
          )}

          {/* 5. NOTIFICATIONS */}
          {activeSection === 'notifications' && (
            <div className="space-y-5">
              <div className="border-b border-borderSoft pb-3">
                <h2 className="text-base font-bold text-navy">Notification Preferences</h2>
                <p className="text-xs text-muted">Control in-app notification events. External SMTP email delivery is unconfigured in this environment.</p>
              </div>
              <div className="space-y-3">
                {[
                  { key: 'notif_in_app_leave', label: 'Leave Requests, Approvals & Rejections' },
                  { key: 'notif_in_app_corrections', label: 'Attendance Corrections & Submissions' },
                  { key: 'notif_in_app_low_attendance', label: 'Low Attendance Alerts' },
                  { key: 'notif_in_app_holidays', label: 'Academic Holiday Announcements' },
                ].map((item) => (
                  <div key={item.key} className="flex items-center justify-between rounded-xl border border-borderSoft p-3.5">
                    <div>
                      <p className="text-xs font-semibold text-ink">{item.label}</p>
                      <p className="text-[11px] text-muted">In-app bell notification · Email preview saved locally</p>
                    </div>
                    <div className="flex items-center gap-4 text-xs">
                      <label className="inline-flex items-center gap-1.5 font-medium text-ink">
                        <input
                          type="checkbox"
                          checked={Boolean(form[item.key as keyof SettingsState])}
                          onChange={(e) => setForm({ ...form, [item.key]: e.target.checked })}
                          className="h-4 w-4 accent-[#1D2B7B]"
                        />
                        In-App
                      </label>
                      <span className="text-[11px] text-muted bg-slate-100 px-2 py-0.5 rounded">Email: Unconfigured</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 0. MY PROFILE */}
          {activeSection === 'profile' && (
            <div className="space-y-5">
              <div className="border-b border-borderSoft pb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-navy">My Profile</h2>
                  <p className="text-xs text-muted">Update your personal administrator details and contact information.</p>
                </div>
                <span className="inline-flex items-center rounded-full bg-[#EAF0FF] px-3 py-1 text-[11px] font-semibold text-[#1D2B7B]">
                  {user?.role_display_name || 'Administrator'}
                </span>
              </div>

              <div className="flex items-center gap-4 rounded-xl border border-borderSoft bg-slate-50/70 p-4">
                <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-[#1D2B7B] to-[#13B5B1] text-white flex items-center justify-center text-lg font-bold shadow-xs shrink-0">
                  {(user?.full_name || 'AD')
                    .split(' ')
                    .slice(0, 2)
                    .map((p) => p[0])
                    .join('')
                    .toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink truncate">{user?.full_name}</p>
                  <p className="text-xs text-muted truncate">{user?.email}</p>
                  <p className="text-[11px] text-muted mt-0.5">Username: <span className="font-mono text-ink">{user?.username}</span></p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Full Name</label>
                  <input
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    required
                    className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                    placeholder="+91 9876543210"
                    className="w-full h-10 px-3 rounded-lg border border-borderSoft text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Email Address</label>
                  <input
                    type="email"
                    value={user?.email || ''}
                    disabled
                    className="w-full h-10 px-3 rounded-lg border border-borderSoft bg-slate-50 text-sm text-muted"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Role</label>
                  <input
                    type="text"
                    value={user?.role_display_name || ''}
                    disabled
                    className="w-full h-10 px-3 rounded-lg border border-borderSoft bg-slate-50 text-sm text-muted"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-borderSoft">
                <button
                  type="button"
                  onClick={() => navigate('/change-password')}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border border-borderSoft bg-white text-xs font-semibold text-ink hover:bg-slate-50"
                >
                  <KeyRound className="h-3.5 w-3.5" /> Change Password
                </button>
                <button
                  type="button"
                  onClick={handleSaveProfile}
                  disabled={savingProfile || !profileName.trim()}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#1D2B7B] hover:bg-[#162361] text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingProfile ? 'Saving Profile...' : 'Save Profile'}
                </button>
              </div>
            </div>
          )}
        </form>
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Restore Section Defaults"
        message={`Are you sure you want to restore default values for ${currentSectionMeta.label}? Existing attendance records will not be affected.`}
        confirmLabel="Restore Defaults"
        variant="danger"
        loading={saving}
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={handleRestoreDefaults}
      />
    </AppShell>
  );
};

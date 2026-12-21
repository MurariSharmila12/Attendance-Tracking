import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { useAuth } from './context/AuthContext';
import { LoginPage } from './pages/auth/LoginPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { OAuthCallbackPage } from './pages/auth/OAuthCallbackPage';
import { ProfilePage } from './pages/auth/ProfilePage';
import { ChangePasswordPage } from './pages/auth/ChangePasswordPage';
import { NotificationsPage } from './pages/auth/NotificationsPage';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { BatchManagement } from './pages/admin/BatchManagement';
import { TrainerManagement } from './pages/admin/TrainerManagement';
import { LearnerManagement } from './pages/admin/LearnerManagement';
import { BatchAssignments } from './pages/admin/BatchAssignments';
import {
  AttendanceCorrectionsPage,
  AttendanceHistoryPage,
  AttendanceManagement,
} from './pages/admin/AttendancePages';
import { HolidayManagement } from './pages/admin/HolidayManagement';
import { LeaveManagementPage } from './pages/admin/LeaveManagement';
import {
  BatchReportsPage,
  DailyReportsPage,
  IndividualReportsPage,
  MonthlyReportsPage,
} from './pages/admin/ReportsPages';
import { AuditLogsPage, SettingsPage } from './pages/admin/SystemPages';
import { ApiDocumentationPage } from './pages/admin/ApiDocumentationPage';
import { AttendanceAnalyticsPage } from './pages/admin/AttendanceAnalytics';
import {
  MyBatchesPage,
  MyLearnersPage,
  TrainerDashboard,
  TrainerMarkAttendancePage,
  TrainerReportsHubPage,
} from './pages/trainer/TrainerPages';
import {
  ApplyLeavePage,
  AttendanceCalendarPage,
  LearnerDashboard,
  MyAttendancePage,
  MyLeaveApplicationsPage,
} from './pages/learner/LearnerPages';

const RootRedirect: React.FC = () => {
  const { user, isLoading, roleHomePath } = useAuth();
  if (isLoading) return null;
  return <Navigate to={user ? roleHomePath(user.role) : '/login'} replace />;
};

export const App: React.FC = () => (
  <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
    <Route path="/reset-password" element={<ResetPasswordPage />} />
    <Route path="/oauth/callback" element={<OAuthCallbackPage />} />

    <Route element={<ProtectedRoute />}>
      <Route path="/profile" element={<ProfilePage />} />
      <Route path="/change-password" element={<ChangePasswordPage />} />
      <Route path="/notifications" element={<NotificationsPage />} />
    </Route>

    <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
      <Route path="/admin/dashboard" element={<AdminDashboard />} />
      <Route path="/admin/batches" element={<BatchManagement />} />
      <Route path="/admin/trainers" element={<TrainerManagement />} />
      <Route path="/admin/learners" element={<LearnerManagement />} />
      <Route path="/admin/assignments" element={<BatchAssignments />} />
      <Route path="/admin/attendance/mark" element={<AttendanceManagement />} />
      <Route path="/admin/attendance/history" element={<AttendanceHistoryPage roleScope="admin" />} />
      <Route path="/admin/attendance/corrections" element={<AttendanceCorrectionsPage />} />
      <Route path="/admin/holidays" element={<HolidayManagement />} />
      <Route path="/admin/leaves/requests" element={<LeaveManagementPage mode="requests" roleScope="admin" />} />
      <Route path="/admin/leaves/history" element={<LeaveManagementPage mode="history" roleScope="admin" />} />
      <Route path="/admin/reports/daily" element={<DailyReportsPage />} />
      <Route path="/admin/reports/monthly" element={<MonthlyReportsPage />} />
      <Route path="/admin/reports/individual" element={<IndividualReportsPage />} />
      <Route path="/admin/reports/batches" element={<BatchReportsPage />} />
      <Route path="/admin/reports/analytics" element={<AttendanceAnalyticsPage />} />
      <Route path="/admin/audit-logs" element={<AuditLogsPage />} />
      <Route path="/admin/settings" element={<SettingsPage />} />
      <Route path="/admin/api-docs" element={<ApiDocumentationPage />} />
    </Route>

    <Route element={<ProtectedRoute allowedRoles={['trainer']} />}>
      <Route path="/trainer/dashboard" element={<TrainerDashboard />} />
      <Route path="/trainer/batches" element={<MyBatchesPage />} />
      <Route path="/trainer/learners" element={<MyLearnersPage />} />
      <Route path="/trainer/attendance/mark" element={<TrainerMarkAttendancePage />} />
      <Route path="/trainer/attendance/history" element={<AttendanceHistoryPage roleScope="trainer" />} />
      <Route path="/trainer/leaves/requests" element={<LeaveManagementPage mode="requests" roleScope="trainer" />} />
      <Route path="/trainer/leaves/history" element={<LeaveManagementPage mode="history" roleScope="trainer" />} />
      <Route path="/trainer/reports" element={<TrainerReportsHubPage />} />
    </Route>

    <Route element={<ProtectedRoute allowedRoles={['learner']} />}>
      <Route path="/learner/dashboard" element={<LearnerDashboard />} />
      <Route path="/learner/attendance" element={<MyAttendancePage />} />
      <Route path="/learner/calendar" element={<AttendanceCalendarPage />} />
      <Route path="/learner/leaves/apply" element={<ApplyLeavePage />} />
      <Route path="/learner/leaves" element={<MyLeaveApplicationsPage />} />
    </Route>

    <Route path="/" element={<RootRedirect />} />
    <Route path="*" element={<RootRedirect />} />
  </Routes>
);

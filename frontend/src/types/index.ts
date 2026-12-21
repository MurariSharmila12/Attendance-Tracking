export type UserRole = 'admin' | 'trainer' | 'learner';

export interface UserProfile {
  id: number;
  email: string;
  username: string;
  full_name: string;
  mobile_number?: string | null;
  role: UserRole;
  role_display_name: string;
  status: 'active' | 'inactive';
  is_demo?: boolean;
  last_login_at?: string | null;
  trainer_id?: number | null;
  trainer_code?: string | null;
  specialization?: string | null;
  learner_id?: number | null;
  learner_code?: string | null;
  active_batch_id?: number | null;
  active_batch_name?: string | null;
  course_name?: string | null;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in_minutes: number;
  user: UserProfile;
}

export type AttendanceStatus =
  | 'present'
  | 'absent'
  | 'late'
  | 'on_leave'
  | 'pending_leave'
  | 'holiday'
  | 'non_working'
  | 'unmarked'
  | 'future'
  | 'not_enrolled';

export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface AttendanceMetrics {
  total_working_days: number;
  present_days: number;
  late_days: number;
  absent_days: number;
  approved_leave_days: number;
  countable_working_days: number;
  pending_leave_days: number;
  unmarked_days: number;
  attended_days: number;
  attendance_percentage: number | null;
  percentage_display: string;
  is_provisional: boolean;
}

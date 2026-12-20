export interface LeaveDocumentRow {
  id: number;
  original_filename: string;
  mime_type?: string;
  file_size_bytes?: number;
  uploaded_at?: string;
}

export interface LeaveApprovalRow {
  id: number;
  action: string;
  acted_by_name: string;
  remarks?: string | null;
  acted_at: string;
}

export interface LeaveItem {
  id: number;
  learner_id: number;
  learner_code: string;
  learner_name: string;
  applicant_role?: string;
  batch_id: number;
  batch_name: string;
  leave_type: 'full_day' | 'half_day' | string;
  half_day_session?: string | null;
  from_date: string;
  to_date: string;
  leave_days: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | string;
  submitted_at: string;
  decided_by_name?: string | null;
  decided_at?: string | null;
  reviewer_remarks?: string | null;
  documents: LeaveDocumentRow[];
  approval_history: LeaveApprovalRow[];
}

export function formatLeaveRequestId(id: number): string {
  return `LV-${String(id).padStart(4, '0')}`;
}

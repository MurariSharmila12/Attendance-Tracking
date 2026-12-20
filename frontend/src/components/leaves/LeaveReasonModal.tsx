import React, { useEffect, useState } from 'react';
import { Download, Eye, FileText, Image as ImageIcon, Paperclip, X } from 'lucide-react';
import { Modal } from '../common/Feedback';
import { LeaveStatusBadge } from './LeaveStatusBadge';
import { formatLeaveRequestId, LeaveDocumentRow, LeaveItem } from './types';
import { formatDateTime, formatReadableDate } from '../../utils/date';
import { getApiBaseUrl, STORAGE_ACCESS_KEY } from '../../services/api';
import { useToast } from '../common/ToastProvider';

interface LeaveReasonModalProps {
  item: LeaveItem | null;
  onClose: () => void;
}

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return 'Unknown size';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileTypeLabel(doc: LeaveDocumentRow): string {
  const mime = (doc.mime_type || '').toLowerCase();
  const ext = doc.original_filename.split('.').pop()?.toUpperCase() || '';
  if (mime.includes('pdf') || ext === 'PDF') return 'PDF Document';
  if (mime.startsWith('image/') || ['PNG', 'JPG', 'JPEG', 'WEBP'].includes(ext)) {
    return `${ext || 'Image'} File`;
  }
  return ext ? `${ext} Document` : 'Document';
}

function isPreviewableImage(doc: LeaveDocumentRow): boolean {
  const mime = (doc.mime_type || '').toLowerCase();
  const ext = doc.original_filename.split('.').pop()?.toLowerCase() || '';
  return mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(ext);
}

function isPreviewablePdf(doc: LeaveDocumentRow): boolean {
  const mime = (doc.mime_type || '').toLowerCase();
  const ext = doc.original_filename.split('.').pop()?.toLowerCase() || '';
  return mime.includes('pdf') || ext === 'pdf';
}

export const LeaveReasonModal: React.FC<LeaveReasonModalProps> = ({ item, onClose }) => {
  const { showToast } = useToast();
  const [previewDoc, setPreviewDoc] = useState<LeaveDocumentRow | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    setPreviewDoc(null);
    setPreviewError(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [item?.id]);

  const fetchDocumentBlob = async (leaveId: number, docId: number): Promise<Blob> => {
    const token = localStorage.getItem(STORAGE_ACCESS_KEY);
    const res = await fetch(`${getApiBaseUrl()}/leaves/${leaveId}/documents/${docId}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error(
        res.status === 404
          ? 'Supporting document file could not be found on the server.'
          : res.status === 403
            ? 'You do not have permission to view this supporting document.'
            : 'Unable to retrieve supporting document.'
      );
    }
    return res.blob();
  };

  const handleDownload = async (leaveId: number, doc: LeaveDocumentRow) => {
    try {
      const blob = await fetchDocumentBlob(leaveId, doc.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.original_filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to download document', 'error');
    }
  };

  const handlePreview = async (leaveId: number, doc: LeaveDocumentRow) => {
    setPreviewDoc(doc);
    setPreviewError(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });

    if (!isPreviewablePdf(doc) && !isPreviewableImage(doc)) {
      setPreviewError(
        'In-browser preview is not supported for this file format. Use the Download button to open it locally.'
      );
      return;
    }

    setPreviewLoading(true);
    try {
      const blob = await fetchDocumentBlob(leaveId, doc.id);
      const typedBlob = doc.mime_type ? new Blob([blob], { type: doc.mime_type }) : blob;
      const url = URL.createObjectURL(typedBlob);
      setPreviewUrl(url);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Unable to load document preview.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const closePreview = () => {
    setPreviewDoc(null);
    setPreviewError(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  };

  const isPending = item?.status === 'pending';
  const reviewedByText = isPending
    ? 'Not reviewed yet'
    : item?.decided_by_name || 'Not available';
  const reviewedOnText = isPending
    ? 'Not reviewed yet'
    : item?.decided_at
      ? formatDateTime(item.decided_at)
      : 'Not available';

  return (
    <Modal
      open={Boolean(item)}
      onClose={onClose}
      title="Leave Request Details"
      subtitle={item ? `Request ${formatLeaveRequestId(item.id)} · ${item.learner_name}` : ''}
      maxWidth={previewDoc ? 'max-w-3xl' : 'max-w-xl'}
    >
      {item && (
        <div className="space-y-4 text-sm">
          {/* 1. Leave Request Information */}
          <div className="rounded-xl bg-slate-50 border border-borderSoft p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <span className="text-muted block">Applicant</span>
              <strong className="text-ink">{item.learner_name}</strong>
            </div>
            <div>
              <span className="text-muted block">Role</span>
              <strong className="text-ink">{item.applicant_role || 'Learner'}</strong>
            </div>
            <div>
              <span className="text-muted block">Leave Type</span>
              <strong className="text-ink capitalize">{item.leave_type.replace('_', ' ')}</strong>
            </div>
            <div>
              <span className="text-muted block">Status</span>
              <div className="mt-0.5">
                <LeaveStatusBadge status={item.status} />
              </div>
            </div>
            <div>
              <span className="text-muted block">Start Date</span>
              <strong className="text-ink">{formatReadableDate(item.from_date)}</strong>
            </div>
            <div>
              <span className="text-muted block">End Date</span>
              <strong className="text-ink">{formatReadableDate(item.to_date)}</strong>
            </div>
            <div>
              <span className="text-muted block">Number of Days</span>
              <strong className="text-ink">{item.leave_days} day(s)</strong>
            </div>
            <div>
              <span className="text-muted block">Submitted On</span>
              <strong className="text-ink">{formatDateTime(item.submitted_at)}</strong>
            </div>
          </div>

          {/* 2. Reason for Leave */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted mb-1.5">
              Reason for Leave
            </h4>
            <p className="rounded-xl border border-borderSoft bg-white p-3.5 text-sm text-ink leading-relaxed whitespace-pre-wrap">
              {item.reason?.trim() ? item.reason : 'No reason provided.'}
            </p>
          </div>

          {/* 3. Supporting Documents */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted mb-1.5 flex items-center gap-1.5">
              <Paperclip className="h-3.5 w-3.5" /> Supporting Documents ({item.documents?.length || 0})
            </h4>

            {!item.documents?.length ? (
              <p className="rounded-xl border border-dashed border-borderSoft bg-slate-50/50 px-3.5 py-2.5 text-xs text-muted">
                No supporting documents attached.
              </p>
            ) : (
              <div className="space-y-2">
                {item.documents.map((doc) => {
                  const isImg = isPreviewableImage(doc);
                  const activePreview = previewDoc?.id === doc.id;
                  return (
                    <div
                      key={doc.id}
                      className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-3 transition ${
                        activePreview
                          ? 'border-[#1D2B7B]/40 bg-[#EFF6FF]/60'
                          : 'border-borderSoft bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-9 w-9 rounded-lg bg-lightBlueBg text-[#1D2B7B] flex items-center justify-center shrink-0">
                          {isImg ? <ImageIcon className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-ink truncate">
                            {doc.original_filename}
                          </p>
                          <p className="text-[11px] text-muted">
                            {getFileTypeLabel(doc)} · {formatFileSize(doc.file_size_bytes)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handlePreview(item.id, doc)}
                          className="inline-flex items-center gap-1 rounded-lg bg-lightBlueBg px-2.5 py-1.5 text-xs font-semibold text-academic hover:bg-blue-100 transition"
                        >
                          <Eye className="h-3.5 w-3.5" /> View
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(item.id, doc)}
                          className="inline-flex items-center gap-1 rounded-lg border border-borderSoft bg-white px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-slate-50 transition"
                        >
                          <Download className="h-3.5 w-3.5" /> Download
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Embedded Live Document Preview */}
            {previewDoc && (
              <div className="mt-3 rounded-xl border border-borderSoft bg-slate-50 overflow-hidden">
                <div className="flex items-center justify-between px-3.5 py-2 border-b border-borderSoft bg-white">
                  <span className="text-xs font-semibold text-ink truncate">
                    Preview: {previewDoc.original_filename}
                  </span>
                  <button
                    type="button"
                    onClick={closePreview}
                    aria-label="Close preview"
                    className="rounded-md p-1 text-muted hover:bg-slate-100 hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {previewLoading ? (
                  <div className="p-8 text-center text-xs text-muted">Loading document preview...</div>
                ) : previewError ? (
                  <div className="p-5 text-center space-y-2">
                    <p className="text-xs text-[#DC2626] font-medium">{previewError}</p>
                    <button
                      type="button"
                      onClick={() => handleDownload(item.id, previewDoc)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D2B7B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#162361]"
                    >
                      <Download className="h-3.5 w-3.5" /> Download File
                    </button>
                  </div>
                ) : previewUrl && isPreviewablePdf(previewDoc) ? (
                  <iframe
                    src={previewUrl}
                    title={previewDoc.original_filename}
                    className="w-full h-[380px] bg-white"
                  />
                ) : previewUrl && isPreviewableImage(previewDoc) ? (
                  <div className="p-3 flex justify-center bg-slate-100">
                    <img
                      src={previewUrl}
                      alt={previewDoc.original_filename}
                      className="max-h-[380px] w-auto object-contain rounded-lg shadow-xs"
                    />
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {/* 4. Review Information */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted mb-1.5">
              Review Information
            </h4>
            <div className="rounded-xl border border-borderSoft bg-slate-50/70 p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="text-muted">
                  Reviewed By: <strong className="text-ink">{reviewedByText}</strong>
                </span>
                <span className="text-muted">
                  Reviewed On: <strong className="text-ink">{reviewedOnText}</strong>
                </span>
              </div>
              <p className="text-ink border-t border-borderSoft pt-2 whitespace-pre-wrap">
                {item.reviewer_remarks?.trim() ? item.reviewer_remarks : 'No remarks provided.'}
              </p>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-borderSoft px-4 py-1.5 text-xs font-semibold text-ink hover:bg-slate-50"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
};

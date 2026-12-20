import React from 'react';
import { StatusBadge } from '../common/StatusBadge';

export const LeaveStatusBadge: React.FC<{ status: string }> = ({ status }) => (
  <StatusBadge status={status} />
);

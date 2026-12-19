import React from 'react';
import caliboAuthLogo from '../../assets/branding/calibo-logo-auth.png';

/**
 * Subtle, non-interactive Calibo brand watermark rendered behind dashboard
 * and management content without affecting layout, readability, or clicks.
 */
export const DashboardWatermark: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      data-testid="dashboard-watermark"
      className="pointer-events-none select-none fixed inset-0 lg:left-[260px] top-16 z-0 flex items-center justify-center overflow-hidden no-print"
    >
      <img
        src={caliboAuthLogo}
        alt=""
        className="w-[260px] sm:w-[340px] lg:w-[400px] h-auto object-contain opacity-[0.045]"
      />
    </div>
  );
};

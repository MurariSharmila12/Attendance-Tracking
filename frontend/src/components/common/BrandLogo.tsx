import React from 'react';
import caliboLogo from '../../assets/branding/calibo-logo.png';
import caliboAuthLogo from '../../assets/branding/calibo-logo-auth.png';

interface BrandLogoProps {
  compact?: boolean;
  variant?: 'sidebar' | 'auth' | 'loading';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  compact = false,
  variant = 'sidebar',
}) => {
  if (variant === 'auth') {
    return (
      <div className="flex items-center justify-center select-none">
        <img
          src={caliboAuthLogo}
          alt="Calibo AI Academy"
          className="h-[52px] sm:h-[58px] lg:h-[62px] w-auto object-contain"
        />
      </div>
    );
  }

  if (variant === 'loading') {
    return (
      <div className="flex flex-col items-center gap-3 select-none">
        <div className="rounded-2xl bg-white p-2.5 shadow-sm border border-[#E2E8F0]">
          <img
            src={caliboLogo}
            alt="Calibo AI Academy"
            className="h-11 w-11 object-contain"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 select-none min-w-0">
      <div className="h-9 w-9 shrink-0 rounded-xl bg-white p-1 flex items-center justify-center shadow-sm">
        <img
          src={caliboLogo}
          alt="Calibo AI Academy"
          className="h-full w-full object-contain"
        />
      </div>
      {!compact && (
        <div className="leading-tight min-w-0">
          <div className="font-semibold text-[14.5px] tracking-tight truncate text-white">
            Attendance Tracking
          </div>
          <div className="text-[11px] font-medium tracking-wide truncate text-blue-200/90">
            Calibo AI Academy
          </div>
        </div>
      )}
    </div>
  );
};

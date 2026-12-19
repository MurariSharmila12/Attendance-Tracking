import React, { useState } from 'react';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { DashboardWatermark } from '../common/DashboardWatermark';

interface AppShellProps {
  title: string;
  breadcrumbs?: Array<{ label: string; to?: string }>;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  title,
  breadcrumbs = [{ label: 'Home' }, { label: title }],
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-pageBg flex">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          collapsed ? 'lg:pl-[72px]' : 'lg:pl-[260px]'
        }`}
      >
        <TopBar
          title={title}
          breadcrumbs={breadcrumbs}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />
        <main className="relative flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          <DashboardWatermark />
          <div className="relative z-10 space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
};

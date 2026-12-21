import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, ChevronDown, ChevronLeft, ChevronRight, LogOut, UserCircle, X } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import {
  ADMIN_NAV_CATEGORIES,
  LEARNER_NAV_CATEGORIES,
  TRAINER_NAV_CATEGORIES,
  AdminNavCategory,
  isCategoryActive,
} from './adminNavConfig';

interface AdminSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  role?: 'admin' | 'trainer' | 'learner';
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  role = 'admin',
}) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const NAV =
    role === 'trainer'
      ? TRAINER_NAV_CATEGORIES
      : role === 'learner'
        ? LEARNER_NAV_CATEGORIES
        : ADMIN_NAV_CATEGORIES;
  const navLabel =
    role === 'trainer' ? 'Trainer' : role === 'learner' ? 'Learner' : 'Administrator';

  const findActiveExpandableId = (pathname: string): string | null => {
    const match = NAV.find((c) => !c.directTo && c.items && isCategoryActive(c, pathname));
    return match ? match.id : null;
  };

  const [expandedId, setExpandedId] = useState<string | null>(() =>
    findActiveExpandableId(location.pathname)
  );

  // Sync accordion expansion when route changes (e.g., clicking Dashboard/Attendance/Settings collapses Academics)
  useEffect(() => {
    setExpandedId(findActiveExpandableId(location.pathname));
  }, [location.pathname, role]);

  const { data: pendingLeaveData } = useQuery({
    queryKey: ['sidebar-pending-leave-count', role],
    queryFn: async () => {
      const res = await api.get<{ total: number }>('/leaves?status=pending&page=1&page_size=1');
      return res.data;
    },
    staleTime: 30000,
    refetchInterval: 60000,
    enabled: Boolean(user) && role !== 'learner',
  });

  const pendingLeaveCount = pendingLeaveData?.total ?? 0;

  const handleCategoryClick = (category: AdminNavCategory) => {
    if (collapsed) {
      onToggleCollapse();
      setExpandedId(category.id);
      return;
    }
    setExpandedId((prev) => (prev === category.id ? null : category.id));
  };

  const renderNavList = (isMobile: boolean) => (
    <ul className="space-y-1">
      {NAV.map((category) => {
        const Icon = category.icon;
        const active = isCategoryActive(category, location.pathname);
        const isExpanded = (!collapsed || isMobile) && expandedId === category.id;
        const badgeCount = category.id === 'leave-management' ? pendingLeaveCount : 0;

        if (category.directTo) {
          return (
            <li key={category.id}>
              <Link
                to={category.directTo}
                onClick={() => {
                  setExpandedId(null);
                  if (isMobile) onCloseMobile();
                }}
                title={collapsed && !isMobile ? category.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`relative flex items-center gap-2.5 rounded-[10px] px-2.5 h-[42px] text-[13.5px] font-medium transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[#13B5B1]/60 ${
                  active
                    ? 'bg-[#1D2B7B] text-white shadow-sm'
                    : 'text-[#C6D4F0] hover:bg-white/10 hover:text-white'
                } ${collapsed && !isMobile ? 'justify-center px-0' : ''}`}
              >
                {active && (!collapsed || isMobile) && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#13B5B1]"
                  />
                )}
                <Icon className="h-[18px] w-[18px] shrink-0" />
                {(!collapsed || isMobile) && <span className="truncate">{category.label}</span>}
              </Link>
            </li>
          );
        }

        return (
          <li key={category.id}>
            <button
              type="button"
              onClick={() => handleCategoryClick(category)}
              title={collapsed && !isMobile ? category.label : undefined}
              aria-expanded={isExpanded}
              aria-controls={`${isMobile ? 'mobile-' : ''}sidebar-group-${category.id}`}
              className={`relative w-full flex items-center justify-between gap-1 rounded-[10px] px-2.5 h-[42px] text-[13.5px] font-medium transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[#13B5B1]/60 ${
                active || isExpanded
                  ? 'bg-[#1D2B7B] text-white shadow-sm'
                  : 'text-[#C6D4F0] hover:bg-white/10 hover:text-white'
              } ${collapsed && !isMobile ? 'justify-center px-0' : ''}`}
            >
              {active && (!collapsed || isMobile) && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#13B5B1]"
                />
              )}
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="h-[18px] w-[18px] shrink-0" />
                {(!collapsed || isMobile) && <span className="truncate">{category.label}</span>}
              </span>
              {(!collapsed || isMobile) && (
                <span className="flex items-center gap-1.5 shrink-0">
                  {badgeCount > 0 && (
                    <span
                      aria-label={`${badgeCount} pending leave requests`}
                      className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#13B5B1] text-white text-[11px] font-semibold tabular-nums"
                    >
                      {badgeCount}
                    </span>
                  )}
                  <ChevronDown
                    className={`h-4 w-4 text-[#C6D4F0] transition-transform duration-200 ${
                      isExpanded ? 'rotate-180 text-white' : ''
                    }`}
                  />
                </span>
              )}
              {collapsed && !isMobile && badgeCount > 0 && (
                <span
                  aria-label={`${badgeCount} pending leave requests`}
                  className="absolute top-1.5 right-2 h-2 w-2 rounded-full bg-[#13B5B1]"
                />
              )}
            </button>

            {isExpanded && category.items && (
              <ul
                id={`${isMobile ? 'mobile-' : ''}sidebar-group-${category.id}`}
                className="mt-1 ml-4 pl-3 border-l border-white/15 space-y-0.5 transition-all duration-200"
              >
                {category.items.map((sub) => {
                  const SubIcon = sub.icon;
                  const subActive =
                    location.pathname === sub.to || location.pathname.startsWith(`${sub.to}/`);
                  return (
                    <li key={sub.to}>
                      <NavLink
                        to={sub.to}
                        onClick={() => {
                          if (isMobile) onCloseMobile();
                        }}
                        aria-current={subActive ? 'page' : undefined}
                        className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] font-medium transition-colors ${
                          subActive
                            ? 'bg-white/15 text-white font-semibold'
                            : 'text-[#C6D4F0]/90 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <SubIcon
                          className={`h-[15px] w-[15px] shrink-0 ${
                            subActive ? 'text-[#13B5B1]' : 'text-[#C6D4F0]/80'
                          }`}
                        />
                        <span className="truncate">{sub.label}</span>
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );

  const renderContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[#14245A] text-white select-none">
      <div className="flex items-center justify-between px-4 h-16 border-b border-white/10 shrink-0">
        <BrandLogo compact={!isMobile && collapsed} />
        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-[#C6D4F0] hover:bg-white/10 hover:text-white"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleCollapse}
            className="hidden lg:inline-flex rounded-lg p-1.5 text-[#C6D4F0] hover:bg-white/10 hover:text-white transition focus:outline-none focus:ring-2 focus:ring-[#13B5B1]/60"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav
        className="flex-1 overflow-y-auto px-3 py-3"
        aria-label={isMobile ? `Mobile ${navLabel.toLowerCase()} navigation` : `${navLabel} navigation`}
      >
        {renderNavList(isMobile)}
      </nav>

      <div className="border-t border-white/10 p-3 shrink-0 space-y-1">
        {role === 'admin' && (
          <Link
            to="/admin/api-docs"
            onClick={() => {
              if (isMobile) onCloseMobile();
            }}
            title={collapsed && !isMobile ? 'API Documentation' : undefined}
            aria-current={location.pathname === '/admin/api-docs' ? 'page' : undefined}
            className={`relative flex items-center gap-2.5 rounded-[10px] px-2.5 h-[40px] text-[13.5px] font-medium transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[#13B5B1]/60 ${
              location.pathname === '/admin/api-docs'
                ? 'bg-[#1D2B7B] text-white shadow-sm'
                : 'text-[#C6D4F0] hover:bg-white/10 hover:text-white'
            } ${collapsed && !isMobile ? 'justify-center px-0' : ''}`}
          >
            {location.pathname === '/admin/api-docs' && (!collapsed || isMobile) && (
              <span
                aria-hidden="true"
                className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#13B5B1]"
              />
            )}
            <BookOpen className="h-[18px] w-[18px] shrink-0" />
            {(!collapsed || isMobile) && <span>API Documentation</span>}
          </Link>
        )}
        <Link
          to="/profile"
          onClick={() => {
            if (isMobile) onCloseMobile();
          }}
          title={collapsed && !isMobile ? 'My Profile' : undefined}
          aria-current={location.pathname === '/profile' ? 'page' : undefined}
          className={`relative flex items-center gap-2.5 rounded-[10px] px-2.5 h-[40px] text-[13.5px] font-medium transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-[#13B5B1]/60 ${
            location.pathname === '/profile'
              ? 'bg-[#1D2B7B] text-white shadow-sm'
              : 'text-[#C6D4F0] hover:bg-white/10 hover:text-white'
          } ${collapsed && !isMobile ? 'justify-center px-0' : ''}`}
        >
          {location.pathname === '/profile' && (!collapsed || isMobile) && (
            <span
              aria-hidden="true"
              className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#13B5B1]"
            />
          )}
          <UserCircle className="h-[18px] w-[18px] shrink-0" />
          {(!collapsed || isMobile) && <span>My Profile</span>}
        </Link>
        <button
          type="button"
          onClick={logout}
          title={collapsed && !isMobile ? 'Logout' : undefined}
          className={`w-full flex items-center gap-2.5 rounded-[10px] px-2.5 h-[40px] text-[13.5px] font-medium text-[#C6D4F0] hover:bg-red-500/20 hover:text-red-200 transition focus:outline-none focus:ring-2 focus:ring-red-400/50 ${
            collapsed && !isMobile ? 'justify-center px-0' : ''
          }`}
        >
          <LogOut className="h-[18px] w-[18px] shrink-0" />
          {(!collapsed || isMobile) && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden lg:block fixed inset-y-0 left-0 z-30 transition-all duration-200 border-r border-[#14245A]/30 ${
          collapsed ? 'w-[72px]' : 'w-[260px]'
        }`}
      >
        {renderContent(false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-[#14245A]/55" onClick={onCloseMobile} />
          <aside className="relative w-64 max-w-[82vw] h-full z-10 shadow-2xl">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};

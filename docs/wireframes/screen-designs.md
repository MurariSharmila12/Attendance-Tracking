# UI Wireframes & Design System Specification

## 1. Visual System Tokens
- **Primary Navy:** `#142D50` | **Academic Blue:** `#2563EB` | **Secondary Indigo:** `#4F46E5` | **Teal Accent:** `#0D9488`
- **Page Background:** `#F5F7FB` | **Card Surface:** `#FFFFFF` | **Light Blue Tint:** `#EFF6FF`
- **Text Primary:** `#172033` | **Text Secondary:** `#64748B` | **Border:** `#E2E8F0`
- **Typography:** `Inter` / `Plus Jakarta Sans` (`tabular-nums` for percentages, IDs, and date columns)
- **Spacing & Radii:** 8px grid, `12px–16px` card radius, `150–250ms` transitions, Lucide icons only (zero emojis).

## 2. Screen Layout Architecture
1. **Login Page (Two-Column Split):**
   - Left (`#142D50`): Calibo AI Academy geometric SVG brand mark (mortarboard + calendar + checkmark), subtle geometric mesh, heading *"Academic progress starts with everyday attendance."*
   - Right (`#FFFFFF`): Welcome Back card, Email/Username, Password with eye toggle, Remember Me, Forgot Password link, Sign In CTA, inline validation & error banner.
2. **Authenticated App Shell:**
   - **Desktop Sidebar (`252px` expanded / `72px` collapsed):** Brand header, grouped navigation links (role-specific), active pill indicator, bottom user profile & logout. Mobile converts to a slide-over drawer.
   - **Top Bar (`64px`):** Page title + breadcrumb trail, `Asia/Kolkata` date pill, notification bell with live unread badge + dropdown, user avatar + role badge + profile/password/logout menu.
3. **Admin Dashboard:** 8 KPI cards (`4x2` desktop, `2x4` tablet, `1x8` mobile) -> Attendance Trends (`7d / 30d / Monthly`) + Today's Overview Donut -> Batch-wise Horizontal Bar + Monthly Stacked Bar -> Pending Leave Table + Recent Activity Feed + Quick Actions.
4. **Trainer Daily Attendance Screen:** Top filter card (Assigned Batch searchable select + IST Date picker + Holiday/Non-working indicator) -> Bulk toolbar (`Mark All Present`, `Clear Unsaved`, Search, Status filter) -> Live summary strip (`Total / Present / Absent / Late / Approved Leave / Pending Leave / Unmarked`) -> Interactive segmented status table (`P / A / L / Leave`) -> Sticky footer with unsaved changes indicator & confirmation modal.
5. **Learner Attendance Calendar & Leave Flow:** Interactive monthly grid with color-coded day cells, prev/next/today/month/year controls, legend, monthly summary cards, and clickable day detail drawer.

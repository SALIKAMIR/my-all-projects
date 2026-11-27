# ESSENZIAT WORKSPACE — Transformation Plan

## Overview
Transform the existing HRMS + Project Management monorepo into a premium grayish professional SaaS product, remove the login system, and redesign the dashboard with real data only.

## Phases

### PHASE 1 — Source-code and feature inspection (IN PROGRESS)
- [x] Explored monorepo structure (packages/client, packages/server, packages/shared)
- [x] Mapped all API routes and frontend components
- [x] Identified authentication system dependencies
- [x] Documented current data flow and persistence layer

### PHASE 2 — Feature classification (TODO)
- Classify every feature as Keep/Improve/Remove
- Identify duplicates and redundant functionality
- Map feature dependencies

### PHASE 3 — Authentication removal (TODO)
- Remove AuthModal component
- Remove authStore
- Remove all auth-dependent UI
- Remove /api/v1/auth routes (keep infrastructure-level protection)
- Remove token dependencies from client

### PHASE 4 — Design system establishment (TODO)
- Define 4 background tones: #17191B, #24272A, #303437, #414548
- Define 3 accent colours: #A3B18A (Muted Sage), #C5A77B (Warm Sand), #E5E5E0 (Soft Ivory)
- Create CSS token layer
- Remove all blue from theme

### PHASE 5 — Visual redesign (TODO)
- Redesign sidebar, header, navigation
- Update all cards, tables, forms
- Apply consistent spacing and typography
- Remove timer from dashboard

### PHASE 6 — Dashboard timer removal (TODO)
- Remove timer state from App.tsx
- Remove timer controls from Topbar
- Remove localStorage timer keys

### PHASE 7 — Dashboard redesign (TODO)
- Create modular chart components
- Use real data only
- Redesign metrics and sections
- Remove fabricated values

### PHASE 8 — HRMS improvements (TODO)
- Improve employee directory
- Improve employee profiles
- Improve leave workflows
- Improve attendance tracking

### PHASE 9 — Project management improvements (TODO)
- Improve project creation/details
- Improve task management
- Improve timesheets
- Improve Kanban board

### PHASE 10 — Integration (TODO)
- Connect HRMS and PM systems
- Ensure employee-project relationships work
- Consistent IDs and relationships

### PHASE 11 — Backend and database reliability (TODO)
- Fix persistence issues
- Ensure restart survival
- Repair any broken endpoints
- Validate data relationships

### PHASE 12 — Testing and verification (TODO)
- Run all tests
- Verify dashboard opens without login
- Verify navigation works
- Verify HRMS and PM workflows

### PHASE 13 — Fix all discovered errors (TODO)
- Fix any TypeScript errors
- Fix any broken imports
- Fix build issues

### PHASE 14 — Production build and final verification (TODO)
- Run npm run build
- Verify no blue colours remain
- Verify production build succeeds
- Final browser verification

## Design System

### Background Colours (exactly 4)
1. Deep Charcoal: #17191B (45%)
2. Graphite: #24272A (30%)
3. Slate Gray: #303437 (17%)
4. Soft Gray: #414548 (8%)

### Accent Colours (exactly 3)
1. Muted Sage: #A3B18A (primary actions, positive indicators, selected states)
2. Warm Sand: #C5A77B (secondary highlights, attention indicators)
3. Soft Ivory: #E5E5E0 (important text, subtle emphasis, selected UI elements)

### No blue anywhere in the application theme

## Features

### To Remove
- Login page (AuthModal)
- Registration page
- Forgot password interface
- Reset password screen
- Login buttons and authentication prompts
- Timer-like component on dashboard
- Any blue colour in the theme
- Fake/synthetic dashboard values
- Unnecessary authentication navigation
- Login-dependent UI restrictions
- Obsolescent demo/placeholder functionality

### To Keep (Core Functionality)
- Employee directory and profiles
- Attendance check-in/check-out
- Leave request and approval workflow
- Payroll calculations (Indian statutory)
- Project creation and details
- Task management with status tracking
- Kanban board with drag-and-drop
- Timesheet submission and approval
- Reports and CSV exports
- Real data persistence
- Multi-tenant organization support

### To Improve
- Dashboard visual design and modularity
- Chart components (separate reusable units)
- Sidebar responsive behavior
- Form validation and UX
- Table readability
- Component consistency
- Integration between HRMS and PM

## Success Criteria
1. Application opens directly on dashboard without login
2. All legitimate modules accessible
3. No authentication-dependent UI remains
4. Production build succeeds
5. All 12+ tests pass
6. No blue in visual theme
7. Exactly 4 background tones, exactly 3 accent colours
8. Dashboard uses real data only
9. No timer component
10. No fabricated analytics values
11. All visible controls work
12. Responsive on desktop and mobile
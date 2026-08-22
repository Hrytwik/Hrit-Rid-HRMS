# Dayflow — Architecture

Dayflow is a Human Resource Management System covering authentication, role-based
access, employee profiles, attendance tracking, leave/time-off management, and
payroll visibility. This document is the shared foundation for the build — read
this before picking up a task.

## Design principles

- Standalone web app with its own backend and its own PostgreSQL database — no
  backend-as-a-service (Firebase/Supabase/etc.), no static/mock data in the final
  build.
- Every mutating request is validated server-side with a clear, field-level error
  message on failure — never a silent or generic failure.
- Single `main` branch, everyone commits their own work.

## Tech stack

| Layer     | Choice                          |
|-----------|----------------------------------|
| Frontend  | React (Vite) + Tailwind CSS      |
| Backend   | Node.js + Express                |
| Database  | PostgreSQL (local)               |
| ORM       | Prisma                           |
| Auth      | JWT in an httpOnly cookie        |
| File storage | Local disk (`multer`), path stored in Postgres |

## Repository structure

```
Hrit-Rid-HRMS/
├── client/                 # React app
└── server/
    ├── prisma/              # schema.prisma + migrations + seed script
    ├── src/
    │   ├── routes/
    │   ├── controllers/
    │   ├── middleware/       # requireAuth, requireRole, error handler
    │   ├── lib/               # payroll calculator, login-id generator, etc.
    │   └── uploads/           # multer-stored files (gitignored)
    └── ...
```

The two apps run as separate dev processes and talk over `/api/*` REST endpoints.

## Account model

There is no open self-registration. Only an Admin/HR user can create an employee
account. On creation:

- A **Login ID** is auto-generated: `DF` + first 2 letters of first name + first
  2 letters of last name + 4-digit year of joining + 4-digit serial number for
  that year (e.g. `DFHRBA20260001`).
- An initial password is auto-generated and shown once to the admin to relay to
  the employee.
- The employee can change their password after first login (Security tab).
- The very first Admin account is created by a Prisma seed script, not through
  the UI.

Login accepts either the Login ID or the employee's email address, plus password.

## Roles

Two roles: `ADMIN` (Admin/HR Officer — manage employees, approve leave/attendance,
view and edit payroll) and `EMPLOYEE` (own profile/attendance/leave/salary view,
limited self-edit). There is one landing area after login — an employee directory
plus Attendance/Time Off tabs — the same pages for both roles, gated by role: an
Employee sees their own data, an Admin sees everyone's and gets extra actions
(approve/reject, edit salary, edit any profile).

## Data model

```prisma
enum Role            { ADMIN EMPLOYEE }
enum AttendanceStatus { PRESENT ABSENT HALF_DAY LEAVE OFF }
enum LeaveType        { PAID SICK UNPAID }
enum LeaveStatus      { PENDING APPROVED REJECTED }
enum ComponentType     { FIXED PERCENT_OF_WAGE PERCENT_OF_BASIC REMAINDER }
enum ComponentCategory { EARNING PF_EMPLOYEE PF_EMPLOYER DEDUCTION }

model Employee {
  id                   String   @id @default(uuid())
  loginId              String   @unique
  email                String   @unique
  personalEmail        String?
  passwordHash         String
  role                 Role     @default(EMPLOYEE)

  firstName            String
  lastName             String
  phone                String?
  address              String?
  officeLocation       String?
  dob                  DateTime?
  gender               String?
  nationality          String?
  maritalStatus        String?
  dateOfJoining         DateTime
  jobTitle             String?
  department           String?
  profilePictureUrl    String?

  panNumber            String?
  uanNumber            String?
  bankAccountNumber    String?
  bankName             String?
  ifscCode             String?

  workingDaysPerWeek   Int      @default(5)
  breakTimeHours       Float?

  twoFactorSecret      String?
  twoFactorEnabled     Boolean  @default(false)

  about                String?
  whatILoveAboutJob    String?
  interestsAndHobbies  String?

  managerId            String?
  manager              Employee?  @relation("ManagerReports", fields: [managerId], references: [id])
  reports              Employee[] @relation("ManagerReports")

  salaryStructure      SalaryStructure?
  attendances          Attendance[]
  leaveRequests        LeaveRequest[]
  leaveAllocations     LeaveAllocation[]
  skills               EmployeeSkill[]
  certifications       EmployeeCertification[]
  documents            Document[]
  activityAsSubject    ActivityLog[] @relation("ActivitySubject")
  activityAsActor      ActivityLog[] @relation("ActivityActor")

  createdAt            DateTime @default(now())
  updatedAt            DateTime @updatedAt
}

model SalaryStructure {
  id           String   @id @default(uuid())
  employeeId   String   @unique
  employee     Employee @relation(fields: [employeeId], references: [id])
  monthlyWage  Decimal
  components   SalaryComponent[]
}

model SalaryComponent {
  id                 String            @id @default(uuid())
  salaryStructureId  String
  salaryStructure    SalaryStructure   @relation(fields: [salaryStructureId], references: [id])
  name               String            // Basic, House Rent Allowance, Standard Allowance,
                                        // Performance Bonus, Leave Travel Allowance, Fixed Allowance,
                                        // Provident Fund, Professional Tax
  type               ComponentType
  category           ComponentCategory
  value              Decimal           // percentage or fixed amount, per `type`
  sortOrder          Int               @default(0)
}

model Attendance {
  id         String            @id @default(uuid())
  employeeId String
  employee   Employee          @relation(fields: [employeeId], references: [id])
  date       DateTime          @db.Date
  checkIn    DateTime?
  checkOut   DateTime?
  status     AttendanceStatus
  extraHours Float?

  @@unique([employeeId, date])
}

model LeaveAllocation {
  id            String    @id @default(uuid())
  employeeId    String
  employee      Employee  @relation(fields: [employeeId], references: [id])
  type          LeaveType
  allocatedDays Float
  validFrom     DateTime
  validTo       DateTime
  grantedBy     String
  createdAt     DateTime  @default(now())
}

model LeaveRequest {
  id            String      @id @default(uuid())
  employeeId    String
  employee      Employee    @relation(fields: [employeeId], references: [id])
  type          LeaveType
  startDate     DateTime
  endDate       DateTime
  remarks       String?
  status        LeaveStatus @default(PENDING)
  adminComment  String?
  attachmentUrl String?     // sick-leave certificate
  reviewedBy    String?
  reviewedAt    DateTime?
  createdAt     DateTime    @default(now())

  @@index([employeeId, status])
}

model EmployeeSkill {
  id         String   @id @default(uuid())
  employeeId String
  employee   Employee @relation(fields: [employeeId], references: [id])
  name       String
}

model EmployeeCertification {
  id            String    @id @default(uuid())
  employeeId    String
  employee      Employee  @relation(fields: [employeeId], references: [id])
  name          String
  issuer        String?
  issuedDate    DateTime?
  credentialUrl String?
}

model Document {
  id         String   @id @default(uuid())
  employeeId String
  employee   Employee @relation(fields: [employeeId], references: [id])
  fileName   String
  fileUrl    String
  docType    String
  uploadedAt DateTime @default(now())
}

model ActivityLog {
  id        String       @id @default(uuid())
  type      ActivityType
  subjectId String
  subject   Employee     @relation("ActivitySubject", fields: [subjectId], references: [id])
  actorId   String
  actor     Employee     @relation("ActivityActor", fields: [actorId], references: [id])
  message   String
  metadata  Json?
  createdAt DateTime     @default(now())

  @@index([subjectId, createdAt])
  @@index([createdAt])
}
```

Notes on the model:

- `Attendance` has a unique constraint on `(employeeId, date)` — one row per
  employee per day, prevents duplicate check-ins.
- `LeaveAllocation` (an admin grants N days of a type, valid for a period) is
  separate from `LeaveRequest` (an employee spends days against their balance).
  These map to two distinct tabs in the product: "Allocation" and "Time Off".
- `SalaryComponent.type = REMAINDER` is used for exactly one component, Fixed
  Allowance: `Fixed Allowance = Wage − sum of all other EARNING components`. All
  other percentage-based components are computed off `Basic`, not off `Wage`
  directly.
- `ComponentCategory` distinguishes earnings (add up to the wage), employee-side
  PF (deducted from net pay), employer-side PF (a company cost only, shown for
  transparency, does not affect employee net pay), and deductions like
  Professional Tax.
- `ActivityLog` is append-only, written by the backend service layer (never the
  client). `subjectId` is who the event is about, `actorId` is who performed it
  — for a self check-in they're the same employee; for a leave approval,
  `actor` is the admin and `subject` is the employee whose leave changed. This
  is the one table that isn't a bare CRUD resource — it exists specifically to
  feed the recent-activity feed and the analytics dashboard's timeline without
  re-deriving "what happened" from scattered `updatedAt` columns, and doubles
  as an audit trail (who approved what, when).

## Analytics dashboard

Read-only, no new mutable state beyond `ActivityLog` — every metric is a live
aggregate query against `Attendance` / `LeaveRequest` / `SalaryStructure`, not
a cached snapshot, so it can't go stale relative to the rest of the app.

- **Attendance trend** — present/absent/half-day counts per day over a date
  range, `GROUP BY date, status` on `Attendance`.
- **Leave summary** — allocated vs. spent days per `LeaveType`, per employee or
  company-wide; spent = approved `LeaveRequest` rows minus each request's
  `(endDate - startDate)`.
- **Payroll cost breakdown** — sum of `SalaryComponent` by `category`
  (`EARNING` / `PF_EMPLOYEE` / `PF_EMPLOYER` / `DEDUCTION`) across all
  employees, admin-only.
- **Recent activity feed** — latest `ActivityLog` rows, scoped to the logged-in
  employee (their own events) on the employee dashboard, or company-wide on
  the admin dashboard.

Admin sees company-wide numbers; an employee sees only their own attendance
trend, their own leave summary, and their own activity feed — no payroll cost
breakdown (that stays admin-only, same rule as salary editing).

## Authentication & authorization

- `POST /api/auth/login` — Login ID or email + password → bcrypt verify → JWT
  issued as an httpOnly, `SameSite=Lax` cookie (~8h expiry).
- `POST /api/auth/logout` — clears the cookie.
- `requireAuth` middleware verifies the JWT and attaches `req.user`.
- `requireRole('ADMIN')` middleware gates admin-only routes (employee creation,
  leave approval, salary editing, etc.)
- `PATCH /api/employees/me/password` — self password change (requires current
  password).
- Rate limiting on the login route.

### Two-factor authentication (TOTP)

Optional, per-employee, self-service — no third-party SMS/email service
involved, just the standard TOTP algorithm (Google Authenticator, Authy,
etc. all work as the authenticator app):

- `POST /api/auth/2fa/setup` (requireAuth) — generates a secret, saves it
  unconfirmed (`twoFactorEnabled` stays `false`), returns a QR code (data URI)
  and the raw secret for manual entry.
- `POST /api/auth/2fa/enable` (requireAuth) — body `{ code }`; verifies the
  6-digit TOTP code against the saved secret, then flips `twoFactorEnabled`
  to `true`.
- `POST /api/auth/2fa/disable` (requireAuth) — body `{ code }`; verifying the
  current code (not just being logged in) is required to turn it back off.
- Login flow changes when `twoFactorEnabled` is `true`: `POST /api/auth/login`
  no longer issues the session cookie after a correct password — it issues a
  short-lived (5min) `twofa_pending` httpOnly cookie and returns
  `{ requires2FA: true }`. The client then calls `POST /api/auth/2fa/verify`
  with the code; only that call issues the real session cookie.
- `twoFactorSecret` is never sent to the client — every employee-returning
  route explicitly omits/strips it alongside `passwordHash`.

## API surface

| Area | Routes |
|------|--------|
| Auth | `POST /api/auth/login`, `POST /api/auth/2fa/verify`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/2fa/setup`, `POST /api/auth/2fa/enable`, `POST /api/auth/2fa/disable` |
| Employees | `GET/POST/PATCH /api/employees` (admin creates/edits any; `PATCH /api/employees/me` lets an employee edit only `address`, `phone`, `profilePictureUrl`) |
| Attendance | `POST /api/attendance/check-in`, `POST /api/attendance/check-out`, `GET /api/attendance` (own, or all for admin) |
| Leave | `GET/POST /api/leave/requests`, `PATCH /api/leave/requests/:id` (approve/reject, admin), `GET/POST /api/leave/allocations` (admin) |
| Salary | `GET /api/salary/:employeeId` (own read-only, or any for admin), `PATCH /api/salary/:employeeId` (admin only) |
| Analytics | `GET /api/analytics/attendance-trend`, `GET /api/analytics/leave-summary`, `GET /api/analytics/payroll-breakdown` (admin only), `GET /api/analytics/activity` (own, or all for admin) |

## Payroll calculation

Computed in this order, on read (not stored as a snapshot unless we later add
payslip history):

1. `Basic = Wage × basicPercent`
2. `HRA`, `Performance Bonus`, `Leave Travel Allowance`, `Standard Allowance` —
   each a percentage of `Basic`
3. `Fixed Allowance = Wage − (Basic + HRA + Standard Allowance + Performance Bonus + LTA)`
4. `PF (employee) = Basic × 12%` — deducted from net pay
5. `PF (employer) = Basic × 12%` — company cost, not deducted from employee net pay
6. `Professional Tax` — fixed ₹200/month, deducted
7. `Net Pay = Wage − PF(employee) − Professional Tax`

**Attendance → payroll link:** payable days for a month = total working days
(from `workingDaysPerWeek`, generalized to any 0-7 value — the first N days of
Mon..Sun count as working days) minus deductions. A day covered by an
**APPROVED** `LeaveRequest` is resolved by that leave's type alone — PAID/SICK
never dock pay, UNPAID always does — regardless of what `Attendance` shows for
that same day. PENDING/REJECTED leave requests never affect payability.
Outside of approved-leave days, an ABSENT or LEAVE-without-approval Attendance
row docks a full day and HALF_DAY docks half a day. Shown as a live computed
figure ("22/24 payable days this month"), not a stored or exportable payslip —
payslip PDF export and other reporting are out of scope for this build.

Note for whoever builds leave-request submission: `LeaveRequest.startDate`/
`endDate` are plain `DateTime` columns (not `@db.Date`), so a date picker that
serializes a local-timezone midnight (a common pattern) can land on the wrong
UTC calendar day under a timezone behind the intended one — construct these as
UTC midnight explicitly, the same discipline `Attendance.date` requires.

## Validation & error handling

- Every mutating route validated server-side (Zod schemas) — a bad email, an
  empty required field, an invalid date range all return `400` with a
  field-level message, never a silent failure.
- Centralized Express error middleware, consistent response shape:
  `{ error: { code, message, field? } }`.

## Testing

- Unit tests on the pure logic: payroll calculator, Login ID generator, payable
  days calculator.
- Integration tests (Supertest, against a dedicated test database reset between
  runs) on: auth success/failure/role-gating, employee CRUD + validation errors,
  attendance check-in/out and the one-row-per-day constraint, the full leave
  request lifecycle, salary edit permissions, an `ActivityLog` row written on
  each of the above.
- Frontend tests (Vitest + React Testing Library) on components with real logic:
  login form, leave request form, check-in/out state, admin approval actions.

## Frontend

Tailwind CSS, plus a small shared component set reused everywhere — `Button`,
`Card`, `Table`, `Modal`, `StatusDot`, `Badge` — so every page shares one visual
language instead of being restyled per-page. One fixed color palette
(primary/success/warning/danger/neutral), with status dots and badges
(Pending/Approved/Rejected, Present/Absent/On Leave) drawn from it consistently.

## Suggested work split

A starting point — adjust freely once you've both read this.

- **Track A — Core & Auth:** Prisma schema + migrations + seed script, auth
  (login/logout/JWT/RBAC middleware), employee CRUD, profile view/edit.
- **Track B — Attendance, Leave & Payroll:** check-in/out, attendance views,
  leave request + allocation flows, approval workflow, salary structure view/edit
  and the payroll calculator.

Both tracks depend on the schema existing first, so start there together, then
split.

`ActivityLog` writes are a one-line call added at the end of each mutation
that already exists in someone's track (check-in writes from Track B,
employee creation writes from Track A) — not a separate task, just a shared
helper (`logActivity(type, subjectId, actorId, message)`) both tracks import.
The analytics dashboard itself (routes + the one frontend page) is a joint
task for the last integration block, once both tracks' tables have real data
to aggregate — see below.

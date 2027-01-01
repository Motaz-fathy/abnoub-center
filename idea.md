Youth Center Platform – Technical Specification
Version 1.0 · Companion to the 6-month digital transformation plan 0. Instructions to the AI builder
Build an internal management platform for an Egyptian youth center (مركز شباب). Follow this specification exactly. Build it phase by phase (section 12); after each phase the app must run, tests must pass, and you stop for review. Do not invent business rules: list open questions instead. No mock screens with buttons that do nothing.
Hard constraints
• Runs fully on a local server inside a LAN, with no internet at runtime.
• No cloud database, hosted auth, CDN, remote fonts, analytics or external API.

• UI is Arabic, RTL. Code, identifiers and comments are English.
• Money is never a floating point number.
• Every permission is enforced on the server.

1. Technology stack
   Layer Choice
   App Next.js (App Router, standalone output), TypeScript strict
   UI Tailwind CSS, shadcn/ui, TanStack Table, Recharts, Cairo font self-hosted
   Client state Zustand for UI state only
   Forms and validation React Hook Form, Zod (shared by client and server)
   Database PostgreSQL 16, Prisma with migrations
   Auth Own implementation: Argon2id, server-side sessions in the database, httpOnly cookie
   Files Local volume /data/uploads, served only through an authorized route
   Deployment Docker Compose, Caddy with internal TLS
   Tests Vitest (unit and integration), Playwright (critical flows)
2. Roles and permissions
   Roles: ADMIN, CHAIRMAN, VICE_CHAIRMAN, EXECUTIVE_DIRECTOR, EMPLOYEE, TREASURER, AUDITOR. An EMPLOYEE gets department permission sets: members, archive, finance entry, storekeeper. A user can hold several.
   Permission keys have the form module.resource.action. Store roles, permissions and their mapping in the database, with these defaults:
   Permission group ADMIN CHAIRMAN VICE EXEC DIR EMPLOYEE (by set) TREASURER AUDITOR
   users and roles manage view view request none none view
   members none view view approve create, edit view view
   finance none final approve approve if delegated review create review, post view
   warehouse none view view approve create view view
   archive none view, annotate view, annotate assign register, follow none view
   tasks and decisions none create, follow create, follow assign update own update own view
   audit log technical only view view own departments none none view
   Rules:
   • ADMIN is technical: no access to financial actions or financial data.
   • Nobody can approve a record they created.
   • Nobody can change their own roles. Every role change is audited.
   • Delegation: the chairman grants the vice chairman approval rights between two dates.
   • AUDITOR is strictly read-only.
3. Business rules
   • No hard delete for members, financial, warehouse or archive records. Use cancel or deactivate with a mandatory reason.
   • Approved financial records are immutable. Corrections are made with a reversal entry.
   • Fiscal year runs 1 July to 30 June. A closed year accepts no writes.
   • Document numbers are sequential per type and fiscal year, for example REC-2027-000001. Archive registers use the calendar year by default (setting). Generate numbers inside the same database transaction using a locked counter row.
   • Amounts: NUMERIC(14,2), currency EGP, computed with a decimal library.
   • National ID: 14 digits, unique. Derive birth date from it (first digit 2 = 1900s, 3 = 2000s, then YYMMDD) and validate the date. Allow a passport number for non-Egyptians.
   • Members under 18 require a guardian name, national ID, phone and recorded consent.
   • Membership fees, categories and durations are settings, never hard-coded.
   • Stock can never go negative.
   • Store timestamps in UTC, display in Africa/Cairo.
4. Data model
   Every table has id (UUID), createdAt, updatedAt, createdById.
   Table Main fields
   User username, fullName, passwordHash, isActive, failedAttempts, lockedUntil, mustChangePassword
   Role, Permission, UserRole, RolePermission key, nameAr
   Session userId, tokenHash, expiresAt, ip
   Delegation fromUserId, toUserId, permissionKey, startsAt, endsAt
   Member memberNo, nationalId, passportNo, fullName, birthDate, gender, address, phone, photoFileId, categoryId, status (PENDING, ACTIVE, EXPIRED, SUSPENDED, REJECTED)
   Guardian memberId, name, nationalId, phone, consentAt
   MembershipCategory name, fee, durationMonths, minAge, maxAge, isActive
   Subscription memberId, categoryId, startsAt, endsAt, amount, receiptId
   FiscalYear name, startsAt, endsAt, status
   BudgetLine fiscalYearId, code, name, type (INCOME, EXPENSE), plannedAmount
   Account name, type (CASH, BANK), purpose, openingBalance
   Receipt number, date, payerName, memberId, amount, budgetLineId, accountId, method, paperReceiptNo, status
   PaymentVoucher number, date, payee, amount, budgetLineId, accountId, description, status
   Approval entityType, entityId, step, userId, decision, comment, decidedAt
   Item code, name, unit, type (CONSUMABLE, ASSET), reorderLevel
   Warehouse name, keeperId
   StockDocument number, type (IN, OUT, RETURN, ADJUST), warehouseId, recipient, status
   StockLine documentId, itemId, quantity, unitCost
   Custody itemId, holderId, quantity, issuedAt, returnedAt
   StockCount warehouseId, date, status, lines with system and counted quantities
   Correspondence number, direction (INCOMING, OUTGOING), externalRef, partyId, subject, docDate, registeredAt, priority, confidentiality, dueAt, status, replyToId
   Party name, type, phone, address
   Referral correspondenceId, fromUserId, toUserId, note, dueAt, completedAt
   BoardMeeting, Decision number, date, agenda, minutesFileId, decision text
   Task title, description, decisionId, assigneeId, dueAt, priority, status
   Comment, Notification entityType, entityId, userId, text, readAt
   File originalName, storageKey, mime, size, sha256, entityType, entityId
   AuditLog userId, action, entityType, entityId, before (JSON), after (JSON), ip, at
   NumberCounter, Setting key, year, value
5. Workflows
   Membership: membership officer registers the application (PENDING) → center director reviews → board chairman (or delegate) approves or rejects → receipt recorded → ACTIVE → EXPIRED automatically at end date → renewal creates a new subscription.
   Payment voucher: DRAFT → SUBMITTED → TREASURER_REVIEWED → DIRECTOR_REVIEWED → APPROVED (chairman or delegate) → PAID. Any step can return it with a comment. Cancellation is possible before PAID only.
   Receipt: DRAFT → POSTED by the treasurer. A posted receipt can only be reversed.
   Stock document: DRAFT → APPROVED by executive director → EXECUTED by storekeeper, which updates balances atomically.
   Incoming letter: REGISTERED → ANNOTATED → REFERRED → IN_PROGRESS → CLOSED. Outgoing letter: DRAFT → APPROVED → SENT.
   Task: NEW → IN_PROGRESS → DONE → VERIFIED by its creator, or returned. Overdue is computed, not stored.
   The approval chain is configuration, so the board can change steps without code changes.
6. Screens
   Route Content
   /login Username and password, forced change on first login
   / Role-based dashboard: pending approvals, my tasks, overdue letters, today’s receipts, low stock, expiring memberships
   /members List with search and filters, create wizard, profile with history, renewal, printable card with QR of member number only
   /finance Receipts, vouchers, approvals inbox, accounts, budget vs actual, year closing
   /warehouse Items, documents, balances, custody, stock count
   /archive Incoming and outgoing registers, multi-page upload, referral timeline, advanced search
   /work Meetings, decisions, task board and list
   /reports Monthly finance, members, stock, correspondence, task completion; export to Excel and print-friendly pages
   /admin Users, roles, delegations, settings, backup status
   /audit Filterable audit log
   All lists use server-side pagination, sorting and filtering. Every screen has loading, empty and error states. Hide actions the user lacks permission for. Arabic search normalizes hamza forms, taa marbuta and alef maqsura.
7. Server conventions
   • Use Server Actions for mutations and route handlers for files and exports.
   • Every mutation runs in this order: authenticate, authorize, validate with Zod, check the state transition, write inside a transaction, write AuditLog in the same transaction.
   • Return typed results with Arabic error messages. Never expose stack traces.
   • Use optimistic locking (version column) on records that have approvals.
8. Security
   • Argon2id, minimum 10 characters, lock 15 minutes after 5 failures, 30 minute idle session timeout.
   • Cookies httpOnly, Secure, SameSite=Strict. CSRF and origin checks. Security headers and a strict CSP.
   • Uploads: PDF, JPG, PNG only, checked by content, 20 MB maximum, random storage names.
   • National IDs are masked in lists and fully visible only with members.sensitive.view.
   • AuditLog is append-only: the application database user has no update or delete rights on it.
   • The database is not exposed to the LAN. Secrets live in .env, never in the repository.
9. Project structure
   src/
   app/ routes
   modules/ members, finance, warehouse, archive, work, admin
   <module>/ actions, queries, schemas, components, policies
   lib/ db, auth, permissions, audit, numbering, files
   components/ui/ shadcn
   prisma/ schema, migrations, seed
   scripts/ backup, restore
   tests/
10. Running locally
    Deliver Dockerfile, docker-compose.yml (services: db, app, caddy, backup), Caddyfile, .env.example and an Arabic README. These commands must work on a clean machine that has Docker:
    cp .env.example .env
    docker compose up -d --build
    docker compose exec app npm run db:seed
    Development mode:
    docker compose up -d db
    npm install
    npx prisma migrate dev
    npm run db:seed
    npm run dev
    The development compose override exposes the database on 127.0.0.1:5432 only. Migrations run automatically when the production container starts. .env.example holds DATABASE_URL, POSTGRES_PASSWORD, SESSION_SECRET, APP_HOST, ADMIN_INITIAL_PASSWORD, BACKUP_PASSPHRASE, TZ.
    Also document how to build the images on a connected machine and move them to the offline server with docker save and docker load, and how to trust Caddy’s local certificate on client computers.
    Backup: nightly pg_dump plus uploads, encrypted, kept 14 daily and 12 monthly, copied to an external disk. Provide a tested restore script.
11. Seed data
    Roles and permissions, one admin with a forced password change, the current fiscal year, sample membership categories, budget lines and one warehouse. Demo users and fake records only behind a SEED_DEMO=true flag. Never use real personal data.
12. Delivery phases and acceptance
    Phase Scope Accepted when
    1 Setup, Docker, auth, permissions, audit, users Clean install works; each role sees only what it is allowed
    2 Members and archive Full membership and incoming letter flows pass end to end
    3 Finance Creator cannot approve; numbers have no duplicates under concurrent use; balances match
    4 Warehouse and work management Negative stock is impossible; decisions turn into tracked tasks
    5 Dashboards, reports, backup, hardening Restore from backup succeeds on another machine
    Tests must cover permission checks for every mutation, approval transitions, numbering and stock balances.
13. To confirm with the center before phase 2 and 3
    • Membership categories, fees and renewal rules.
    • The official approval chain and signing limits under the financial regulations.
    • Required layouts for receipts, vouchers, registers and membership cards.
    • Whether vouchers need two signatories, such as chairman and treasurer.
14. Center reference data (from current paper process)
    The center is مركز التنمية الشبابية لمدينة أبنوب, Asyut Youth and Sports Directorate. This section describes today’s forms and files. Keep their data, improve the process, and let it override earlier sections where they differ. Print headers carry: وزارة الشباب والرياضة، محافظة أسيوط، مديرية الشباب والرياضة، إدارة شباب أبنوب.
    14.1 Membership types and attachments
    Type Required Optional
    WORKING عضوية عاملة National ID card image, personal photo
    AFFILIATE عضوية منتسبة Personal photo, birth certificate image Guardian ID card image
    Store attachment requirements as settings per type (DocumentRequirement: type, document kind, required). Block approval while a required file is missing.
    14.2 Application form fields
    Application number, full name, job, birth date, address, workplace, syndicate membership, other club membership, mobile, home and work phones, national ID, قسم, محافظة, activities the applicant can support (sports, social, cultural), favorite hobby, favorite game, former working membership number if separated from a family membership (فصل العضوية), declaration acceptance, application date.
    • Working members list family dependents: name, birth date, relation (FamilyMember table, not limited to six rows).
    • Guardian consent (إقرار ولي أمر): guardian name, guardian national ID number, child name, consent to join and take part in all activities, signature date. The ID number is required even when the card image is not.
    • Generate both printable Arabic forms and the consent form, prefilled, with signature lines.
    14.3 Paper receipt book
    The stamped, pre-numbered paper receipt stays the official document. Receipt also stores: paper serial number (unique), amount in figures and in Arabic words, purpose, membership number, receiver, and the running figures ما قبله، المحصل، الإجمالي (computed, shown for matching against the book).
    14.4 Budget 2026/2027 (seed data, amounts in EGP)
    Revenue line Planned
    أماكن مؤجرة 900,000
    إيراد ملاعب 240,000
    أكاديمية كرة القدم 60,000
    إيراد اشتراكات 50,000
    Total 1,250,000
    First deductions Planned
    مستحقات الوزارة (ملعب خماسي) 54,000
    رسوم نظافة 6,000
    حصة الوزارة من الأماكن المؤجرة 225,000
    صيانة ملاعب (20%) 60,000
    Total 345,000
    Allocation of the remaining 905,000 Share Planned
    نشاط رياضي 40% 362,000
    نشاط اجتماعي وفني وديني وثقافي 15% 135,750
    نشاط كشفي وتطوعي 5% 45,250
    تثقيف سياسي 5% 45,250
    ذوو القدرات والهمم 5% 45,250
    مصروفات إدارية 30% 271,500
    Rates and deductions are settings per fiscal year. Warn and require chairman approval when spending exceeds a line.
    14.5 Activity plans
    Each allocation has a yearly activity plan. Activity: budget line, name, age group (طلائع، شباب، أسرية، جميع المراحل), beneficiaries (male, female), location, planned amount, planned month, status, actual spending (linked vouchers). The plan total must equal its budget line. Build this in phase 3.
    14.6 Migrating the revenue and expense workbook
    The current Excel workbook has one daily revenue sheet and one monthly expense sheet.
    • Revenue categories: ضرائب عقارية، تأمينات، ق مضافة، محلات تجارية، اشتراكات، مدرسة الكاراتيه، مدرسة كرة القدم، ملعب خماسي، إيرادات متنوعة، رحلات، أوامر دفع وإعانات وشيكات، كراسات شروط، غرامات ومخالفات، مدرسة الكيك بوكس.
    • Expense categories: الأصول، ضرائب عقارية، تأمينات، ق مضافة، نسبة الملاعب، مستحقات الوزارة، حصة الوزارة من الأماكن المؤجرة، نسب مدارس الكاراتيه والكرة والكيك بوكس، مصروفات متنوعة، الأنشطة، صيانة وإصلاح، م إدارية، م بنكية.
    • Provide an Excel import for members, opening balances and past entries, with a preview, row errors and totals that must be confirmed before saving.
    14.7 Still open
    • Who qualifies for each membership type (age limits, relation to a working member) and its fee.
    • Mapping of workbook categories to the four budget revenue lines.
    • How the 54,000 ministry due and its extra 10% are calculated.

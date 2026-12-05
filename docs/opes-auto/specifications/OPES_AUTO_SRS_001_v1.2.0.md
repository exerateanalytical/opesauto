# OPES AUTO — Engineering & UI/UX Master Specification
**OPES-AUTO-SRS-001 v1.2.0 | 2026-12-05 | Opesware Technologies**
Status: proposed engineering baseline; not implemented, tested or certified. Supersedes v1.1.0. All 31 modules retained. Expanded contracts take priority over shorthand proposals; strictest safe invariant and independent review govern conflicts.
## Specification inventory
| Item | Count |
|---|---:|
| Modules | 31 |
| Baseline Feature Bullets | 313 |
| Operational Contracts | 116 |
| Screen Contracts | 330 |
| Role Dashboards | 20 |
| Api Operations | 721 |
| New Feature Tests | 674 |
| Cross Module Tests | 20 |
| Baseline Tests | 68 |
| Total Test Specifications | 762 |
| Baseline Workflows | 20 |
| Release Gates | 13 |
| Structured Field Occurrences | 25 |

## Mandatory architecture and control master
### Ledger
#### Transaction Order
- Validate identity + permission + scope + state + exact expected version + policy snapshot
- Lock source document and affected stock/cash/credit/budget rows in deterministic key order
- Recalculate authoritative quantities and money, check nonnegative availability and approvals
- Persist source event, immutable movements, required balanced journal, projection update, idempotency outcome and outbox atomically when same DB
- Commit once, then deliver outbox with inbox deduplication; external payment/fiscal call must use pending state and verified acknowledgement
- Reconcile independent projections with ledger; never repair by overwriting balances

#### Inventory Bucket Equations
- Available = saleable on hand minus online reservations minus outstanding exclusive offline allocation (including unsynced consumed quota).
- Transfer physical quantity moves source -> transit -> destination saleable/quarantine; missing remains transit exception.
- Stock count approval opens correction; posting separate authorized adjustment. Inventory balances derived from ledger; no direct writes.
- Serial uniqueness and exact UOM conversion; physical movement and valuation event linked, landed cost adjusts inventory/COGS without fake physical movement.

#### Line State Rule
Aggregate state is a projection of per-line states and outstanding quantities: partial approval, partial dispatch, partial receipt, partially settled and exception are calculated, not manually toggled. A next_state in operation contracts names the nominal result; preserve partial outcomes when quantities remain. Do not close until line quantities and financial obligations reconcile. Use baseline W01–W20 as normative cross-domain workflows.


### Approval
#### Default
Strict stock release; only designated stock manager/deputy approves transfer and release; owner independent oversight. No employee unilateral stock adjustment, removal or transfer.

#### Rules
- Reviewers cannot be source maker, beneficiary, or previous independent checker when second approval required. A reviewer role list is eligible reviewers, not permission to skip required steps.
- High-risk write-offs, opening stock/GL, fiscal rule activation, privileged access, treasury payment, payroll final approval and closed period reopening require separate maker/checker and additional independent review where baseline specifies. Configure approved threshold table; missing threshold => block, not allow.
- Post-only roles execute exact approved version; cannot edit data or fabricate settlement. Admin and auditor are not stock/finance operators. Auditor read-only, investigation decisions by separately authorized owner/case manager.
- First-run setup special bootstrap: local trusted installation, one-time enrollment challenge, audit first owner, disable bootstrap; business operation approvals require named independent second person.
- Rejection, amendment, cancel and expiry never erase original; partial dispatch and receipt cannot be cancelled by reversing header state. Return/reversal is separate linked record.


### Accounting
#### Method
Perpetual inventory; proposed weighted-average cost by legal entity and SKU with location cost tracing; validate accountant choice before live activation. Exact decimals, deterministic XAF rounding, approved chart mappings.

#### Reconciliation
- Inventory valuation equals GL inventory control at cutoff; GRNI vs received-not-invoiced; AR/AP subledger equals control account; treasury and payments match settlement; payroll liabilities equal approved runs less remittance; asset register equals fixed asset/depreciation GL; branch clearing net zero entity-wide.
- Invoice/recognition timing independent from payment and dispatch; recognition policy binds source event once; advance/deposit liability before revenue where required; COGS on recognized fulfillment, not duplicate dispatch/delivery.
- Opening stock/GL and subledger cutover approved as one reconciled batch; no invented chart or fiscal rates. Full normal-system statements and legally applicable SMT only after approved regime selection.

#### Tests
- In 100 units at 10,000 XAF, then 100 at 12,000 XAF: proposed weighted average 11,000 XAF; release 10 => 110,000 XAF COGS; total remaining inventory 2,090,000 XAF excluding tax/other cost.
- 15 transferred internally at 11,000 each => entity stock value unchanged 165,000 XAF moved between locations; no sales revenue.
- Payment received before fulfillment records applicable advance/clearing; invoice and subsequent release use approved mapping exactly once.


### Offline
#### Strict Mode
No newly approved transfer/adjustment/credit/payment confirmation or final offline sale/release by default. Queue drafts/evidence, last-sync visible; use local LAN gateway for central service reachability if deployment has approved architecture.

#### Bounded Mode
Only after fiscal approval: signed per-device/location/SKU allocation, amount/quantity limit, expiry and one active grant, trusted enrolled native build or managed edge, durable same-device sequence and atomic SQLite transaction. Explicit cash-only policy; online stock excludes earmark. No independent offline manager approval; no quota reclaim on expiry alone.

#### Sync Api
- POST /api/v1/sync/push: authenticated device, protocolVersion, batchId, ordered command envelopes (commandId, actorId, deviceId, sequence, grantId, occurredAt, payloadHash, signature, commandType, expectedVersion, payload); per-command accepted/duplicate/rejected/quarantined response with authoritative reference and cursor.
- GET /api/v1/sync/pull?cursor=&limit=: scoped delta or tombstone, server cursor, scope version, policy version, serverTime; access revocation evicts cache but preserves protected unresolved evidence for authorized recovery.
- POST /api/v1/sync/handshake: device key, schema version, grant status, clock skew and required upgrade; reject unsupported schema.

#### Local Db
- encrypted SQLite tables scoped_snapshot, outbox_command, grant_usage, sync_cursor, local_draft, evidence; transaction writes command and quota consumption together
- SecureStore stores encryption key via keystore; verify PRAGMA cipher_version; refuse sensitive persistence if absent; Expo Go not production
- Web IndexedDB only non-sensitive bounded cache/draft and no authoritative quota unless approved managed gateway; no secrets in localStorage
- Conflict quarantine with original payload intact; no last-write-wins stock or finance; lost device requires physical inventory count and independent decision before grant settlement.


### Identity And Security
- OIDC PKCE native, web BFF HttpOnly Secure SameSite cookie and CSRF protection; step-up MFA for privileged approvals; server rejects token audience/issuer mismatch.
- ASVS 5.0.0 Level 2 risk-mapped web/API plus MASVS/MASTG mobile control evidence; tenant/business and location object authorization in DB query and command; no mass assignment.
- Encrypt backups and HR attachments; malware scan; file type/size limits; signed short-lived download or authenticated stream; redact sensitive fields from log/search/notification.
- Rate limit sign-in, lookup, export and sync; secure headers/CSP; SBOM and dependency scans; no credentials in repository, demo secrets or mobile binary; rotated signing keys.
- Privacy by purpose, data retention and legal hold policy; employee access and correction request; no continuous location tracking; deletion of eligible PII never erases mandated transaction integrity.

### Delivery
- Single-company modular monolith; Java 21 Spring Boot, PostgreSQL, Flyway, React/Vite, native Expo; pin compatible supported versions in lockfiles and ADR.
- Implement real backend vertical slices with migrations and generated API clients; no static demo-only operations, disabled placeholder buttons, fake totals, artificial payment/fiscal acknowledgements or fake test passes.
- Every new endpoint requires executable OpenAPI operation, typed DTO, negative authorization tests, scope-aware query, service integration test and UI action.
- Build Android/iOS release with SQLCipher and representative hardware tests; web PWA and mobile separate clients same API.
- Database backups and restore drill; per-site connectivity, UPS, scanners and printers confirmed before UAT.


## Complete visual system and component layouts
### Ux Tokens 01
#### Colors
##### Navy
#172B3E

##### Primary Teal
#0F766E

##### Primary Hover
#115E59

##### Background
#F4F6F8

##### Surface
#FFFFFF

##### Text
#172B3E

##### Muted Text
#526273

##### Border
#D9E0E7

##### Success
#166534

##### Warning
#92400E

##### Danger
#B91C1C

##### Info
#1D4ED8

##### Focus
#2563EB


#### Typography
##### Family
Inter, system fallback; bundled licensed fonts only

##### Desktop
###### Pagetitle
- 24
- 32
- 600

###### Sectiontitle
- 18
- 26
- 600

###### Cardtitle
- 16
- 24
- 600

###### Body
- 14
- 20
- 400

###### Table
- 13
- 20
- 400

###### Caption
- 12
- 16
- 400

###### Kpi
- 28
- 36
- 600


##### Mobile
###### Pagetitle
- 22
- 30
- 600

###### Sectiontitle
- 18
- 26
- 600

###### Body
- 16
- 24
- 400

###### Caption
- 13
- 18
- 400

###### Kpi
- 26
- 34
- 600


##### Format
fontSize, lineHeight, weight; desktop px, native sp; tabular numerals; allow system scaling


#### Dimensions
##### Sidebarexpanded
240

##### Sidebarcollapsed
64

##### Desktopheader
64

##### Mobileheader
56

##### Mobilebottomnav
64

##### Desktoppagepadding
24

##### Tabletpagepadding
20

##### Mobilepagepadding
16

##### Cardpadding
16

##### Cardgap
16

##### Cardradius
8

##### Kpiminheight
112

##### Tableheader
40

##### Tablerowcompact
44

##### Tablerowcomfortable
52

##### Inputheightdesktop
40

##### Inputheightmobile
48

##### Buttonheightdesktop
40

##### Buttonheightmobile
48

##### Mintouchtarget
44

##### Filterdrawerdesktopwidth
360

##### Detaildrawerwidth
480

##### Dialogsmall
400

##### Dialogstandard
560

##### Dialoglarge
840

##### Formmaxwidth
960

##### Lineeditormaxwidth
1440

##### Desktopicon
20

##### Mobileicon
24


#### Rules
- No glow, decorative gradient, neon, rainbow statuses, color collision, heavy shadow or decorative hero cards.
- One primary action per action group; destructive actions use danger only; semantic statuses use icon and text, not color alone.
- Use neutral white surfaces and 1px border; explicit focus ring with contrast; no fixed-height text clipping.


### Ux Shell 01
#### Web
64px header + 240/64px sidebar + independently scrollable main; header brand, global search, branch/location selector, language, connection, notifications, profile; 12-column grid; no spec identifiers in navigation or URL.

#### Mobile
Safe area header, title and contextual back; 3–5 role tabs with More; native keyboard handling and visible pending-sync indicator; consistent shared design tokens; role switch does not widen permissions.

#### Breakpoints
- {"width": "320–767", "grid": 4, "kpiColumns": 1, "nav": "drawer/bottom navigation", "forms": "one column", "table": "priority cards or local horizontal scroll for ledger"}
- {"width": "768–1023", "grid": 8, "kpiColumns": 2, "nav": "collapsed rail", "forms": "1–2 columns", "table": "scroll with pinned reference/status"}
- {"width": "1024–1439", "grid": 12, "kpiColumns": 3, "nav": "240/64 sidebar", "forms": "two columns", "table": "full width"}
- {"width": "1440+", "grid": 12, "kpiColumns": 4, "nav": "expanded sidebar", "forms": "two columns", "table": "full width and dense mode"}

#### Navigation Groups
- Overview
- Catalog
- Inventory
- Warehouse
- Purchasing
- Sales & POS
- Customers
- Cash
- Accounting
- Treasury
- Assets
- Budget
- HR & Payroll
- Reports
- Audit
- Administration
- System

#### Rules
- Only server-authorized navigation; deep links verified on backend; selected branch/location filters intersect effective scope.
- Quick actions above statistics; queue before optional charts; avoid repeating dashboard totals.
- Global search results are scoped by record and field; no search result for hidden payroll/cost data.
- Persist filters in URL; restore scroll and focus on back; no sensitive IDs or values in query logs.


### Ux List 01
#### Regions
- Breadcrumb, title and scoped count
- Primary action and permitted export
- Search field with 300ms debounce, branch/date filters and saved views
- Active filter chips + clear
- Table with accessible header, sort, status text and row actions
- Cursor pagination, selection and freshness

#### Desktop
Full width table, header 40px, row 44/52px; amounts right aligned; first identifier sticky where overflow; 25 rows default with 25/50/100 choice. Bulk mutation never implicit.

#### Mobile
Record cards with 3 priority fields plus status; tap detail, filters in bottom sheet; financial tables horizontal region with accessible header and sticky account code; no page overflow.


### Ux Detail 01
#### Regions
- Breadcrumb, resource reference, state and effective branch
- Primary permitted action and More menu
- Key facts (2–4 columns desktop, 1–2 mobile)
- Overview tab: domain fields and line items
- History tab: audit, approval and state transitions
- Related records: authorized links to source, shipment, invoice, receipt, GL and case

#### Rule
Actions computed from server permittedActions and exact version; do not show unsafe direct edit after posting; print/copy and export independently scoped. Approval details show quantity/value effect and reason before confirmation.


### Ux Form 01
#### Regions
- Title, source link and current status
- Grouped context/identity, business fields, line items, evidence and notes
- Inline field validation and full error summary
- Read-only derived totals, approval impact and version
- Sticky footer on desktop and keyboard-safe footer mobile with cancel, draft and explicit named action

#### Desktop
Max 960px for simple forms, 1440px for line editors, 2 columns with 16px gap; labels above inputs; no hidden required fields.

#### Mobile
Single column, 48dp inputs, full-screen line editor and barcode action; no nested dialogs.

#### Form Rules
- Label and help text for each field; required indicator; scoped async reference picker displays code and name.
- Never accept calculated totals, actor, approval flag, version, or server cost from untrusted UI.
- Unsaved changes guard; offline encrypted draft only where allowed; show pending vs posted.
- Use schema-derived validation and bilingual error keys; restore input on recoverable failure.
- Typed structured fields require purpose-built editor and closed schema before production, not raw JSON.


### Ux Confirm 01
#### Layout
Standard 560px desktop dialog or native full-screen sheet; visible transaction reference, current version, branch, actor and reason; old/new quantities or journal debit/credit totals; approval history; cancel and explicit Confirm action.

#### Behavior
Review server-calculated preview; step-up MFA for high-risk rules; submit once with idempotency key; on conflict refresh and require fresh confirmation; no optimistic success. For irreversible correction show consequences and compensating route.


### Ux State 01
#### Loading
Skeleton sized to final layout; loading label; no fake zero KPIs

#### Empty
Explain empty dataset vs filters; permitted create/reset

#### Error
Inline field errors; global banner correlation ID and retry; no raw stack

#### Offline
Persistent connection banner, last acknowledged timestamp and pending count; prohibit unauthorized actions

#### Permission Denied
Neutral restricted resource message; no existence or financial field leak

#### Conflict
Show stale version; reload comparison and preserve local draft; no blind overwrite

#### Pending
Visible draft/pending/acknowledged/rejected distinction; no posted label until authoritative result

#### Success
Confirmed reference, state and next permitted action; accessible live region

#### Partial
Show per-line success/failure and unresolved quantity; no fake completed status


### Ux A11Y 01
#### Target
WCAG 2.2 AA web; equivalent native accessible controls

#### Rules
- Text contrast at least 4.5:1 ordinary text and 3:1 large text; control/focus contrast at least 3:1 where applicable.
- 44px/dp product minimum interactive target (48dp mobile preferred); keyboard navigation, visible focus and no keyboard trap.
- Semantic heading order, landmarks, accessible table headers, text labels for icons, announcements for asynchronous results.
- Reflow at 320 CSS px and 200% zoom; native dynamic type; reduced motion; no status conveyed by color alone.
- Test French expansion, long SKU and amounts, TalkBack and VoiceOver, keyboard-only and scanner fallback.


### Ux Pos 01
#### Desktop
Left searchable catalog grid/table 7 columns, right sticky cart 5 columns; barcode input autofocus only when not editing; compact item quantity and price; payment drawer with amount due, tender split, change, approved credit and release state.

#### Mobile
Scan/search first, cart as second full-screen step, review payment and release on separate screens; keep total and primary action pinned above safe area.

#### Rules
- No offline paid/released unless verified quota mode; show reservation expiration and confirmed vs pending tender; no stock release button without valid authorization.
- Manual code entry available if camera denied; no mandatory product image; no artificial cash balance.


### Ux Finance 01
#### Layout
Period/branch/account filters; summary totals above dense journal and reconciliation tables; debit and credit columns right aligned; read-only balanced total; source drill-through; export with mapping version and cutoff.

#### Rules
- Never show draft totals as posted balances; hide salary detail outside authorized roles; reconciliations separate matched and unmatched; no edit on locked period.


### Ux Hr 01
#### Layout
Directory with role-filtered name/position/branch, profile header and tabs Employment, Schedule, Leave, Documents, Compensation (restricted), History; employee own self-service workspace.

#### Rules
- No salary/medical/disciplinary fields in search or supervisor list by default; attachments use scoped download; payroll shows exception queue before approval; no persistent payslip cache.


### Ux Print 01
#### Formats
- A4 portrait/landscape
- 58mm/80mm thermal
- configurable barcode label

#### Rules
- Versioned document template, language, company/branch identifiers and authoritative reference; printer preview and fallback PDF.
- Copies marked COPY with print history; draft/DEMO/provisional clearly marked; do not label offline draft fiscal invoice unless verified applicable rules authorize.
- Avoid clipping long French names and totals; print test on actual hardware.



## Dashboards for all 20 roles
### Owner
Web: `/dashboard`. Mobile tabs: Overview / Approvals / Reports / More.
**Quick actions:** Review approvals; Find part; View branch performance
**KPIs:** Net sales; gross profit; inventory value; cash; receivables; payables; pending approvals; stale locations
**Priority queue:** High-risk approvals; stock discrepancy; fiscal exceptions; payroll approval
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### Administrator
Web: `/dashboard`. Mobile tabs: System / Devices / Sync / More.
**Quick actions:** Enroll device; Review access; Check backup
**KPIs:** Active devices; stale sites; queue depth; backup freshness; unresolved security alerts
**Priority queue:** Access requests; failed jobs; revoked devices; restore drills
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### Stock Manager
Web: `/dashboard`. Mobile tabs: Stock / Transfers / Approvals / More.
**Quick actions:** Approve transfer; Resolve discrepancy; Find part
**KPIs:** Available stock; reserved units; transit units; overdue receipts; count variances
**Priority queue:** Transfer requests; pending releases; quarantines; low stock
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### Deputy Stock Manager
Web: `/dashboard`. Mobile tabs: Approvals / Stock / Tasks / More.
**Quick actions:** Review delegated approvals; Find part
**KPIs:** Delegated requests; expiry; pending exceptions
**Priority queue:** Only in-scope approval queue; delegation expiry
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### Warehouse Clerk
Web: `/dashboard`. Mobile tabs: Tasks / Scan / Stock / More.
**Quick actions:** Scan pick; Dispatch approved shipment; Receive goods
**KPIs:** Assigned picks; open shipments; receipts due; count tasks
**Priority queue:** Pick/pack; approved dispatch; receiving; blind count
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### Shop Manager
Web: `/dashboard`. Mobile tabs: Shop / Tasks / Sales / More.
**Quick actions:** Request stock; Review shift; Request discount
**KPIs:** Shop net sales; approved reservations; shift state; receipt tasks
**Priority queue:** Transfers; receipt discrepancies; discounts; shifts
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### Shop Employee
Web: `/dashboard`. Mobile tabs: Tasks / Scan / Stock / More.
**Quick actions:** Request stock; Confirm receipt; Pick authorized sale
**KPIs:** Local sellable units; requests; incoming shipments; assigned releases
**Priority queue:** Receipt; picking; missing items; offline evidence
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### Salesperson
Web: `/dashboard`. Mobile tabs: Sales / Find part / Quotes / More.
**Quick actions:** Find part; Create quote; Create sale draft
**KPIs:** Own quotes; own orders; customer follow-ups; local availability
**Priority queue:** Expiring quotations; fitment confirmation; credit requests
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### Cashier
Web: `/dashboard`. Mobile tabs: POS / Shift / Receipts / More.
**Quick actions:** Open shift; New sale; Count till
**KPIs:** Shift cash; confirmed tender total; pending payments; refunds pending
**Priority queue:** POS; tender exceptions; release handoff; closing count
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### Catalog Clerk
Web: `/dashboard`. Mobile tabs: Parts / Review / Scan / More.
**Quick actions:** Create part; Add reference; Review duplicate
**KPIs:** Draft parts; disputed fitments; duplicates; missing references
**Priority queue:** Catalog drafts; OEM collision; source review
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### Buyer
Web: `/dashboard`. Mobile tabs: Purchasing / Suppliers / Tasks / More.
**Quick actions:** New requisition; Compare RFQ; New PO
**KPIs:** Open requisitions; approved POs; expected deliveries; unmatched receipts
**Priority queue:** Quotes; supplier delays; PO review; receipt mismatch
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### Finance
Web: `/dashboard`. Mobile tabs: Finance / Payments / Debts / More.
**Quick actions:** Review settlement; Register invoice; Reconcile tender
**KPIs:** AR/AP aging; confirmed cash; unmatched payments; open obligations
**Priority queue:** Customer payments; supplier matching; refund review; payroll liabilities
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### Accountant
Web: `/dashboard`. Mobile tabs: Accounting / Close / Reports / More.
**Quick actions:** Review journal; Reconcile ledger; Preview statements
**KPIs:** Trial balance; unposted events; locked periods; reconciliation exceptions
**Priority queue:** Journal review; tax mapping; period close; statutory report review
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### Auditor
Web: `/dashboard`. Mobile tabs: Audit / Reports / Exceptions / More.
**Quick actions:** Inspect audit; Open evidence; Export permitted report
**KPIs:** Audit freshness; discrepancies; access anomalies; open cases
**Priority queue:** Read-only evidence queue; integrity alerts; no correction approval
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### Branch Manager
Web: `/dashboard`. Mobile tabs: Branch / Tasks / Team / More.
**Quick actions:** Review branch tasks; Approve leave; Request stock
**KPIs:** Branch net sales; branch expenses; local stock; attendance; open tasks
**Priority queue:** Branch approval requests; attendance; shortages; budgets
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### HR Manager
Web: `/dashboard`. Mobile tabs: People / Approvals / Payroll / More.
**Quick actions:** Review personnel changes; Approve leave; Review payroll
**KPIs:** Headcount; attendance exceptions; leave pending; contract expiry; payroll status
**Priority queue:** Contract reviews; onboarding/offboarding; leave; HR payroll review
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### HR Officer
Web: `/dashboard`. Mobile tabs: People / Attendance / Tasks / More.
**Quick actions:** New employee draft; Review timesheets; Prepare contract
**KPIs:** Active staff; attendance exception count; contract renewal; onboarding tasks
**Priority queue:** Personnel drafts; schedule; document requests
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### Payroll Officer
Web: `/dashboard`. Mobile tabs: Payroll / Exceptions / Payslips / More.
**Quick actions:** Calculate payroll; Review exceptions; Generate schedule
**KPIs:** Employees eligible; calculation errors; gross/net restricted totals; batch state
**Priority queue:** Rule pack validity; attendance freeze; payroll correction; remittance schedule
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### Employee Self Service
Web: `/dashboard`. Mobile tabs: Home / Attendance / Leave / More.
**Quick actions:** Clock in/out; Request leave; View payslip
**KPIs:** Own shift; leave entitlement; pending requests; own payslip status
**Priority queue:** Own tasks; schedule; personal documents
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

### Treasury Officer
Web: `/dashboard`. Mobile tabs: Treasury / Payments / Reconcile / More.
**Quick actions:** Prepare payment; Import statement; Review cash forecast
**KPIs:** Confirmed bank cash; outstanding payments; unmatched statement lines; cash forecast
**Priority queue:** Payment batches; beneficiary changes; settlement exceptions; bank reconciliation
UX-SHELL-01; quick actions then KPI grid then operational queue then scoped report drilldowns; KPI card min height 112px, gap 16px
Role/scope filtered; figures from real authoritative queries; no cost, payroll or bank fields unless granted; pending offline separately displayed

## Module and feature master register
Each capability specifies its primary actors, action transitions, input fields, guards, screens, mobile mode, persistence and verification. Shared UX contracts apply to every listed screen; JSON contains the machine-readable schema and API registry.
## M01 — Organization, Branches & Locations
**Baseline workflow:** Create branch → assign authorized manager/cost centre → create and attach physical locations → configure policy/numbering/cash desks → assign personnel and access → validate opening balances → activate. Close only after stock, transit, cash, payroll, GL and open work reconcile.
**Retained feature requirements:**
- Business legal profile
- NIU and registration fields
- warehouses, shops, zones, aisles, racks, bins
- operating hours
- numbering series
- location hierarchy
- active/closed locations
- document settings
- Branch code, legal establishment details, NIU/tax office where applicable, manager, region, cost/profit centre and branch budget
- Branch hierarchy and departments, branch-specific pricing/numbering/approval defaults, active status, effective-dated physical site assignment
- Company-wide versus branch/location reports, cross-branch transfers, branch onboarding/closure, assigned cash registers

### M01-F01 — Legal business profile
**Primary actors:** Owner, Administrator. **Eligible reviewers:** Owner.
**Web:** `/administration/business-profile`. **Mobile:** `/(app)/administration/business-profile` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Only one legal entity
- currency fixed XAF after posting
- historical fiscal snapshots immutable

**Form and query fields:** `legalName` (s, required; text), `tradeName` (s, optional; text), `niu` (s, required; text), `registration` (s, optional; text), `registeredAddress` (s, required; text), `currency` (enum(XAF), required; select), `timezone` (enum(Africa/Douala), required; select), `language` (enum(en/fr), required; select)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Owner, Administrator | Prepare legal profile |
| edit-draft | DRAFT → DRAFT | Owner, Administrator | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Owner, Administrator | Validate registration and fiscal attributes |
| approve | REVIEW → ACTIVE | Owner | Activate version for new documents |

Action payloads:
- `create`: `legalName` (s, required; text), `tradeName` (s, optional; text), `niu` (s, required; text), `registration` (s, optional; text), `registeredAddress` (s, required; text), `currency` (enum(XAF), required; select), `timezone` (enum(Africa/Douala), required; select), `language` (enum(en/fr), required; select). Online server authority required.
- `edit-draft`: `legalName` (s, required; text), `tradeName` (s, optional; text), `niu` (s, required; text), `registration` (s, optional; text), `registeredAddress` (s, required; text), `currency` (enum(XAF), required; select), `timezone` (enum(Africa/Douala), required; select), `language` (enum(en/fr), required; select). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M01-F01-L** `/administration/business-profile` — UX-LIST-01. Columns: legalName, niu, status, version; filters: status
- **M01-F01-D** `/administration/business-profile/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: legalName, niu, status, status; permitted actions: edit-draft, submit, approve
- **M01-F01-A** `/administration/business-profile/:id/actions/:action` — UX-FORM-01. Create: `/administration/business-profile/new`; action forms: create, edit-draft, submit, approve

#### API operations
- `GET /api/v1/administration/business-profile` — permission `business-profile:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/administration/business-profile/{id}` — permission `business-profile:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/administration/business-profile` — permission `business-profile:create`. Payload fields: legalName, tradeName, niu, registration, registeredAddress, currency, timezone, language
- `POST /api/v1/administration/business-profile/{id}/actions/edit-draft` — permission `business-profile:edit-draft`. Payload fields: legalName, tradeName, niu, registration, registeredAddress, currency, timezone, language
- `POST /api/v1/administration/business-profile/{id}/actions/submit` — permission `business-profile:submit`. Payload fields: notes
- `POST /api/v1/administration/business-profile/{id}/actions/approve` — permission `business-profile:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Only one legal entity; currency fixed XAF after posting; historical fiscal snapshots immutable

#### Acceptance cases (not executed)
- **M01-F01-T01 happy_path** — Given Authorized Owner with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Activate version for new documents; read detail and audit agree, no unrelated state changes.
- **M01-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M01-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Only one legal entity; currency fixed XAF after posting; historical fiscal snapshots immutable; reject unsafe request with field/problem details and no partial posting.
- **M01-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M01-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M01-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M01-F02 — Branch setup and closure
**Primary actors:** Owner, Administrator. **Eligible reviewers:** Owner.
**Web:** `/administration/branches`. **Mobile:** `/(app)/administration/branches` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Unique branch code
- no hierarchy cycle
- closing requires zero unresolved stock cash transit GL and payroll
- effective dates cannot rewrite history

**Form and query fields:** `code` (s, required; text), `name` (s, required; text), `parentId` (ref, optional; reference-picker), `managerId` (ref, optional; reference-picker), `establishmentId` (s, optional; text), `taxOffice` (s, optional; text), `region` (s, required; text), `costCentreId` (ref, required; reference-picker), `effectiveDate` (date, required; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Owner, Administrator | Prepare branch and assign cost centre |
| edit-draft | DRAFT → DRAFT | Owner, Administrator | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Owner, Administrator | Check location and reporting hierarchy |
| approve | REVIEW → ACTIVE | Owner | Enable branch operations |
| request-close | ACTIVE → CLOSURE_REVIEW | Owner, Administrator | Freeze new commitments |
| close | CLOSURE_REVIEW → CLOSED | Owner | Close after reconciliation |

Action payloads:
- `create`: `code` (s, required; text), `name` (s, required; text), `parentId` (ref, optional; reference-picker), `managerId` (ref, optional; reference-picker), `establishmentId` (s, optional; text), `taxOffice` (s, optional; text), `region` (s, required; text), `costCentreId` (ref, required; reference-picker), `effectiveDate` (date, required; date). Online server authority required.
- `edit-draft`: `code` (s, required; text), `name` (s, required; text), `parentId` (ref, optional; reference-picker), `managerId` (ref, optional; reference-picker), `establishmentId` (s, optional; text), `taxOffice` (s, optional; text), `region` (s, required; text), `costCentreId` (ref, required; reference-picker), `effectiveDate` (date, required; date). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `request-close`: `notes` (s, optional; text). Online server authority required.
- `close`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M01-F02-L** `/administration/branches` — UX-LIST-01. Columns: code, name, region, managerId, status; filters: region, status
- **M01-F02-D** `/administration/branches/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: code, name, region, status; permitted actions: edit-draft, submit, approve, request-close, close
- **M01-F02-A** `/administration/branches/:id/actions/:action` — UX-FORM-01. Create: `/administration/branches/new`; action forms: create, edit-draft, submit, approve, request-close, close

#### API operations
- `GET /api/v1/administration/branches` — permission `branches:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/administration/branches/{id}` — permission `branches:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/administration/branches` — permission `branches:create`. Payload fields: code, name, parentId, managerId, establishmentId, taxOffice, region, costCentreId, effectiveDate
- `POST /api/v1/administration/branches/{id}/actions/edit-draft` — permission `branches:edit-draft`. Payload fields: code, name, parentId, managerId, establishmentId, taxOffice, region, costCentreId, effectiveDate
- `POST /api/v1/administration/branches/{id}/actions/submit` — permission `branches:submit`. Payload fields: notes
- `POST /api/v1/administration/branches/{id}/actions/approve` — permission `branches:approve`. Payload fields: reason, evidence
- `POST /api/v1/administration/branches/{id}/actions/request-close` — permission `branches:request-close`. Payload fields: notes
- `POST /api/v1/administration/branches/{id}/actions/close` — permission `branches:close`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Unique branch code; no hierarchy cycle; closing requires zero unresolved stock cash transit GL and payroll; effective dates cannot rewrite history

#### Acceptance cases (not executed)
- **M01-F02-T01 happy_path** — Given Authorized Owner with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Close after reconciliation; read detail and audit agree, no unrelated state changes.
- **M01-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M01-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Unique branch code; no hierarchy cycle; closing requires zero unresolved stock cash transit GL and payroll; effective dates cannot rewrite history; reject unsafe request with field/problem details and no partial posting.
- **M01-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M01-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M01-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M01-F02-T-CLOSE maker_checker** — Given Maker also has reviewer role; when Maker attempts close directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M01-F03 — Warehouse shop bin structure
**Primary actors:** Administrator, Stock Manager. **Eligible reviewers:** Owner, Stock Manager.
**Web:** `/administration/locations`. **Mobile:** `/(app)/administration/locations` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Unique code under parent
- parent type compatible
- no relocation of nonzero stock by master data edit
- retire only with zero open obligations

**Form and query fields:** `branchId` (ref, required; reference-picker), `parentId` (ref, optional; reference-picker), `code` (s, required; text), `name` (s, required; text), `kind` (enum(WAREHOUSE/SHOP/ZONE/AISLE/RACK/BIN), required; select), `address` (s, optional; text), `operatingHours` (json, optional; structured-editor)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Administrator, Stock Manager | Define physical site or bin |
| edit-draft | DRAFT → DRAFT | Administrator, Stock Manager | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Administrator, Stock Manager | Validate branch and parent |
| approve | REVIEW → ACTIVE | Owner, Stock Manager | Enable authorized postings |
| retire | ACTIVE → RETIRED | Administrator, Stock Manager | Disable new postings |

Action payloads:
- `create`: `branchId` (ref, required; reference-picker), `parentId` (ref, optional; reference-picker), `code` (s, required; text), `name` (s, required; text), `kind` (enum(WAREHOUSE/SHOP/ZONE/AISLE/RACK/BIN), required; select), `address` (s, optional; text), `operatingHours` (json, optional; structured-editor). Online server authority required.
- `edit-draft`: `branchId` (ref, required; reference-picker), `parentId` (ref, optional; reference-picker), `code` (s, required; text), `name` (s, required; text), `kind` (enum(WAREHOUSE/SHOP/ZONE/AISLE/RACK/BIN), required; select), `address` (s, optional; text), `operatingHours` (json, optional; structured-editor). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `retire`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M01-F03-L** `/administration/locations` — UX-LIST-01. Columns: code, name, kind, branchId, status; filters: branchId, kind, status
- **M01-F03-D** `/administration/locations/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: code, name, kind, status; permitted actions: edit-draft, submit, approve, retire
- **M01-F03-A** `/administration/locations/:id/actions/:action` — UX-FORM-01. Create: `/administration/locations/new`; action forms: create, edit-draft, submit, approve, retire

#### API operations
- `GET /api/v1/administration/locations` — permission `locations:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/administration/locations/{id}` — permission `locations:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/administration/locations` — permission `locations:create`. Payload fields: branchId, parentId, code, name, kind, address, operatingHours
- `POST /api/v1/administration/locations/{id}/actions/edit-draft` — permission `locations:edit-draft`. Payload fields: branchId, parentId, code, name, kind, address, operatingHours
- `POST /api/v1/administration/locations/{id}/actions/submit` — permission `locations:submit`. Payload fields: notes
- `POST /api/v1/administration/locations/{id}/actions/approve` — permission `locations:approve`. Payload fields: reason, evidence
- `POST /api/v1/administration/locations/{id}/actions/retire` — permission `locations:retire`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Unique code under parent; parent type compatible; no relocation of nonzero stock by master data edit; retire only with zero open obligations

#### Acceptance cases (not executed)
- **M01-F03-T01 happy_path** — Given Authorized Administrator with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Disable new postings; read detail and audit agree, no unrelated state changes.
- **M01-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M01-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Unique code under parent; parent type compatible; no relocation of nonzero stock by master data edit; retire only with zero open obligations; reject unsafe request with field/problem details and no partial posting.
- **M01-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M01-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M01-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M01-F04 — Branch policies and numbering
**Primary actors:** Administrator, Owner. **Eligible reviewers:** Owner, Accountant.
**Web:** `/administration/site-policies`. **Mobile:** `/(app)/administration/site-policies` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No overlapping active versions
- fiscal sequence gaps explainable
- default deny if policy missing
- no backdating posted data

**Form and query fields:** `branchId` (ref, required; reference-picker), `policyType` (enum(NUMBERING/PRICING/APPROVAL/HOURS/PRINT), required; select), `effectiveDate` (date, required; date), `settings` (json, required; structured-editor)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Administrator, Owner | Prepare version |
| edit-draft | DRAFT → DRAFT | Administrator, Owner | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Administrator, Owner | Validate policy schema |
| approve | REVIEW → ACTIVE | Owner, Accountant | Activate new effective version |

Action payloads:
- `create`: `branchId` (ref, required; reference-picker), `policyType` (enum(NUMBERING/PRICING/APPROVAL/HOURS/PRINT), required; select), `effectiveDate` (date, required; date), `settings` (json, required; structured-editor). Online server authority required.
- `edit-draft`: `branchId` (ref, required; reference-picker), `policyType` (enum(NUMBERING/PRICING/APPROVAL/HOURS/PRINT), required; select), `effectiveDate` (date, required; date), `settings` (json, required; structured-editor). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M01-F04-L** `/administration/site-policies` — UX-LIST-01. Columns: branchId, policyType, effectiveDate, status; filters: branchId, policyType, status
- **M01-F04-D** `/administration/site-policies/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: branchId, policyType, effectiveDate, status; permitted actions: edit-draft, submit, approve
- **M01-F04-A** `/administration/site-policies/:id/actions/:action` — UX-FORM-01. Create: `/administration/site-policies/new`; action forms: create, edit-draft, submit, approve

#### API operations
- `GET /api/v1/administration/site-policies` — permission `site-policies:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/administration/site-policies/{id}` — permission `site-policies:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/administration/site-policies` — permission `site-policies:create`. Payload fields: branchId, policyType, effectiveDate, settings
- `POST /api/v1/administration/site-policies/{id}/actions/edit-draft` — permission `site-policies:edit-draft`. Payload fields: branchId, policyType, effectiveDate, settings
- `POST /api/v1/administration/site-policies/{id}/actions/submit` — permission `site-policies:submit`. Payload fields: notes
- `POST /api/v1/administration/site-policies/{id}/actions/approve` — permission `site-policies:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No overlapping active versions; fiscal sequence gaps explainable; default deny if policy missing; no backdating posted data

#### Acceptance cases (not executed)
- **M01-F04-T01 happy_path** — Given Authorized Administrator with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Activate new effective version; read detail and audit agree, no unrelated state changes.
- **M01-F04-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M01-F04-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No overlapping active versions; fiscal sequence gaps explainable; default deny if policy missing; no backdating posted data; reject unsafe request with field/problem details and no partial posting.
- **M01-F04-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M01-F04-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M01-F04-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M02 — Identity, Access & Employee Accounts
**Baseline workflow:** Invite → verify identity → assign role/location → enroll → activate; revoke sessions and grants on exit
**Retained feature requirements:**
- Named users
- roles and permissions
- location scopes
- MFA
- access lifecycle
- device enrollment
- sessions
- temporary delegation
- approval separation
- access review
- Distinct employee personnel ID and identity subject; joiner/mover/leaver integration from HR with independent IAM approval
- Effective branch and location role grants, field-level salary/personnel access

### M02-F01 — Named user provisioning
**Primary actors:** Administrator. **Eligible reviewers:** Owner.
**Web:** `/administration/accounts`. **Mobile:** `/(app)/administration/accounts` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No shared account
- unique identity subject
- no password exposed
- MFA for privileged roles
- HR departure suspends access immediately

**Form and query fields:** `employeeId` (ref, required; reference-picker), `login` (s, required; text), `contact` (s, required; text), `initialRole` (ref, required; reference-picker), `branchId` (ref, optional; reference-picker), `locationId` (ref, optional; reference-picker)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Administrator | Link personnel record and identity subject |
| edit-draft | DRAFT → DRAFT | Administrator | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Administrator | Validate scope |
| approve | REVIEW → INVITED | Owner | Send enrollment challenge |
| enroll | INVITED → ACTIVE | Employee Self Service | Complete identity enrollment |
| suspend | ACTIVE, INVITED → SUSPENDED | Administrator, Owner | Revoke sessions and grants |
| reinstate | SUSPENDED → ACTIVE | Owner | Restore only reviewed access |

Action payloads:
- `create`: `employeeId` (ref, required; reference-picker), `login` (s, required; text), `contact` (s, required; text), `initialRole` (ref, required; reference-picker), `branchId` (ref, optional; reference-picker), `locationId` (ref, optional; reference-picker). Online server authority required.
- `edit-draft`: `employeeId` (ref, required; reference-picker), `login` (s, required; text), `contact` (s, required; text), `initialRole` (ref, required; reference-picker), `branchId` (ref, optional; reference-picker), `locationId` (ref, optional; reference-picker). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `enroll`: `notes` (s, optional; text). Online server authority required.
- `suspend`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `reinstate`: `notes` (s, optional; text). Online server authority required.

#### Screens and layout
- **M02-F01-L** `/administration/accounts` — UX-LIST-01. Columns: login, employeeId, status, branchId; filters: branchId, status
- **M02-F01-D** `/administration/accounts/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: login, employeeId, status, status; permitted actions: edit-draft, submit, approve, enroll, suspend, reinstate
- **M02-F01-A** `/administration/accounts/:id/actions/:action` — UX-FORM-01. Create: `/administration/accounts/new`; action forms: create, edit-draft, submit, approve, enroll, suspend, reinstate

#### API operations
- `GET /api/v1/administration/accounts` — permission `accounts:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/administration/accounts/{id}` — permission `accounts:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/administration/accounts` — permission `accounts:create`. Payload fields: employeeId, login, contact, initialRole, branchId, locationId
- `POST /api/v1/administration/accounts/{id}/actions/edit-draft` — permission `accounts:edit-draft`. Payload fields: employeeId, login, contact, initialRole, branchId, locationId
- `POST /api/v1/administration/accounts/{id}/actions/submit` — permission `accounts:submit`. Payload fields: notes
- `POST /api/v1/administration/accounts/{id}/actions/approve` — permission `accounts:approve`. Payload fields: reason, evidence
- `POST /api/v1/administration/accounts/{id}/actions/enroll` — permission `accounts:enroll`. Payload fields: notes
- `POST /api/v1/administration/accounts/{id}/actions/suspend` — permission `accounts:suspend`. Payload fields: reason, evidence
- `POST /api/v1/administration/accounts/{id}/actions/reinstate` — permission `accounts:reinstate`. Payload fields: notes

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No shared account; unique identity subject; no password exposed; MFA for privileged roles; HR departure suspends access immediately

#### Acceptance cases (not executed)
- **M02-F01-T01 happy_path** — Given Authorized Administrator with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Restore only reviewed access; read detail and audit agree, no unrelated state changes.
- **M02-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M02-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No shared account; unique identity subject; no password exposed; MFA for privileged roles; HR departure suspends access immediately; reject unsafe request with field/problem details and no partial posting.
- **M02-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M02-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M02-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M02-F02 — Role and scope grants
**Primary actors:** Administrator. **Eligible reviewers:** Owner.
**Web:** `/administration/access-grants`. **Mobile:** `/(app)/administration/access-grants` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No self grant
- explicit deny beats multi-role union
- scope subset of approver authority
- expiry mandatory for delegation

**Form and query fields:** `userId` (ref, required; reference-picker), `roleId` (ref, required; reference-picker), `branchId` (ref, optional; reference-picker), `locationId` (ref, optional; reference-picker), `startsAt` (dt, required; datetime), `endsAt` (dt, optional; datetime), `reason` (s, required; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Administrator | Propose action and scope grant |
| edit-draft | DRAFT → DRAFT | Administrator | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Administrator | Check conflicting duties |
| approve | REVIEW → ACTIVE | Owner | Issue effective grant |
| revoke | ACTIVE → REVOKED | Administrator | Invalidate sessions and offline authority |

Action payloads:
- `create`: `userId` (ref, required; reference-picker), `roleId` (ref, required; reference-picker), `branchId` (ref, optional; reference-picker), `locationId` (ref, optional; reference-picker), `startsAt` (dt, required; datetime), `endsAt` (dt, optional; datetime), `reason` (s, required; text). Online server authority required.
- `edit-draft`: `userId` (ref, required; reference-picker), `roleId` (ref, required; reference-picker), `branchId` (ref, optional; reference-picker), `locationId` (ref, optional; reference-picker), `startsAt` (dt, required; datetime), `endsAt` (dt, optional; datetime), `reason` (s, required; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `revoke`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M02-F02-L** `/administration/access-grants` — UX-LIST-01. Columns: userId, roleId, branchId, endsAt, status; filters: roleId, branchId, status
- **M02-F02-D** `/administration/access-grants/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: userId, roleId, branchId, status; permitted actions: edit-draft, submit, approve, revoke
- **M02-F02-A** `/administration/access-grants/:id/actions/:action` — UX-FORM-01. Create: `/administration/access-grants/new`; action forms: create, edit-draft, submit, approve, revoke

#### API operations
- `GET /api/v1/administration/access-grants` — permission `access-grants:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/administration/access-grants/{id}` — permission `access-grants:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/administration/access-grants` — permission `access-grants:create`. Payload fields: userId, roleId, branchId, locationId, startsAt, endsAt, reason
- `POST /api/v1/administration/access-grants/{id}/actions/edit-draft` — permission `access-grants:edit-draft`. Payload fields: userId, roleId, branchId, locationId, startsAt, endsAt, reason
- `POST /api/v1/administration/access-grants/{id}/actions/submit` — permission `access-grants:submit`. Payload fields: notes
- `POST /api/v1/administration/access-grants/{id}/actions/approve` — permission `access-grants:approve`. Payload fields: reason, evidence
- `POST /api/v1/administration/access-grants/{id}/actions/revoke` — permission `access-grants:revoke`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No self grant; explicit deny beats multi-role union; scope subset of approver authority; expiry mandatory for delegation

#### Acceptance cases (not executed)
- **M02-F02-T01 happy_path** — Given Authorized Administrator with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Invalidate sessions and offline authority; read detail and audit agree, no unrelated state changes.
- **M02-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M02-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No self grant; explicit deny beats multi-role union; scope subset of approver authority; expiry mandatory for delegation; reject unsafe request with field/problem details and no partial posting.
- **M02-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M02-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M02-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M02-F03 — Device and session administration
**Primary actors:** Administrator. **Eligible reviewers:** Owner.
**Web:** `/administration/devices`. **Mobile:** `/(app)/administration/devices` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Never store private key
- revoke online immediately
- offline quota remains reserved pending reconciliation
- no silent data wipe of pending events

**Form and query fields:** `userId` (ref, required; reference-picker), `deviceLabel` (s, required; text), `platform` (enum(WEB/ANDROID/IOS/GATEWAY), required; select), `publicKey` (s, required; text), `reason` (s, optional; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Administrator | Register device public key |
| edit-draft | DRAFT → DRAFT | Administrator | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Administrator | Confirm ownership |
| approve | REVIEW → ACTIVE | Owner | Enroll device |
| revoke | ACTIVE → REVOKED | Administrator | Revoke credentials and queue lost device reconciliation |

Action payloads:
- `create`: `userId` (ref, required; reference-picker), `deviceLabel` (s, required; text), `platform` (enum(WEB/ANDROID/IOS/GATEWAY), required; select), `publicKey` (s, required; text), `reason` (s, optional; text). Online server authority required.
- `edit-draft`: `userId` (ref, required; reference-picker), `deviceLabel` (s, required; text), `platform` (enum(WEB/ANDROID/IOS/GATEWAY), required; select), `publicKey` (s, required; text), `reason` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `revoke`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M02-F03-L** `/administration/devices` — UX-LIST-01. Columns: deviceLabel, userId, platform, status; filters: platform, status
- **M02-F03-D** `/administration/devices/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: deviceLabel, userId, platform, status; permitted actions: edit-draft, submit, approve, revoke
- **M02-F03-A** `/administration/devices/:id/actions/:action` — UX-FORM-01. Create: `/administration/devices/new`; action forms: create, edit-draft, submit, approve, revoke

#### API operations
- `GET /api/v1/administration/devices` — permission `devices:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/administration/devices/{id}` — permission `devices:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/administration/devices` — permission `devices:create`. Payload fields: userId, deviceLabel, platform, publicKey, reason
- `POST /api/v1/administration/devices/{id}/actions/edit-draft` — permission `devices:edit-draft`. Payload fields: userId, deviceLabel, platform, publicKey, reason
- `POST /api/v1/administration/devices/{id}/actions/submit` — permission `devices:submit`. Payload fields: notes
- `POST /api/v1/administration/devices/{id}/actions/approve` — permission `devices:approve`. Payload fields: reason, evidence
- `POST /api/v1/administration/devices/{id}/actions/revoke` — permission `devices:revoke`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Never store private key; revoke online immediately; offline quota remains reserved pending reconciliation; no silent data wipe of pending events

#### Acceptance cases (not executed)
- **M02-F03-T01 happy_path** — Given Authorized Administrator with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Revoke credentials and queue lost device reconciliation; read detail and audit agree, no unrelated state changes.
- **M02-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M02-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Never store private key; revoke online immediately; offline quota remains reserved pending reconciliation; no silent data wipe of pending events; reject unsafe request with field/problem details and no partial posting.
- **M02-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M02-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M02-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M02-F04 — Periodic access review
**Primary actors:** Administrator, Auditor. **Eligible reviewers:** Owner.
**Web:** `/administration/access-reviews`. **Mobile:** `/(app)/administration/access-reviews` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Reviewers cannot certify own privileged grant
- record unresolved findings separately

**Form and query fields:** `scopeId` (ref, optional; reference-picker), `reviewDate` (date, required; date), `evidence` (attachment, optional; secure-file-upload), `notes` (s, optional; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Administrator | Snapshot effective grants |
| edit-draft | DRAFT → DRAFT | Administrator | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Administrator | Identify excessive access |
| approve | REVIEW → CLOSED | Owner | Record approved remediation and linked revocations |

Action payloads:
- `create`: `scopeId` (ref, optional; reference-picker), `reviewDate` (date, required; date), `evidence` (attachment, optional; secure-file-upload), `notes` (s, optional; text). Online server authority required.
- `edit-draft`: `scopeId` (ref, optional; reference-picker), `reviewDate` (date, required; date), `evidence` (attachment, optional; secure-file-upload), `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M02-F04-L** `/administration/access-reviews` — UX-LIST-01. Columns: scopeId, reviewDate, status; filters: status, reviewDate
- **M02-F04-D** `/administration/access-reviews/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: scopeId, reviewDate, status, status; permitted actions: edit-draft, submit, approve
- **M02-F04-A** `/administration/access-reviews/:id/actions/:action` — UX-FORM-01. Create: `/administration/access-reviews/new`; action forms: create, edit-draft, submit, approve

#### API operations
- `GET /api/v1/administration/access-reviews` — permission `access-reviews:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/administration/access-reviews/{id}` — permission `access-reviews:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/administration/access-reviews` — permission `access-reviews:create`. Payload fields: scopeId, reviewDate, evidence, notes
- `POST /api/v1/administration/access-reviews/{id}/actions/edit-draft` — permission `access-reviews:edit-draft`. Payload fields: scopeId, reviewDate, evidence, notes
- `POST /api/v1/administration/access-reviews/{id}/actions/submit` — permission `access-reviews:submit`. Payload fields: notes
- `POST /api/v1/administration/access-reviews/{id}/actions/approve` — permission `access-reviews:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Reviewers cannot certify own privileged grant; record unresolved findings separately

#### Acceptance cases (not executed)
- **M02-F04-T01 happy_path** — Given Authorized Administrator with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record approved remediation and linked revocations; read detail and audit agree, no unrelated state changes.
- **M02-F04-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M02-F04-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Reviewers cannot certify own privileged grant; record unresolved findings separately; reject unsafe request with field/problem details and no partial posting.
- **M02-F04-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M02-F04-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M02-F04-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M03 — Parts Catalog & Master Data
**Baseline workflow:** Draft part → validate references/UOM → review duplicates → approve → publish; retire without deleting historical links
**Retained feature requirements:**
- Internal immutable SKU
- EN/FR names
- category and manufacturer brand
- manufacturer number
- OEM references
- alternative part numbers
- supersessions
- GTIN and internal barcode
- UOM conversion
- pack sizes
- condition
- images
- dimensions
- warranty
- taxable category
- serial/lot tracking
- duplicate review
- lifecycle
- supplier SKU

### M03-F01 — Part master and lifecycle
**Primary actors:** Catalog Clerk. **Eligible reviewers:** Stock Manager.
**Web:** `/catalog/parts`. **Mobile:** `/(app)/catalog/parts` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- SKU immutable after activation
- normalize manufacturer number scoped by brand
- no tracking or base unit change with stock/history without migration
- attachments scanned

**Form and query fields:** `sku` (s, required; text), `nameEn` (s, required; text), `nameFr` (s, required; text), `brandId` (ref, required; reference-picker), `categoryId` (ref, required; reference-picker), `manufacturerNumber` (s, optional; text), `condition` (enum(NEW/USED/REMANUFACTURED), required; select), `baseUom` (s, required; text), `tracking` (enum(NONE/LOT/SERIAL), required; select), `taxCode` (ref, required; reference-picker), `warrantyMonths` (int, optional; integer), `dimensions` (json, optional; structured-editor), `images` (attachment[], optional; multi-secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Catalog Clerk | Prepare product |
| edit-draft | DRAFT → DRAFT | Catalog Clerk | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Catalog Clerk | Check duplicates and required attributes |
| approve | REVIEW → ACTIVE | Stock Manager | Publish searchable product |
| retire | ACTIVE → RETIRED | Catalog Clerk | Block new procurement and sales subject to stock disposition |

Action payloads:
- `create`: `sku` (s, required; text), `nameEn` (s, required; text), `nameFr` (s, required; text), `brandId` (ref, required; reference-picker), `categoryId` (ref, required; reference-picker), `manufacturerNumber` (s, optional; text), `condition` (enum(NEW/USED/REMANUFACTURED), required; select), `baseUom` (s, required; text), `tracking` (enum(NONE/LOT/SERIAL), required; select), `taxCode` (ref, required; reference-picker), `warrantyMonths` (int, optional; integer), `dimensions` (json, optional; structured-editor), `images` (attachment[], optional; multi-secure-file-upload). Online server authority required.
- `edit-draft`: `sku` (s, required; text), `nameEn` (s, required; text), `nameFr` (s, required; text), `brandId` (ref, required; reference-picker), `categoryId` (ref, required; reference-picker), `manufacturerNumber` (s, optional; text), `condition` (enum(NEW/USED/REMANUFACTURED), required; select), `baseUom` (s, required; text), `tracking` (enum(NONE/LOT/SERIAL), required; select), `taxCode` (ref, required; reference-picker), `warrantyMonths` (int, optional; integer), `dimensions` (json, optional; structured-editor), `images` (attachment[], optional; multi-secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `retire`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M03-F01-L** `/catalog/parts` — UX-LIST-01. Columns: sku, nameEn, brandId, manufacturerNumber, condition, status; filters: brandId, categoryId, condition, status
- **M03-F01-D** `/catalog/parts/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: sku, nameEn, brandId, status; permitted actions: edit-draft, submit, approve, retire
- **M03-F01-A** `/catalog/parts/:id/actions/:action` — UX-FORM-01. Create: `/catalog/parts/new`; action forms: create, edit-draft, submit, approve, retire

#### API operations
- `GET /api/v1/catalog/parts` — permission `parts:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/catalog/parts/{id}` — permission `parts:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/catalog/parts` — permission `parts:create`. Payload fields: sku, nameEn, nameFr, brandId, categoryId, manufacturerNumber, condition, baseUom, tracking, taxCode, warrantyMonths, dimensions, images
- `POST /api/v1/catalog/parts/{id}/actions/edit-draft` — permission `parts:edit-draft`. Payload fields: sku, nameEn, nameFr, brandId, categoryId, manufacturerNumber, condition, baseUom, tracking, taxCode, warrantyMonths, dimensions, images
- `POST /api/v1/catalog/parts/{id}/actions/submit` — permission `parts:submit`. Payload fields: notes
- `POST /api/v1/catalog/parts/{id}/actions/approve` — permission `parts:approve`. Payload fields: reason, evidence
- `POST /api/v1/catalog/parts/{id}/actions/retire` — permission `parts:retire`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- SKU immutable after activation; normalize manufacturer number scoped by brand; no tracking or base unit change with stock/history without migration; attachments scanned

#### Acceptance cases (not executed)
- **M03-F01-T01 happy_path** — Given Authorized Catalog Clerk with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Block new procurement and sales subject to stock disposition; read detail and audit agree, no unrelated state changes.
- **M03-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M03-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then SKU immutable after activation; normalize manufacturer number scoped by brand; no tracking or base unit change with stock/history without migration; attachments scanned; reject unsafe request with field/problem details and no partial posting.
- **M03-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M03-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M03-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M03-F02 — OEM barcodes and supplier cross identifiers
**Primary actors:** Catalog Clerk. **Eligible reviewers:** Stock Manager.
**Web:** `/catalog/references`. **Mobile:** `/(app)/catalog/references` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Do not merge products on OEM string alone
- barcode unique for sellable pack or disambiguate
- GTIN check digit where applicable
- positive pack quantity

**Form and query fields:** `partId` (ref, required; reference-picker), `kind` (enum(OEM/MANUFACTURER/GTIN/INTERNAL/SUPPLIER), required; select), `issuerId` (ref, optional; reference-picker), `reference` (s, required; text), `uom` (s, optional; text), `packQty` (qty, optional; decimal), `source` (s, required; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Catalog Clerk | Capture identifier and issuer |
| edit-draft | DRAFT → DRAFT | Catalog Clerk | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Catalog Clerk | Check normalization and collision |
| approve | REVIEW → ACTIVE | Stock Manager | Index reference for search |
| retire | ACTIVE → RETIRED | Catalog Clerk | Exclude from new matching |

Action payloads:
- `create`: `partId` (ref, required; reference-picker), `kind` (enum(OEM/MANUFACTURER/GTIN/INTERNAL/SUPPLIER), required; select), `issuerId` (ref, optional; reference-picker), `reference` (s, required; text), `uom` (s, optional; text), `packQty` (qty, optional; decimal), `source` (s, required; text). Online server authority required.
- `edit-draft`: `partId` (ref, required; reference-picker), `kind` (enum(OEM/MANUFACTURER/GTIN/INTERNAL/SUPPLIER), required; select), `issuerId` (ref, optional; reference-picker), `reference` (s, required; text), `uom` (s, optional; text), `packQty` (qty, optional; decimal), `source` (s, required; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `retire`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M03-F02-L** `/catalog/references` — UX-LIST-01. Columns: partId, kind, issuerId, reference, status; filters: kind, issuerId, status
- **M03-F02-D** `/catalog/references/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: partId, kind, issuerId, status; permitted actions: edit-draft, submit, approve, retire
- **M03-F02-A** `/catalog/references/:id/actions/:action` — UX-FORM-01. Create: `/catalog/references/new`; action forms: create, edit-draft, submit, approve, retire

#### API operations
- `GET /api/v1/catalog/references` — permission `references:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/catalog/references/{id}` — permission `references:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/catalog/references` — permission `references:create`. Payload fields: partId, kind, issuerId, reference, uom, packQty, source
- `POST /api/v1/catalog/references/{id}/actions/edit-draft` — permission `references:edit-draft`. Payload fields: partId, kind, issuerId, reference, uom, packQty, source
- `POST /api/v1/catalog/references/{id}/actions/submit` — permission `references:submit`. Payload fields: notes
- `POST /api/v1/catalog/references/{id}/actions/approve` — permission `references:approve`. Payload fields: reason, evidence
- `POST /api/v1/catalog/references/{id}/actions/retire` — permission `references:retire`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Do not merge products on OEM string alone; barcode unique for sellable pack or disambiguate; GTIN check digit where applicable; positive pack quantity

#### Acceptance cases (not executed)
- **M03-F02-T01 happy_path** — Given Authorized Catalog Clerk with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Exclude from new matching; read detail and audit agree, no unrelated state changes.
- **M03-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M03-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Do not merge products on OEM string alone; barcode unique for sellable pack or disambiguate; GTIN check digit where applicable; positive pack quantity; reject unsafe request with field/problem details and no partial posting.
- **M03-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M03-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M03-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M03-F03 — Brands categories units and packs
**Primary actors:** Catalog Clerk. **Eligible reviewers:** Stock Manager.
**Web:** `/catalog/catalog-dictionaries`. **Mobile:** `/(app)/catalog/catalog-dictionaries` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No cycles
- exact conversion
- historical unit factor preserved
- duplicate normalized codes blocked

**Form and query fields:** `kind` (enum(BRAND/CATEGORY/UOM/PACK), required; select), `code` (s, required; text), `labelEn` (s, required; text), `labelFr` (s, required; text), `parentId` (ref, optional; reference-picker), `baseFactor` (qty, optional; decimal)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Catalog Clerk | Prepare controlled value |
| edit-draft | DRAFT → DRAFT | Catalog Clerk | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Catalog Clerk | Validate parent and conversion |
| approve | REVIEW → ACTIVE | Stock Manager | Publish dictionary version |
| retire | ACTIVE → RETIRED | Catalog Clerk | Stop new use |

Action payloads:
- `create`: `kind` (enum(BRAND/CATEGORY/UOM/PACK), required; select), `code` (s, required; text), `labelEn` (s, required; text), `labelFr` (s, required; text), `parentId` (ref, optional; reference-picker), `baseFactor` (qty, optional; decimal). Online server authority required.
- `edit-draft`: `kind` (enum(BRAND/CATEGORY/UOM/PACK), required; select), `code` (s, required; text), `labelEn` (s, required; text), `labelFr` (s, required; text), `parentId` (ref, optional; reference-picker), `baseFactor` (qty, optional; decimal). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `retire`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M03-F03-L** `/catalog/catalog-dictionaries` — UX-LIST-01. Columns: kind, code, labelEn, status; filters: kind, status
- **M03-F03-D** `/catalog/catalog-dictionaries/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: kind, code, labelEn, status; permitted actions: edit-draft, submit, approve, retire
- **M03-F03-A** `/catalog/catalog-dictionaries/:id/actions/:action` — UX-FORM-01. Create: `/catalog/catalog-dictionaries/new`; action forms: create, edit-draft, submit, approve, retire

#### API operations
- `GET /api/v1/catalog/catalog-dictionaries` — permission `catalog-dictionaries:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/catalog/catalog-dictionaries/{id}` — permission `catalog-dictionaries:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/catalog/catalog-dictionaries` — permission `catalog-dictionaries:create`. Payload fields: kind, code, labelEn, labelFr, parentId, baseFactor
- `POST /api/v1/catalog/catalog-dictionaries/{id}/actions/edit-draft` — permission `catalog-dictionaries:edit-draft`. Payload fields: kind, code, labelEn, labelFr, parentId, baseFactor
- `POST /api/v1/catalog/catalog-dictionaries/{id}/actions/submit` — permission `catalog-dictionaries:submit`. Payload fields: notes
- `POST /api/v1/catalog/catalog-dictionaries/{id}/actions/approve` — permission `catalog-dictionaries:approve`. Payload fields: reason, evidence
- `POST /api/v1/catalog/catalog-dictionaries/{id}/actions/retire` — permission `catalog-dictionaries:retire`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No cycles; exact conversion; historical unit factor preserved; duplicate normalized codes blocked

#### Acceptance cases (not executed)
- **M03-F03-T01 happy_path** — Given Authorized Catalog Clerk with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Stop new use; read detail and audit agree, no unrelated state changes.
- **M03-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M03-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No cycles; exact conversion; historical unit factor preserved; duplicate normalized codes blocked; reject unsafe request with field/problem details and no partial posting.
- **M03-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M03-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M03-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M03-F04 — Duplicate resolution and import review
**Primary actors:** Catalog Clerk. **Eligible reviewers:** Stock Manager.
**Web:** `/catalog/catalog-duplicates`. **Mobile:** `/(app)/catalog/catalog-duplicates` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Never collapse distinct conditions or verified incompatible parts
- preserve historical SKU and movements
- no direct balance merge

**Form and query fields:** `candidateIds` (ref[], required; multi-reference-picker), `canonicalId` (ref, required; reference-picker), `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Catalog Clerk | Propose duplicate or import resolution |
| edit-draft | DRAFT → DRAFT | Catalog Clerk | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Catalog Clerk | Show differences and stock references |
| approve | REVIEW → CLOSED | Stock Manager | Link aliases or authorize reviewed migration |

Action payloads:
- `create`: `candidateIds` (ref[], required; multi-reference-picker), `canonicalId` (ref, required; reference-picker), `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `edit-draft`: `candidateIds` (ref[], required; multi-reference-picker), `canonicalId` (ref, required; reference-picker), `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M03-F04-L** `/catalog/catalog-duplicates` — UX-LIST-01. Columns: canonicalId, reason, status; filters: status
- **M03-F04-D** `/catalog/catalog-duplicates/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: canonicalId, reason, status, status; permitted actions: edit-draft, submit, approve
- **M03-F04-A** `/catalog/catalog-duplicates/:id/actions/:action` — UX-FORM-01. Create: `/catalog/catalog-duplicates/new`; action forms: create, edit-draft, submit, approve

#### API operations
- `GET /api/v1/catalog/catalog-duplicates` — permission `catalog-duplicates:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/catalog/catalog-duplicates/{id}` — permission `catalog-duplicates:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/catalog/catalog-duplicates` — permission `catalog-duplicates:create`. Payload fields: candidateIds, canonicalId, reason, evidence
- `POST /api/v1/catalog/catalog-duplicates/{id}/actions/edit-draft` — permission `catalog-duplicates:edit-draft`. Payload fields: candidateIds, canonicalId, reason, evidence
- `POST /api/v1/catalog/catalog-duplicates/{id}/actions/submit` — permission `catalog-duplicates:submit`. Payload fields: notes
- `POST /api/v1/catalog/catalog-duplicates/{id}/actions/approve` — permission `catalog-duplicates:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Never collapse distinct conditions or verified incompatible parts; preserve historical SKU and movements; no direct balance merge

#### Acceptance cases (not executed)
- **M03-F04-T01 happy_path** — Given Authorized Catalog Clerk with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Link aliases or authorize reviewed migration; read detail and audit agree, no unrelated state changes.
- **M03-F04-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M03-F04-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Never collapse distinct conditions or verified incompatible parts; preserve historical SKU and movements; no direct balance merge; reject unsafe request with field/problem details and no partial posting.
- **M03-F04-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M03-F04-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M03-F04-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M04 — Vehicle Fitment & Cross Reference
**Baseline workflow:** Enter part/VIN attributes → retrieve exact references and candidates → validate qualifiers → record selected part and evidence; ambiguous matches require review
**Retained feature requirements:**
- Truck make/model/series/year range
- engine code
- axle/chassis range
- gearbox
- VIN lookup only where licensed
- market qualifiers
- compatibility evidence and review
- directional replacement relation
- alternative/OEM search
- unknown/unverified indicators

### M04-F01 — Truck vehicle master
**Primary actors:** Catalog Clerk. **Eligible reviewers:** Stock Manager.
**Web:** `/catalog/vehicles`. **Mobile:** `/(app)/catalog/vehicles` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Year range ordered
- no VIN decoding claim without licensed source

**Form and query fields:** `make` (s, required; text), `model` (s, required; text), `series` (s, optional; text), `yearFrom` (int, optional; integer), `yearTo` (int, optional; integer), `engineCode` (s, optional; text), `axle` (s, optional; text), `chassisRange` (s, optional; text), `gearbox` (s, optional; text), `market` (s, optional; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Catalog Clerk | Define vehicle variant |
| edit-draft | DRAFT → DRAFT | Catalog Clerk | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Catalog Clerk | Validate identity and year range |
| approve | REVIEW → ACTIVE | Stock Manager | Publish variant |
| retire | ACTIVE → RETIRED | Catalog Clerk | Stop new fitment links |

Action payloads:
- `create`: `make` (s, required; text), `model` (s, required; text), `series` (s, optional; text), `yearFrom` (int, optional; integer), `yearTo` (int, optional; integer), `engineCode` (s, optional; text), `axle` (s, optional; text), `chassisRange` (s, optional; text), `gearbox` (s, optional; text), `market` (s, optional; text). Online server authority required.
- `edit-draft`: `make` (s, required; text), `model` (s, required; text), `series` (s, optional; text), `yearFrom` (int, optional; integer), `yearTo` (int, optional; integer), `engineCode` (s, optional; text), `axle` (s, optional; text), `chassisRange` (s, optional; text), `gearbox` (s, optional; text), `market` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `retire`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M04-F01-L** `/catalog/vehicles` — UX-LIST-01. Columns: make, model, series, engineCode, status; filters: make, model, status
- **M04-F01-D** `/catalog/vehicles/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: make, model, series, status; permitted actions: edit-draft, submit, approve, retire
- **M04-F01-A** `/catalog/vehicles/:id/actions/:action` — UX-FORM-01. Create: `/catalog/vehicles/new`; action forms: create, edit-draft, submit, approve, retire

#### API operations
- `GET /api/v1/catalog/vehicles` — permission `vehicles:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/catalog/vehicles/{id}` — permission `vehicles:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/catalog/vehicles` — permission `vehicles:create`. Payload fields: make, model, series, yearFrom, yearTo, engineCode, axle, chassisRange, gearbox, market
- `POST /api/v1/catalog/vehicles/{id}/actions/edit-draft` — permission `vehicles:edit-draft`. Payload fields: make, model, series, yearFrom, yearTo, engineCode, axle, chassisRange, gearbox, market
- `POST /api/v1/catalog/vehicles/{id}/actions/submit` — permission `vehicles:submit`. Payload fields: notes
- `POST /api/v1/catalog/vehicles/{id}/actions/approve` — permission `vehicles:approve`. Payload fields: reason, evidence
- `POST /api/v1/catalog/vehicles/{id}/actions/retire` — permission `vehicles:retire`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Year range ordered; no VIN decoding claim without licensed source

#### Acceptance cases (not executed)
- **M04-F01-T01 happy_path** — Given Authorized Catalog Clerk with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Stop new fitment links; read detail and audit agree, no unrelated state changes.
- **M04-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M04-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Year range ordered; no VIN decoding claim without licensed source; reject unsafe request with field/problem details and no partial posting.
- **M04-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M04-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M04-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M04-F02 — Compatibility evidence and review
**Primary actors:** Catalog Clerk. **Eligible reviewers:** Stock Manager.
**Web:** `/catalog/fitments`. **Mobile:** `/(app)/catalog/fitments` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Unverified or disputed links visibly flagged
- VIN optional and restricted
- no automatic guaranteed fitment

**Form and query fields:** `partId` (ref, required; reference-picker), `vehicleId` (ref, required; reference-picker), `qualifiers` (json, optional; structured-editor), `source` (s, required; text), `evidence` (attachment, optional; secure-file-upload), `verifiedOn` (date, optional; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Catalog Clerk | Record fitment evidence |
| edit-draft | DRAFT → DRAFT | Catalog Clerk | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Catalog Clerk | Compare manufacturer restrictions |
| approve | REVIEW → ACTIVE | Stock Manager | Publish reviewed compatibility |
| dispute | ACTIVE → DISPUTED | Catalog Clerk | Hide confident fitment until review |
| retire | ACTIVE, DISPUTED → RETIRED | Catalog Clerk | End validity |

Action payloads:
- `create`: `partId` (ref, required; reference-picker), `vehicleId` (ref, required; reference-picker), `qualifiers` (json, optional; structured-editor), `source` (s, required; text), `evidence` (attachment, optional; secure-file-upload), `verifiedOn` (date, optional; date). Online server authority required.
- `edit-draft`: `partId` (ref, required; reference-picker), `vehicleId` (ref, required; reference-picker), `qualifiers` (json, optional; structured-editor), `source` (s, required; text), `evidence` (attachment, optional; secure-file-upload), `verifiedOn` (date, optional; date). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `dispute`: `notes` (s, optional; text). Online server authority required.
- `retire`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M04-F02-L** `/catalog/fitments` — UX-LIST-01. Columns: partId, vehicleId, source, status; filters: vehicleId, status
- **M04-F02-D** `/catalog/fitments/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: partId, vehicleId, source, status; permitted actions: edit-draft, submit, approve, dispute, retire
- **M04-F02-A** `/catalog/fitments/:id/actions/:action` — UX-FORM-01. Create: `/catalog/fitments/new`; action forms: create, edit-draft, submit, approve, dispute, retire

#### API operations
- `GET /api/v1/catalog/fitments` — permission `fitments:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/catalog/fitments/{id}` — permission `fitments:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/catalog/fitments` — permission `fitments:create`. Payload fields: partId, vehicleId, qualifiers, source, evidence, verifiedOn
- `POST /api/v1/catalog/fitments/{id}/actions/edit-draft` — permission `fitments:edit-draft`. Payload fields: partId, vehicleId, qualifiers, source, evidence, verifiedOn
- `POST /api/v1/catalog/fitments/{id}/actions/submit` — permission `fitments:submit`. Payload fields: notes
- `POST /api/v1/catalog/fitments/{id}/actions/approve` — permission `fitments:approve`. Payload fields: reason, evidence
- `POST /api/v1/catalog/fitments/{id}/actions/dispute` — permission `fitments:dispute`. Payload fields: notes
- `POST /api/v1/catalog/fitments/{id}/actions/retire` — permission `fitments:retire`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Unverified or disputed links visibly flagged; VIN optional and restricted; no automatic guaranteed fitment

#### Acceptance cases (not executed)
- **M04-F02-T01 happy_path** — Given Authorized Catalog Clerk with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then End validity; read detail and audit agree, no unrelated state changes.
- **M04-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M04-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Unverified or disputed links visibly flagged; VIN optional and restricted; no automatic guaranteed fitment; reject unsafe request with field/problem details and no partial posting.
- **M04-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M04-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M04-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M04-F03 — Alternative and supersession graph
**Primary actors:** Catalog Clerk. **Eligible reviewers:** Stock Manager.
**Web:** `/catalog/substitutions`. **Mobile:** `/(app)/catalog/substitutions` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No self edges
- supersession cycles rejected
- no implicit transitive interchangeability
- user confirms fitment

**Form and query fields:** `fromPartId` (ref, required; reference-picker), `toPartId` (ref, required; reference-picker), `relation` (enum(ALTERNATIVE/SUPERSEDES), required; select), `direction` (enum(ONE_WAY/BOTH), required; select), `qualifiers` (json, optional; structured-editor), `source` (s, required; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Catalog Clerk | Propose replacement relation |
| edit-draft | DRAFT → DRAFT | Catalog Clerk | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Catalog Clerk | Check evidence and direction |
| approve | REVIEW → ACTIVE | Stock Manager | Index explicit alternative |
| retire | ACTIVE → RETIRED | Catalog Clerk | Remove from new suggestions |

Action payloads:
- `create`: `fromPartId` (ref, required; reference-picker), `toPartId` (ref, required; reference-picker), `relation` (enum(ALTERNATIVE/SUPERSEDES), required; select), `direction` (enum(ONE_WAY/BOTH), required; select), `qualifiers` (json, optional; structured-editor), `source` (s, required; text). Online server authority required.
- `edit-draft`: `fromPartId` (ref, required; reference-picker), `toPartId` (ref, required; reference-picker), `relation` (enum(ALTERNATIVE/SUPERSEDES), required; select), `direction` (enum(ONE_WAY/BOTH), required; select), `qualifiers` (json, optional; structured-editor), `source` (s, required; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `retire`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M04-F03-L** `/catalog/substitutions` — UX-LIST-01. Columns: fromPartId, toPartId, relation, status; filters: relation, status
- **M04-F03-D** `/catalog/substitutions/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: fromPartId, toPartId, relation, status; permitted actions: edit-draft, submit, approve, retire
- **M04-F03-A** `/catalog/substitutions/:id/actions/:action` — UX-FORM-01. Create: `/catalog/substitutions/new`; action forms: create, edit-draft, submit, approve, retire

#### API operations
- `GET /api/v1/catalog/substitutions` — permission `substitutions:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/catalog/substitutions/{id}` — permission `substitutions:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/catalog/substitutions` — permission `substitutions:create`. Payload fields: fromPartId, toPartId, relation, direction, qualifiers, source
- `POST /api/v1/catalog/substitutions/{id}/actions/edit-draft` — permission `substitutions:edit-draft`. Payload fields: fromPartId, toPartId, relation, direction, qualifiers, source
- `POST /api/v1/catalog/substitutions/{id}/actions/submit` — permission `substitutions:submit`. Payload fields: notes
- `POST /api/v1/catalog/substitutions/{id}/actions/approve` — permission `substitutions:approve`. Payload fields: reason, evidence
- `POST /api/v1/catalog/substitutions/{id}/actions/retire` — permission `substitutions:retire`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No self edges; supersession cycles rejected; no implicit transitive interchangeability; user confirms fitment

#### Acceptance cases (not executed)
- **M04-F03-T01 happy_path** — Given Authorized Catalog Clerk with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Remove from new suggestions; read detail and audit agree, no unrelated state changes.
- **M04-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M04-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No self edges; supersession cycles rejected; no implicit transitive interchangeability; user confirms fitment; reject unsafe request with field/problem details and no partial posting.
- **M04-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M04-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M04-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M05 — Inventory Ledger & Availability
**Baseline workflow:** Authorized source command → validate allocation and locks → append paired movement → update projection/journal → publish status
**Retained feature requirements:**
- Location/bin stock
- lot/serial
- saleable/quarantine/damaged/in-transit buckets
- reservations
- offline earmarks
- cost history
- movement history
- as-of stock
- barcode lookup
- reorder points
- immutable ledger
- negative-stock block

### M05-F01 — Stock balance and as-of inquiry
**Primary actors:** Stock Manager, Warehouse Clerk, Shop Employee, Owner, Auditor, Branch Manager, Salesperson, Cashier. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/inventory/stock-positions`. **Mobile:** `/(app)/inventory/stock-positions` (cache). Scoped cached read, timestamp visible; no cost/payroll cache unless explicitly approved; read-only while disconnected.
**Business rules:**
- No update endpoint
- availability excludes reservations and unreconciled grants
- cost restricted
- as-of time uses posting sequence and timezone

**Form and query fields:** `partId` (ref, optional; reference-picker), `branchId` (ref, optional; reference-picker), `locationId` (ref, optional; reference-picker), `binId` (ref, optional; reference-picker), `bucket` (enum(SALEABLE/QUARANTINE/DAMAGED/HOLD/TRANSIT), optional; select), `asOf` (dt, optional; datetime)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| query | ANY_AUTHORIZED → VIEW | Stock Manager, Warehouse Clerk, Shop Employee, Owner, Auditor, Branch Manager, Salesperson, Cashier | Read authoritative scoped ledger projection and freshness |

Action payloads:
- `query`: `partId` (ref, optional; reference-picker), `branchId` (ref, optional; reference-picker), `locationId` (ref, optional; reference-picker), `binId` (ref, optional; reference-picker), `bucket` (enum(SALEABLE/QUARANTINE/DAMAGED/HOLD/TRANSIT), optional; select), `asOf` (dt, optional; datetime). Scoped cache permitted.

#### Screens and layout
- **M05-F01-L** `/inventory/stock-positions` — UX-LIST-01. Columns: partId, locationId, binId, bucket, onHand, reserved, available, lastSyncAt; filters: branchId, locationId, partId, bucket
- **M05-F01-D** `/inventory/stock-positions/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: partId, locationId, binId; permitted actions: 

#### API operations
- `GET /api/v1/inventory/stock-positions` — permission `stock-positions:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/inventory/stock-positions/{id}` — permission `stock-positions:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness

#### Data ownership and validation
Read projection from owning domain; no independent balance or transaction table
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No update endpoint; availability excludes reservations and unreconciled grants; cost restricted; as-of time uses posting sequence and timezone

#### Acceptance cases (not executed)
- **M05-F01-T01 happy_path** — Given Authorized Stock Manager with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Read authoritative scoped ledger projection and freshness; read detail and audit agree, no unrelated state changes.
- **M05-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M05-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No update endpoint; availability excludes reservations and unreconciled grants; cost restricted; as-of time uses posting sequence and timezone; reject unsafe request with field/problem details and no partial posting.
- **M05-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.

### M05-F02 — Movement ledger and trace
**Primary actors:** Stock Manager, Warehouse Clerk, Shop Employee, Owner, Auditor, Accountant. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/inventory/stock-movements`. **Mobile:** `/(app)/inventory/stock-movements` (cache). Scoped cached read, timestamp visible; no cost/payroll cache unless explicitly approved; read-only while disconnected.
**Business rules:**
- Immutable
- no create from this screen
- source document scoped separately
- costs permission gated

**Form and query fields:** `partId` (ref, optional; reference-picker), `locationId` (ref, optional; reference-picker), `documentId` (ref, optional; reference-picker), `fromDate` (date, optional; date), `toDate` (date, optional; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| query | ANY_AUTHORIZED → VIEW | Stock Manager, Warehouse Clerk, Shop Employee, Owner, Auditor, Accountant | Show source destination actor approval quantities and posting references |

Action payloads:
- `query`: `partId` (ref, optional; reference-picker), `locationId` (ref, optional; reference-picker), `documentId` (ref, optional; reference-picker), `fromDate` (date, optional; date), `toDate` (date, optional; date). Scoped cache permitted.

#### Screens and layout
- **M05-F02-L** `/inventory/stock-movements` — UX-LIST-01. Columns: movementRef, partId, source, destination, quantity, postedAt, actorId; filters: partId, locationId, fromDate, toDate
- **M05-F02-D** `/inventory/stock-movements/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: movementRef, partId, source; permitted actions: 

#### API operations
- `GET /api/v1/inventory/stock-movements` — permission `stock-movements:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/inventory/stock-movements/{id}` — permission `stock-movements:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness

#### Data ownership and validation
Read projection from owning domain; no independent balance or transaction table
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Immutable; no create from this screen; source document scoped separately; costs permission gated

#### Acceptance cases (not executed)
- **M05-F02-T01 happy_path** — Given Authorized Stock Manager with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Show source destination actor approval quantities and posting references; read detail and audit agree, no unrelated state changes.
- **M05-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M05-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Immutable; no create from this screen; source document scoped separately; costs permission gated; reject unsafe request with field/problem details and no partial posting.
- **M05-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.

### M05-F03 — Reservation inquiry and expiry
**Primary actors:** Stock Manager, Warehouse Clerk, Shop Employee, Owner, Auditor. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/inventory/stock-reservations`. **Mobile:** `/(app)/inventory/stock-reservations` (cache). Scoped cached read, timestamp visible; no cost/payroll cache unless explicitly approved; read-only while disconnected.
**Business rules:**
- Expiry performed by originating module command/job under lock
- grant allocations cannot be reclaimed by expiry alone

**Form and query fields:** `partId` (ref, optional; reference-picker), `locationId` (ref, optional; reference-picker), `sourceId` (ref, optional; reference-picker)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| query | ANY_AUTHORIZED → VIEW | Stock Manager, Warehouse Clerk, Shop Employee, Owner, Auditor | Show active and consumed reservations linked to originating documents |

Action payloads:
- `query`: `partId` (ref, optional; reference-picker), `locationId` (ref, optional; reference-picker), `sourceId` (ref, optional; reference-picker). Scoped cache permitted.

#### Screens and layout
- **M05-F03-L** `/inventory/stock-reservations` — UX-LIST-01. Columns: partId, locationId, sourceId, reservedQty, expiresAt, status; filters: locationId, status
- **M05-F03-D** `/inventory/stock-reservations/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: partId, locationId, sourceId, status; permitted actions: 

#### API operations
- `GET /api/v1/inventory/stock-reservations` — permission `stock-reservations:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/inventory/stock-reservations/{id}` — permission `stock-reservations:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness

#### Data ownership and validation
Read projection from owning domain; no independent balance or transaction table
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Expiry performed by originating module command/job under lock; grant allocations cannot be reclaimed by expiry alone

#### Acceptance cases (not executed)
- **M05-F03-T01 happy_path** — Given Authorized Stock Manager with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Show active and consumed reservations linked to originating documents; read detail and audit agree, no unrelated state changes.
- **M05-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M05-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Expiry performed by originating module command/job under lock; grant allocations cannot be reclaimed by expiry alone; reject unsafe request with field/problem details and no partial posting.
- **M05-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.

### M05-F04 — Lot serial and valuation inquiry
**Primary actors:** Stock Manager, Warehouse Clerk, Owner, Auditor, Accountant. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/inventory/traceability`. **Mobile:** `/(app)/inventory/traceability` (cache). Scoped cached read, timestamp visible; no cost/payroll cache unless explicitly approved; read-only while disconnected.
**Business rules:**
- Serial globally unique per product
- not more than one live bucket
- physical trace never altered by cost correction

**Form and query fields:** `partId` (ref, optional; reference-picker), `lotNumber` (s, optional; text), `serialNumber` (s, optional; text), `asOf` (dt, optional; datetime)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| query | ANY_AUTHORIZED → VIEW | Stock Manager, Warehouse Clerk, Owner, Auditor, Accountant | Trace inbound to current bucket and outgoing documents; valuation restricted |

Action payloads:
- `query`: `partId` (ref, optional; reference-picker), `lotNumber` (s, optional; text), `serialNumber` (s, optional; text), `asOf` (dt, optional; datetime). Scoped cache permitted.

#### Screens and layout
- **M05-F04-L** `/inventory/traceability` — UX-LIST-01. Columns: partId, lotNumber, serialNumber, locationId, status; filters: partId, locationId, status
- **M05-F04-D** `/inventory/traceability/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: partId, lotNumber, serialNumber, status; permitted actions: 

#### API operations
- `GET /api/v1/inventory/traceability` — permission `traceability:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/inventory/traceability/{id}` — permission `traceability:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness

#### Data ownership and validation
Read projection from owning domain; no independent balance or transaction table
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Serial globally unique per product; not more than one live bucket; physical trace never altered by cost correction

#### Acceptance cases (not executed)
- **M05-F04-T01 happy_path** — Given Authorized Stock Manager with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Trace inbound to current bucket and outgoing documents; valuation restricted; read detail and audit agree, no unrelated state changes.
- **M05-F04-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M05-F04-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Serial globally unique per product; not more than one live bucket; physical trace never altered by cost correction; reject unsafe request with field/problem details and no partial posting.
- **M05-F04-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.

## M06 — Transfer Requests & Approvals
**Baseline workflow:** Shop requests → stock manager approves or rejects → reserve source stock → dispatch and receive through M07 → resolve discrepancies
**Retained feature requirements:**
- Stock request
- sourcing suggestions
- quantity approval/partial approval
- reservation
- change invalidation
- cancellation
- multi-line approval
- delegation
- reason
- linked documents
- status timeline
- notifications

### M06-F01 — Transfer requests and approvals
**Primary actors:** Shop Employee, Warehouse Clerk, Stock Manager, Branch Manager, Shop Manager. **Eligible reviewers:** Stock Manager, Deputy Stock Manager, Owner.
**Web:** `/inventory/transfers`. **Mobile:** `/(app)/inventory/transfers` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- Approval exact version and line quantities
- source != destination
- partial approval supported
- cancel cannot undo dispatched quantity
- requester != approver

**Form and query fields:** `sourceLocationId` (ref, optional; reference-picker), `destinationLocationId` (ref, required; reference-picker), `lines` (lines(partId:ref!,requestedQty:qty!,uom:s!), required; line-editor), `neededOn` (date, optional; date), `reason` (s, required; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Shop Employee, Warehouse Clerk, Stock Manager, Branch Manager, Shop Manager | Prepare request without stock effect |
| edit-draft | DRAFT → DRAFT | Shop Employee, Warehouse Clerk, Stock Manager, Branch Manager, Shop Manager | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → SUBMITTED | Shop Employee, Warehouse Clerk, Stock Manager, Branch Manager, Shop Manager | Route to independent stock approver |
| approve | SUBMITTED → APPROVED | Stock Manager, Deputy Stock Manager | Reserve approved quantities atomically and record rejected remainder |
| reject | SUBMITTED → REJECTED | Stock Manager, Deputy Stock Manager | Record reason without movement |
| cancel | DRAFT, SUBMITTED, APPROVED, PARTIALLY_APPROVED → CANCELLED | Stock Manager, Deputy Stock Manager | Release only undisbursed reservations |

Action payloads:
- `create`: `sourceLocationId` (ref, optional; reference-picker), `destinationLocationId` (ref, required; reference-picker), `lines` (lines(partId:ref!,requestedQty:qty!,uom:s!), required; line-editor), `neededOn` (date, optional; date), `reason` (s, required; text). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `sourceLocationId` (ref, optional; reference-picker), `destinationLocationId` (ref, required; reference-picker), `lines` (lines(partId:ref!,requestedQty:qty!,uom:s!), required; line-editor), `neededOn` (date, optional; date), `reason` (s, required; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `sourceLocationId` (ref, required; reference-picker), `lines` (lines(lineId:ref!,approvedQty:qty0!,reason:s), required; line-editor), `expiresAt` (dt, required; datetime). Independent reviewer required. Online server authority required.
- `reject`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `cancel`: `lines` (lines(lineId:ref!,qty:qty!), required; line-editor), `reason` (s, required; text). Online server authority required.

#### Screens and layout
- **M06-F01-L** `/inventory/transfers` — UX-LIST-01. Columns: reference, sourceLocationId, destinationLocationId, requestedBy, status; filters: branchId, sourceLocationId, destinationLocationId, status
- **M06-F01-D** `/inventory/transfers/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, sourceLocationId, destinationLocationId, status; permitted actions: edit-draft, submit, approve, reject, cancel
- **M06-F01-A** `/inventory/transfers/:id/actions/:action` — UX-FORM-01. Create: `/inventory/transfers/new`; action forms: create, edit-draft, submit, approve, reject, cancel

#### API operations
- `GET /api/v1/inventory/transfers` — permission `transfers:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/inventory/transfers/{id}` — permission `transfers:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/inventory/transfers` — permission `transfers:create`. Payload fields: sourceLocationId, destinationLocationId, lines, neededOn, reason
- `POST /api/v1/inventory/transfers/{id}/actions/edit-draft` — permission `transfers:edit-draft`. Payload fields: sourceLocationId, destinationLocationId, lines, neededOn, reason
- `POST /api/v1/inventory/transfers/{id}/actions/submit` — permission `transfers:submit`. Payload fields: notes
- `POST /api/v1/inventory/transfers/{id}/actions/approve` — permission `transfers:approve`. Payload fields: sourceLocationId, lines, expiresAt
- `POST /api/v1/inventory/transfers/{id}/actions/reject` — permission `transfers:reject`. Payload fields: reason, evidence
- `POST /api/v1/inventory/transfers/{id}/actions/cancel` — permission `transfers:cancel`. Payload fields: lines, reason

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Approval exact version and line quantities; source != destination; partial approval supported; cancel cannot undo dispatched quantity; requester != approver

#### Acceptance cases (not executed)
- **M06-F01-T01 happy_path** — Given Authorized Shop Employee with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Release only undisbursed reservations; read detail and audit agree, no unrelated state changes.
- **M06-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M06-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Approval exact version and line quantities; source != destination; partial approval supported; cancel cannot undo dispatched quantity; requester != approver; reject unsafe request with field/problem details and no partial posting.
- **M06-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M06-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M06-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M06-F01-T-REJECT maker_checker** — Given Maker also has reviewer role; when Maker attempts reject directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M06-F02 — Transfer sourcing and shortage suggestions
**Primary actors:** Stock Manager, Branch Manager, Shop Manager. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/inventory/transfer-sourcing`. **Mobile:** `/(app)/inventory/transfer-sourcing` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Suggestions never reserve
- hide disallowed source details from shop staff
- stale source excluded from automatic suggestions

**Form and query fields:** `destinationLocationId` (ref, required; reference-picker), `partId` (ref, required; reference-picker), `quantity` (qty, required; decimal)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| query | ANY_AUTHORIZED → VIEW | Stock Manager, Branch Manager, Shop Manager | Rank eligible sources by available quantity lead time and freshness |

Action payloads:
- `query`: `destinationLocationId` (ref, required; reference-picker), `partId` (ref, required; reference-picker), `quantity` (qty, required; decimal). Online server authority required.

#### Screens and layout
- **M06-F02-L** `/inventory/transfer-sourcing` — UX-LIST-01. Columns: partId, locationId, available, leadTime, lastSyncAt; filters: partId, locationId
- **M06-F02-D** `/inventory/transfer-sourcing/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: partId, locationId, available; permitted actions: 

#### API operations
- `GET /api/v1/inventory/transfer-sourcing` — permission `transfer-sourcing:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/inventory/transfer-sourcing/{id}` — permission `transfer-sourcing:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness

#### Data ownership and validation
Read projection from owning domain; no independent balance or transaction table
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Suggestions never reserve; hide disallowed source details from shop staff; stale source excluded from automatic suggestions

#### Acceptance cases (not executed)
- **M06-F02-T01 happy_path** — Given Authorized Stock Manager with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Rank eligible sources by available quantity lead time and freshness; read detail and audit agree, no unrelated state changes.
- **M06-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M06-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Suggestions never reserve; hide disallowed source details from shop staff; stale source excluded from automatic suggestions; reject unsafe request with field/problem details and no partial posting.
- **M06-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.

### M06-F03 — Change cancellation and expiry review
**Primary actors:** Shop Employee, Warehouse Clerk, Stock Manager, Branch Manager, Shop Manager. **Eligible reviewers:** Stock Manager, Deputy Stock Manager, Owner.
**Web:** `/inventory/transfer-amendments`. **Mobile:** `/(app)/inventory/transfer-amendments` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- Already dispatched lines immutable
- no negative reservation
- changes require new independent approval
- expiry affects only unshipped quantity

**Form and query fields:** `transferId` (ref, required; reference-picker), `reason` (s, required; text), `lines` (lines(lineId:ref!,revisedQty:qty!), optional; line-editor)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Shop Employee, Warehouse Clerk, Stock Manager, Branch Manager, Shop Manager | Request revision or undisbursed cancellation |
| edit-draft | DRAFT → DRAFT | Shop Employee, Warehouse Clerk, Stock Manager, Branch Manager, Shop Manager | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Shop Employee, Warehouse Clerk, Stock Manager, Branch Manager, Shop Manager | Invalidate old approval for changed unshipped lines |
| approve | REVIEW → CLOSED | Stock Manager, Deputy Stock Manager, Owner | Re-reserve under current stock or release remainder |

Action payloads:
- `create`: `transferId` (ref, required; reference-picker), `reason` (s, required; text), `lines` (lines(lineId:ref!,revisedQty:qty!), optional; line-editor). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `transferId` (ref, required; reference-picker), `reason` (s, required; text), `lines` (lines(lineId:ref!,revisedQty:qty!), optional; line-editor). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M06-F03-L** `/inventory/transfer-amendments` — UX-LIST-01. Columns: transferId, reason, status; filters: status
- **M06-F03-D** `/inventory/transfer-amendments/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: transferId, reason, status, status; permitted actions: edit-draft, submit, approve
- **M06-F03-A** `/inventory/transfer-amendments/:id/actions/:action` — UX-FORM-01. Create: `/inventory/transfer-amendments/new`; action forms: create, edit-draft, submit, approve

#### API operations
- `GET /api/v1/inventory/transfer-amendments` — permission `transfer-amendments:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/inventory/transfer-amendments/{id}` — permission `transfer-amendments:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/inventory/transfer-amendments` — permission `transfer-amendments:create`. Payload fields: transferId, reason, lines
- `POST /api/v1/inventory/transfer-amendments/{id}/actions/edit-draft` — permission `transfer-amendments:edit-draft`. Payload fields: transferId, reason, lines
- `POST /api/v1/inventory/transfer-amendments/{id}/actions/submit` — permission `transfer-amendments:submit`. Payload fields: notes
- `POST /api/v1/inventory/transfer-amendments/{id}/actions/approve` — permission `transfer-amendments:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Already dispatched lines immutable; no negative reservation; changes require new independent approval; expiry affects only unshipped quantity

#### Acceptance cases (not executed)
- **M06-F03-T01 happy_path** — Given Authorized Shop Employee with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Re-reserve under current stock or release remainder; read detail and audit agree, no unrelated state changes.
- **M06-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M06-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Already dispatched lines immutable; no negative reservation; changes require new independent approval; expiry affects only unshipped quantity; reject unsafe request with field/problem details and no partial posting.
- **M06-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M06-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M06-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M07 — Warehouse Dispatch & Receiving
**Baseline workflow:** Pick approved lines → scan and dispatch → source decreases/transit increases → destination receiver independently confirms → accepted stock increases/transit decreases → resolve shortages
**Retained feature requirements:**
- Pick/pack list
- bin scanning
- dispatch note
- package seal
- carrier/driver reference
- shipment tracking
- in-transit
- receipt quantity per line
- partial receipt
- quarantine
- discrepancy cases
- proof of handover

### M07-F01 — Picking packing and dispatch
**Primary actors:** Warehouse Clerk. **Eligible reviewers:** Stock Manager, Deputy Stock Manager.
**Web:** `/warehouse/shipments`. **Mobile:** `/(app)/warehouse/shipments` (task). Assigned scan/operational tasks; online mutation, disconnected evidence stays pending.
**Business rules:**
- Dispatch allowed only by valid approval for exact lines
- no overpick
- same dispatch cannot replay
- clerk authorized source location

**Form and query fields:** `transferId` (ref, required; reference-picker), `lines` (lines(lineId:ref!,binId:ref!,qty:qty!,serial:s,lot:s), required; line-editor), `seal` (s, optional; text), `carrier` (s, optional; text), `driverRef` (s, optional; text), `proof` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Warehouse Clerk | Generate pick task from approved transfer |
| edit-draft | DRAFT → DRAFT | Warehouse Clerk | Update only draft fields with optimistic version; record change history; no posting. |
| pick | DRAFT → PICKING | Warehouse Clerk | Scan assigned bins and validate picks |
| pack | PICKING → PACKED | Warehouse Clerk | Record package and seal |
| dispatch | PACKED → DISPATCHED | Warehouse Clerk | Consume approved reservation and move source stock to transit |

Action payloads:
- `create`: `transferId` (ref, required; reference-picker), `lines` (lines(lineId:ref!,binId:ref!,qty:qty!,serial:s,lot:s), required; line-editor), `seal` (s, optional; text), `carrier` (s, optional; text), `driverRef` (s, optional; text), `proof` (attachment, optional; secure-file-upload). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `transferId` (ref, required; reference-picker), `lines` (lines(lineId:ref!,binId:ref!,qty:qty!,serial:s,lot:s), required; line-editor), `seal` (s, optional; text), `carrier` (s, optional; text), `driverRef` (s, optional; text), `proof` (attachment, optional; secure-file-upload). Online server authority required.
- `pick`: `lines` (lines(lineId:ref!,binId:ref!,qty:qty!,lot:s,serial:s), required; line-editor). Online server authority required.
- `pack`: `seal` (s, required; text), `packageCount` (int, required; integer), `proof` (attachment, optional; secure-file-upload). Online server authority required.
- `dispatch`: `carrier` (s, optional; text), `driverRef` (s, optional; text), `proof` (attachment, required; secure-file-upload), `handoverAt` (dt, required; datetime). Online server authority required.

#### Screens and layout
- **M07-F01-L** `/warehouse/shipments` — UX-LIST-01. Columns: reference, transferId, sourceLocationId, destinationLocationId, status; filters: sourceLocationId, destinationLocationId, status
- **M07-F01-D** `/warehouse/shipments/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, transferId, sourceLocationId, status; permitted actions: edit-draft, pick, pack, dispatch
- **M07-F01-A** `/warehouse/shipments/:id/actions/:action` — UX-FORM-01. Create: `/warehouse/shipments/new`; action forms: create, edit-draft, pick, pack, dispatch

#### API operations
- `GET /api/v1/warehouse/shipments` — permission `shipments:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/warehouse/shipments/{id}` — permission `shipments:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/warehouse/shipments` — permission `shipments:create`. Payload fields: transferId, lines, seal, carrier, driverRef, proof
- `POST /api/v1/warehouse/shipments/{id}/actions/edit-draft` — permission `shipments:edit-draft`. Payload fields: transferId, lines, seal, carrier, driverRef, proof
- `POST /api/v1/warehouse/shipments/{id}/actions/pick` — permission `shipments:pick`. Payload fields: lines
- `POST /api/v1/warehouse/shipments/{id}/actions/pack` — permission `shipments:pack`. Payload fields: seal, packageCount, proof
- `POST /api/v1/warehouse/shipments/{id}/actions/dispatch` — permission `shipments:dispatch`. Payload fields: carrier, driverRef, proof, handoverAt

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Dispatch allowed only by valid approval for exact lines; no overpick; same dispatch cannot replay; clerk authorized source location

#### Acceptance cases (not executed)
- **M07-F01-T01 happy_path** — Given Authorized Warehouse Clerk with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Consume approved reservation and move source stock to transit; read detail and audit agree, no unrelated state changes.
- **M07-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M07-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Dispatch allowed only by valid approval for exact lines; no overpick; same dispatch cannot replay; clerk authorized source location; reject unsafe request with field/problem details and no partial posting.
- **M07-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M07-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.

### M07-F02 — Destination receipt confirmation
**Primary actors:** Warehouse Clerk, Shop Employee. **Eligible reviewers:** Stock Manager, Deputy Stock Manager.
**Web:** `/warehouse/transfer-receipts`. **Mobile:** `/(app)/warehouse/transfer-receipts` (queue). Capture append-only evidence locally; server validates; no posted balance until acknowledgement.
**Business rules:**
- Receiver different from dispatcher
- quantities reconcile to outstanding dispatched
- unexpected excess segregated not saleable
- offline receipt only pending evidence

**Form and query fields:** `shipmentId` (ref, required; reference-picker), `lines` (lines(lineId:ref!,goodQty:qty0!,damagedQty:qty0!,missingQty:qty0!,excessQty:qty0!,lot:s,serial:s), required; line-editor), `proof` (attachment, optional; secure-file-upload), `notes` (s, optional; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Warehouse Clerk, Shop Employee | Record physical handover |
| edit-draft | DRAFT → DRAFT | Warehouse Clerk, Shop Employee | Update only draft fields with optimistic version; record change history; no posting. |
| confirm | DRAFT → POSTED | Warehouse Clerk, Shop Employee | Move confirmed goods to saleable or quarantine and keep missing in transit |
| report-exception | DRAFT, POSTED → EXCEPTION | Warehouse Clerk, Shop Employee | Open linked discrepancy for excess missing or damage |

Action payloads:
- `create`: `shipmentId` (ref, required; reference-picker), `lines` (lines(lineId:ref!,goodQty:qty0!,damagedQty:qty0!,missingQty:qty0!,excessQty:qty0!,lot:s,serial:s), required; line-editor), `proof` (attachment, optional; secure-file-upload), `notes` (s, optional; text). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `shipmentId` (ref, required; reference-picker), `lines` (lines(lineId:ref!,goodQty:qty0!,damagedQty:qty0!,missingQty:qty0!,excessQty:qty0!,lot:s,serial:s), required; line-editor), `proof` (attachment, optional; secure-file-upload), `notes` (s, optional; text). Online server authority required.
- `confirm`: `lines` (lines(lineId:ref!,goodQty:qty0!,damagedQty:qty0!,missingQty:qty0!,excessQty:qty0!,lot:s,serial:s), required; line-editor), `proof` (attachment, optional; secure-file-upload), `notes` (s, optional; text). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `report-exception`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M07-F02-L** `/warehouse/transfer-receipts` — UX-LIST-01. Columns: reference, shipmentId, destinationLocationId, receivedBy, status; filters: destinationLocationId, status
- **M07-F02-D** `/warehouse/transfer-receipts/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, shipmentId, destinationLocationId, status; permitted actions: edit-draft, confirm, report-exception
- **M07-F02-A** `/warehouse/transfer-receipts/:id/actions/:action` — UX-FORM-01. Create: `/warehouse/transfer-receipts/new`; action forms: create, edit-draft, confirm, report-exception

#### API operations
- `GET /api/v1/warehouse/transfer-receipts` — permission `transfer-receipts:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/warehouse/transfer-receipts/{id}` — permission `transfer-receipts:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/warehouse/transfer-receipts` — permission `transfer-receipts:create`. Payload fields: shipmentId, lines, proof, notes
- `POST /api/v1/warehouse/transfer-receipts/{id}/actions/edit-draft` — permission `transfer-receipts:edit-draft`. Payload fields: shipmentId, lines, proof, notes
- `POST /api/v1/warehouse/transfer-receipts/{id}/actions/confirm` — permission `transfer-receipts:confirm`. Payload fields: lines, proof, notes
- `POST /api/v1/warehouse/transfer-receipts/{id}/actions/report-exception` — permission `transfer-receipts:report-exception`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Receiver different from dispatcher; quantities reconcile to outstanding dispatched; unexpected excess segregated not saleable; offline receipt only pending evidence

#### Acceptance cases (not executed)
- **M07-F02-T01 happy_path** — Given Authorized Warehouse Clerk with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Open linked discrepancy for excess missing or damage; read detail and audit agree, no unrelated state changes.
- **M07-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M07-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Receiver different from dispatcher; quantities reconcile to outstanding dispatched; unexpected excess segregated not saleable; offline receipt only pending evidence; reject unsafe request with field/problem details and no partial posting.
- **M07-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M07-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.

### M07-F03 — Shipment discrepancy investigation
**Primary actors:** Warehouse Clerk, Shop Employee, Stock Manager. **Eligible reviewers:** Stock Manager, Deputy Stock Manager, Owner.
**Web:** `/warehouse/transfer-discrepancies`. **Mobile:** `/(app)/warehouse/transfer-discrepancies` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- Independent reviewer
- high-risk write-off dual approval
- no auto-close
- receipt and discrepancy quantities conserved

**Form and query fields:** `shipmentId` (ref, required; reference-picker), `lineId` (ref, required; reference-picker), `kind` (enum(MISSING/DAMAGE/EXCESS/WRONG_ITEM), required; select), `qty` (qty, required; decimal), `evidence` (attachment, optional; secure-file-upload), `proposedResolution` (enum(LATER_RECEIPT/RETURN/LOSS/QUARANTINE_RELEASE/FOUND_STOCK), required; select), `reason` (s, required; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → OPEN | Warehouse Clerk, Shop Employee, Stock Manager | Record exception without hiding loss |
| submit | OPEN → REVIEW | Warehouse Clerk, Shop Employee, Stock Manager | Prepare evidence and resolution |
| approve | REVIEW → RESOLVED | Stock Manager, Deputy Stock Manager, Owner | Apply authorized compensating stock and GL effects |

Action payloads:
- `create`: `shipmentId` (ref, required; reference-picker), `lineId` (ref, required; reference-picker), `kind` (enum(MISSING/DAMAGE/EXCESS/WRONG_ITEM), required; select), `qty` (qty, required; decimal), `evidence` (attachment, optional; secure-file-upload), `proposedResolution` (enum(LATER_RECEIPT/RETURN/LOSS/QUARANTINE_RELEASE/FOUND_STOCK), required; select), `reason` (s, required; text). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M07-F03-L** `/warehouse/transfer-discrepancies` — UX-LIST-01. Columns: shipmentId, kind, qty, status; filters: kind, status
- **M07-F03-D** `/warehouse/transfer-discrepancies/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: shipmentId, kind, qty, status; permitted actions: submit, approve
- **M07-F03-A** `/warehouse/transfer-discrepancies/:id/actions/:action` — UX-FORM-01. Create: `/warehouse/transfer-discrepancies/new`; action forms: create, submit, approve

#### API operations
- `GET /api/v1/warehouse/transfer-discrepancies` — permission `transfer-discrepancies:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/warehouse/transfer-discrepancies/{id}` — permission `transfer-discrepancies:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/warehouse/transfer-discrepancies` — permission `transfer-discrepancies:create`. Payload fields: shipmentId, lineId, kind, qty, evidence, proposedResolution, reason
- `POST /api/v1/warehouse/transfer-discrepancies/{id}/actions/submit` — permission `transfer-discrepancies:submit`. Payload fields: notes
- `POST /api/v1/warehouse/transfer-discrepancies/{id}/actions/approve` — permission `transfer-discrepancies:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Independent reviewer; high-risk write-off dual approval; no auto-close; receipt and discrepancy quantities conserved

#### Acceptance cases (not executed)
- **M07-F03-T01 happy_path** — Given Authorized Warehouse Clerk with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Apply authorized compensating stock and GL effects; read detail and audit agree, no unrelated state changes.
- **M07-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M07-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Independent reviewer; high-risk write-off dual approval; no auto-close; receipt and discrepancy quantities conserved; reject unsafe request with field/problem details and no partial posting.
- **M07-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M07-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M07-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M08 — Stocktake, Adjustments & Loss Control
**Baseline workflow:** Open count snapshot → independent count → compare cutoff and movements → recount material variances → approve → post adjustment
**Retained feature requirements:**
- Blind cycle counts
- count scope/freeze
- counted qty
- second recount
- variance review
- expiry/damage
- write-off
- found-stock quarantine
- approvals
- compensating entries
- stock correction report

### M08-F01 — Blind count and recount
**Primary actors:** Stock Manager, Warehouse Clerk, Auditor. **Eligible reviewers:** Stock Manager, Deputy Stock Manager, Owner.
**Web:** `/inventory/stock-counts`. **Mobile:** `/(app)/inventory/stock-counts` (queue). Capture append-only evidence locally; server validates; no posted balance until acknowledgement.
**Business rules:**
- Count lines use part bin lot serial actual qty
- no concurrent duplicate count scope
- movement cutoff reconciled
- approval not direct adjustment

**Form and query fields:** `locationId` (ref, required; reference-picker), `binIds` (ref[], optional; multi-reference-picker), `partIds` (ref[], optional; multi-reference-picker), `countDate` (dt, required; datetime), `reason` (s, required; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Stock Manager, Warehouse Clerk | Choose scope and snapshot policy |
| edit-draft | DRAFT → DRAFT | Stock Manager, Warehouse Clerk | Update only draft fields with optimistic version; record change history; no posting. |
| start | DRAFT → COUNTING | Stock Manager, Warehouse Clerk | Freeze or track movement cutoff and hide expected quantity |
| submit | COUNTING, RECOUNT → REVIEW | Stock Manager, Warehouse Clerk | Record blind counts and variance |
| recount | REVIEW → RECOUNT | Stock Manager, Warehouse Clerk | Assign independent count |
| approve | REVIEW → CLOSED | Stock Manager, Deputy Stock Manager, Owner | Approve discrepancy cases rather than overwrite balance |

Action payloads:
- `create`: `locationId` (ref, required; reference-picker), `binIds` (ref[], optional; multi-reference-picker), `partIds` (ref[], optional; multi-reference-picker), `countDate` (dt, required; datetime), `reason` (s, required; text). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `locationId` (ref, required; reference-picker), `binIds` (ref[], optional; multi-reference-picker), `partIds` (ref[], optional; multi-reference-picker), `countDate` (dt, required; datetime), `reason` (s, required; text). Online server authority required.
- `start`: `notes` (s, optional; text). Online server authority required.
- `submit`: `lines` (lines(partId:ref!,binId:ref!,countedQty:qty0!,lot:s,serial:s), required; line-editor), `countedAt` (dt, required; datetime), `evidence` (attachment, optional; secure-file-upload). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `recount`: `assignedTo` (ref, required; reference-picker), `reason` (s, required; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M08-F01-L** `/inventory/stock-counts` — UX-LIST-01. Columns: reference, locationId, countDate, status; filters: locationId, status
- **M08-F01-D** `/inventory/stock-counts/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, locationId, countDate, status; permitted actions: edit-draft, start, submit, recount, approve
- **M08-F01-A** `/inventory/stock-counts/:id/actions/:action` — UX-FORM-01. Create: `/inventory/stock-counts/new`; action forms: create, edit-draft, start, submit, recount, approve

#### API operations
- `GET /api/v1/inventory/stock-counts` — permission `stock-counts:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/inventory/stock-counts/{id}` — permission `stock-counts:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/inventory/stock-counts` — permission `stock-counts:create`. Payload fields: locationId, binIds, partIds, countDate, reason
- `POST /api/v1/inventory/stock-counts/{id}/actions/edit-draft` — permission `stock-counts:edit-draft`. Payload fields: locationId, binIds, partIds, countDate, reason
- `POST /api/v1/inventory/stock-counts/{id}/actions/start` — permission `stock-counts:start`. Payload fields: notes
- `POST /api/v1/inventory/stock-counts/{id}/actions/submit` — permission `stock-counts:submit`. Payload fields: lines, countedAt, evidence
- `POST /api/v1/inventory/stock-counts/{id}/actions/recount` — permission `stock-counts:recount`. Payload fields: assignedTo, reason
- `POST /api/v1/inventory/stock-counts/{id}/actions/approve` — permission `stock-counts:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Count lines use part bin lot serial actual qty; no concurrent duplicate count scope; movement cutoff reconciled; approval not direct adjustment

#### Acceptance cases (not executed)
- **M08-F01-T01 happy_path** — Given Authorized Stock Manager with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Approve discrepancy cases rather than overwrite balance; read detail and audit agree, no unrelated state changes.
- **M08-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M08-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Count lines use part bin lot serial actual qty; no concurrent duplicate count scope; movement cutoff reconciled; approval not direct adjustment; reject unsafe request with field/problem details and no partial posting.
- **M08-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M08-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M08-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M08-F02 — Stock adjustments and write-offs
**Primary actors:** Warehouse Clerk, Shop Employee, Stock Manager. **Eligible reviewers:** Stock Manager, Deputy Stock Manager, Owner.
**Web:** `/inventory/adjustments`. **Mobile:** `/(app)/inventory/adjustments` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- No direct balance update
- positive found stock initially quarantine
- negative cannot consume reserved/earmarked stock
- dual authorization for write-off and opening balance

**Form and query fields:** `locationId` (ref, required; reference-picker), `partId` (ref, required; reference-picker), `bucket` (enum(SALEABLE/QUARANTINE/DAMAGED/HOLD), required; select), `delta` (decimal, required; decimal), `lot` (s, optional; text), `serial` (s, optional; text), `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload), `sourceCountId` (ref, optional; reference-picker)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Warehouse Clerk, Shop Employee, Stock Manager | Propose signed quantity correction |
| edit-draft | DRAFT → DRAFT | Warehouse Clerk, Shop Employee, Stock Manager | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Warehouse Clerk, Shop Employee, Stock Manager | Check variance and reservations |
| approve | REVIEW → POSTED | Stock Manager, Deputy Stock Manager, Owner | Append authorized movement and required GL effect |
| reject | REVIEW → REJECTED | Stock Manager, Deputy Stock Manager, Owner | Preserve proposal |

Action payloads:
- `create`: `locationId` (ref, required; reference-picker), `partId` (ref, required; reference-picker), `bucket` (enum(SALEABLE/QUARANTINE/DAMAGED/HOLD), required; select), `delta` (decimal, required; decimal), `lot` (s, optional; text), `serial` (s, optional; text), `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload), `sourceCountId` (ref, optional; reference-picker). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `locationId` (ref, required; reference-picker), `partId` (ref, required; reference-picker), `bucket` (enum(SALEABLE/QUARANTINE/DAMAGED/HOLD), required; select), `delta` (decimal, required; decimal), `lot` (s, optional; text), `serial` (s, optional; text), `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload), `sourceCountId` (ref, optional; reference-picker). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `reject`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M08-F02-L** `/inventory/adjustments` — UX-LIST-01. Columns: reference, locationId, partId, delta, status; filters: locationId, status
- **M08-F02-D** `/inventory/adjustments/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, locationId, partId, status; permitted actions: edit-draft, submit, approve, reject
- **M08-F02-A** `/inventory/adjustments/:id/actions/:action` — UX-FORM-01. Create: `/inventory/adjustments/new`; action forms: create, edit-draft, submit, approve, reject

#### API operations
- `GET /api/v1/inventory/adjustments` — permission `adjustments:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/inventory/adjustments/{id}` — permission `adjustments:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/inventory/adjustments` — permission `adjustments:create`. Payload fields: locationId, partId, bucket, delta, lot, serial, reason, evidence, sourceCountId
- `POST /api/v1/inventory/adjustments/{id}/actions/edit-draft` — permission `adjustments:edit-draft`. Payload fields: locationId, partId, bucket, delta, lot, serial, reason, evidence, sourceCountId
- `POST /api/v1/inventory/adjustments/{id}/actions/submit` — permission `adjustments:submit`. Payload fields: notes
- `POST /api/v1/inventory/adjustments/{id}/actions/approve` — permission `adjustments:approve`. Payload fields: reason, evidence
- `POST /api/v1/inventory/adjustments/{id}/actions/reject` — permission `adjustments:reject`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No direct balance update; positive found stock initially quarantine; negative cannot consume reserved/earmarked stock; dual authorization for write-off and opening balance

#### Acceptance cases (not executed)
- **M08-F02-T01 happy_path** — Given Authorized Warehouse Clerk with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Preserve proposal; read detail and audit agree, no unrelated state changes.
- **M08-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M08-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No direct balance update; positive found stock initially quarantine; negative cannot consume reserved/earmarked stock; dual authorization for write-off and opening balance; reject unsafe request with field/problem details and no partial posting.
- **M08-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M08-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M08-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M08-F02-T-REJECT maker_checker** — Given Maker also has reviewer role; when Maker attempts reject directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M08-F03 — Damaged stock quarantine and disposition
**Primary actors:** Warehouse Clerk, Shop Employee, Stock Manager. **Eligible reviewers:** Stock Manager, Deputy Stock Manager, Owner.
**Web:** `/inventory/quality-cases`. **Mobile:** `/(app)/inventory/quality-cases` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- No sale from hold
- only inspection approval releases
- write-off finance mapping mandatory

**Form and query fields:** `partId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `qty` (qty, required; decimal), `lot` (s, optional; text), `serial` (s, optional; text), `reason` (s, required; text), `disposition` (enum(QUARANTINE/RELEASE/RETURN/WRITE_OFF), required; select), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Warehouse Clerk, Shop Employee, Stock Manager | Capture condition and propose disposition |
| edit-draft | DRAFT → DRAFT | Warehouse Clerk, Shop Employee, Stock Manager | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Warehouse Clerk, Shop Employee, Stock Manager | Inspect and check trace |
| approve | REVIEW → POSTED | Stock Manager, Deputy Stock Manager, Owner | Move between authorized buckets or loss sink |

Action payloads:
- `create`: `partId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `qty` (qty, required; decimal), `lot` (s, optional; text), `serial` (s, optional; text), `reason` (s, required; text), `disposition` (enum(QUARANTINE/RELEASE/RETURN/WRITE_OFF), required; select), `evidence` (attachment, optional; secure-file-upload). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `partId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `qty` (qty, required; decimal), `lot` (s, optional; text), `serial` (s, optional; text), `reason` (s, required; text), `disposition` (enum(QUARANTINE/RELEASE/RETURN/WRITE_OFF), required; select), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M08-F03-L** `/inventory/quality-cases` — UX-LIST-01. Columns: partId, locationId, qty, disposition, status; filters: locationId, disposition, status
- **M08-F03-D** `/inventory/quality-cases/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: partId, locationId, qty, status; permitted actions: edit-draft, submit, approve
- **M08-F03-A** `/inventory/quality-cases/:id/actions/:action` — UX-FORM-01. Create: `/inventory/quality-cases/new`; action forms: create, edit-draft, submit, approve

#### API operations
- `GET /api/v1/inventory/quality-cases` — permission `quality-cases:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/inventory/quality-cases/{id}` — permission `quality-cases:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/inventory/quality-cases` — permission `quality-cases:create`. Payload fields: partId, locationId, qty, lot, serial, reason, disposition, evidence
- `POST /api/v1/inventory/quality-cases/{id}/actions/edit-draft` — permission `quality-cases:edit-draft`. Payload fields: partId, locationId, qty, lot, serial, reason, disposition, evidence
- `POST /api/v1/inventory/quality-cases/{id}/actions/submit` — permission `quality-cases:submit`. Payload fields: notes
- `POST /api/v1/inventory/quality-cases/{id}/actions/approve` — permission `quality-cases:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No sale from hold; only inspection approval releases; write-off finance mapping mandatory

#### Acceptance cases (not executed)
- **M08-F03-T01 happy_path** — Given Authorized Warehouse Clerk with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Move between authorized buckets or loss sink; read detail and audit agree, no unrelated state changes.
- **M08-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M08-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No sale from hold; only inspection approval releases; write-off finance mapping mandatory; reject unsafe request with field/problem details and no partial posting.
- **M08-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M08-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M08-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M09 — Suppliers & Procurement
**Baseline workflow:** Requisition → compare quotations → approved PO → goods receipt → invoice match → payment
**Retained feature requirements:**
- Supplier directory/terms
- request for quotation
- purchase requisition
- purchase order
- approval threshold
- partial delivery
- expected arrival
- supplier price history
- backorders
- cancellation
- import purchase currency

### M09-F01 — Supplier master and commercial terms
**Primary actors:** Buyer. **Eligible reviewers:** Finance, Owner.
**Web:** `/purchasing/suppliers`. **Mobile:** `/(app)/purchasing/suppliers` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Beneficiary bank changes handled M31 independently
- historical terms snapshot
- retain open payables

**Form and query fields:** `code` (s, required; text), `name` (s, required; text), `niu` (s, optional; text), `address` (s, optional; text), `contacts` (json, optional; structured-editor), `termsDays` (int, optional; integer), `currency` (s, required; text), `taxStatus` (s, optional; text), `active` (bool, optional; checkbox)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Buyer | Capture supplier and terms |
| edit-draft | DRAFT → DRAFT | Buyer | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Buyer | Verify identity and duplicate supplier |
| approve | REVIEW → ACTIVE | Finance, Owner | Enable purchasing |
| retire | ACTIVE → RETIRED | Buyer | Block new commitments |

Action payloads:
- `create`: `code` (s, required; text), `name` (s, required; text), `niu` (s, optional; text), `address` (s, optional; text), `contacts` (json, optional; structured-editor), `termsDays` (int, optional; integer), `currency` (s, required; text), `taxStatus` (s, optional; text), `active` (bool, optional; checkbox). Online server authority required.
- `edit-draft`: `code` (s, required; text), `name` (s, required; text), `niu` (s, optional; text), `address` (s, optional; text), `contacts` (json, optional; structured-editor), `termsDays` (int, optional; integer), `currency` (s, required; text), `taxStatus` (s, optional; text), `active` (bool, optional; checkbox). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `retire`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M09-F01-L** `/purchasing/suppliers` — UX-LIST-01. Columns: code, name, currency, termsDays, status; filters: status, currency
- **M09-F01-D** `/purchasing/suppliers/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: code, name, currency, status; permitted actions: edit-draft, submit, approve, retire
- **M09-F01-A** `/purchasing/suppliers/:id/actions/:action` — UX-FORM-01. Create: `/purchasing/suppliers/new`; action forms: create, edit-draft, submit, approve, retire

#### API operations
- `GET /api/v1/purchasing/suppliers` — permission `suppliers:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/purchasing/suppliers/{id}` — permission `suppliers:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/purchasing/suppliers` — permission `suppliers:create`. Payload fields: code, name, niu, address, contacts, termsDays, currency, taxStatus, active
- `POST /api/v1/purchasing/suppliers/{id}/actions/edit-draft` — permission `suppliers:edit-draft`. Payload fields: code, name, niu, address, contacts, termsDays, currency, taxStatus, active
- `POST /api/v1/purchasing/suppliers/{id}/actions/submit` — permission `suppliers:submit`. Payload fields: notes
- `POST /api/v1/purchasing/suppliers/{id}/actions/approve` — permission `suppliers:approve`. Payload fields: reason, evidence
- `POST /api/v1/purchasing/suppliers/{id}/actions/retire` — permission `suppliers:retire`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Beneficiary bank changes handled M31 independently; historical terms snapshot; retain open payables

#### Acceptance cases (not executed)
- **M09-F01-T01 happy_path** — Given Authorized Buyer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Block new commitments; read detail and audit agree, no unrelated state changes.
- **M09-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M09-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Beneficiary bank changes handled M31 independently; historical terms snapshot; retain open payables; reject unsafe request with field/problem details and no partial posting.
- **M09-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M09-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M09-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M09-F02 — Purchase requisitions
**Primary actors:** Buyer, Stock Manager, Branch Manager. **Eligible reviewers:** Owner, Branch Manager, Finance.
**Web:** `/purchasing/requisitions`. **Mobile:** `/(app)/purchasing/requisitions` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- No purchase receipt or GL yet
- approval scoped and threshold controlled
- no double commitment with PO

**Form and query fields:** `branchId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `lines` (lines(partId:ref!,qty:qty!,estimatedUnitCost:money), required; line-editor), `neededOn` (date, required; date), `reason` (s, required; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Buyer, Stock Manager, Branch Manager | Prepare purchase need |
| edit-draft | DRAFT → DRAFT | Buyer, Stock Manager, Branch Manager | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Buyer, Stock Manager, Branch Manager | Check budget and internal stock sourcing |
| approve | REVIEW → APPROVED | Owner, Branch Manager, Finance | Authorize procurement commitment stage |
| reject | REVIEW → REJECTED | Owner, Branch Manager, Finance | Preserve rejection |

Action payloads:
- `create`: `branchId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `lines` (lines(partId:ref!,qty:qty!,estimatedUnitCost:money), required; line-editor), `neededOn` (date, required; date), `reason` (s, required; text). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `branchId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `lines` (lines(partId:ref!,qty:qty!,estimatedUnitCost:money), required; line-editor), `neededOn` (date, required; date), `reason` (s, required; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `reject`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M09-F02-L** `/purchasing/requisitions` — UX-LIST-01. Columns: reference, branchId, neededOn, status; filters: branchId, status
- **M09-F02-D** `/purchasing/requisitions/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, branchId, neededOn, status; permitted actions: edit-draft, submit, approve, reject
- **M09-F02-A** `/purchasing/requisitions/:id/actions/:action` — UX-FORM-01. Create: `/purchasing/requisitions/new`; action forms: create, edit-draft, submit, approve, reject

#### API operations
- `GET /api/v1/purchasing/requisitions` — permission `requisitions:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/purchasing/requisitions/{id}` — permission `requisitions:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/purchasing/requisitions` — permission `requisitions:create`. Payload fields: branchId, locationId, lines, neededOn, reason
- `POST /api/v1/purchasing/requisitions/{id}/actions/edit-draft` — permission `requisitions:edit-draft`. Payload fields: branchId, locationId, lines, neededOn, reason
- `POST /api/v1/purchasing/requisitions/{id}/actions/submit` — permission `requisitions:submit`. Payload fields: notes
- `POST /api/v1/purchasing/requisitions/{id}/actions/approve` — permission `requisitions:approve`. Payload fields: reason, evidence
- `POST /api/v1/purchasing/requisitions/{id}/actions/reject` — permission `requisitions:reject`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No purchase receipt or GL yet; approval scoped and threshold controlled; no double commitment with PO

#### Acceptance cases (not executed)
- **M09-F02-T01 happy_path** — Given Authorized Buyer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Preserve rejection; read detail and audit agree, no unrelated state changes.
- **M09-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M09-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No purchase receipt or GL yet; approval scoped and threshold controlled; no double commitment with PO; reject unsafe request with field/problem details and no partial posting.
- **M09-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M09-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M09-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M09-F02-T-REJECT maker_checker** — Given Maker also has reviewer role; when Maker attempts reject directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M09-F03 — Supplier RFQ and bid comparison
**Primary actors:** Buyer. **Eligible reviewers:** Owner, Finance.
**Web:** `/purchasing/rfqs`. **Mobile:** `/(app)/purchasing/rfqs` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No auto-award
- bids immutable by version
- compare landed cost and currency consistently
- retain rejected bids

**Form and query fields:** `requisitionId` (ref, required; reference-picker), `supplierIds` (ref[], required; multi-reference-picker), `dueDate` (date, required; date), `lines` (lines(partId:ref!,qty:qty!), required; line-editor)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Buyer | Prepare request |
| edit-draft | DRAFT → DRAFT | Buyer | Update only draft fields with optimistic version; record change history; no posting. |
| send | DRAFT → OPEN | Buyer | Issue RFQ |
| record-bid | OPEN → OPEN | Buyer | Capture supplier quote currency price lead time and validity |
| submit | OPEN → REVIEW | Buyer | Rank evaluated bids |
| approve | REVIEW → AWARDED | Owner, Finance | Record selected supplier and rationale |

Action payloads:
- `create`: `requisitionId` (ref, required; reference-picker), `supplierIds` (ref[], required; multi-reference-picker), `dueDate` (date, required; date), `lines` (lines(partId:ref!,qty:qty!), required; line-editor). Online server authority required.
- `edit-draft`: `requisitionId` (ref, required; reference-picker), `supplierIds` (ref[], required; multi-reference-picker), `dueDate` (date, required; date), `lines` (lines(partId:ref!,qty:qty!), required; line-editor). Online server authority required.
- `send`: `notes` (s, optional; text). Online server authority required.
- `record-bid`: `supplierId` (ref, required; reference-picker), `currency` (s, required; text), `fxRate` (rate, optional; decimal), `validUntil` (date, required; date), `lines` (lines(partId:ref!,qty:qty!,unitCost:money!,leadDays:int!), required; line-editor), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `selectedSupplierId` (ref, required; reference-picker), `bidId` (ref, required; reference-picker), `reason` (s, required; text). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M09-F03-L** `/purchasing/rfqs` — UX-LIST-01. Columns: reference, dueDate, status; filters: status
- **M09-F03-D** `/purchasing/rfqs/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, dueDate, status, status; permitted actions: edit-draft, send, record-bid, submit, approve
- **M09-F03-A** `/purchasing/rfqs/:id/actions/:action` — UX-FORM-01. Create: `/purchasing/rfqs/new`; action forms: create, edit-draft, send, record-bid, submit, approve

#### API operations
- `GET /api/v1/purchasing/rfqs` — permission `rfqs:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/purchasing/rfqs/{id}` — permission `rfqs:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/purchasing/rfqs` — permission `rfqs:create`. Payload fields: requisitionId, supplierIds, dueDate, lines
- `POST /api/v1/purchasing/rfqs/{id}/actions/edit-draft` — permission `rfqs:edit-draft`. Payload fields: requisitionId, supplierIds, dueDate, lines
- `POST /api/v1/purchasing/rfqs/{id}/actions/send` — permission `rfqs:send`. Payload fields: notes
- `POST /api/v1/purchasing/rfqs/{id}/actions/record-bid` — permission `rfqs:record-bid`. Payload fields: supplierId, currency, fxRate, validUntil, lines, evidence
- `POST /api/v1/purchasing/rfqs/{id}/actions/submit` — permission `rfqs:submit`. Payload fields: notes
- `POST /api/v1/purchasing/rfqs/{id}/actions/approve` — permission `rfqs:approve`. Payload fields: selectedSupplierId, bidId, reason

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No auto-award; bids immutable by version; compare landed cost and currency consistently; retain rejected bids

#### Acceptance cases (not executed)
- **M09-F03-T01 happy_path** — Given Authorized Buyer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record selected supplier and rationale; read detail and audit agree, no unrelated state changes.
- **M09-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M09-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No auto-award; bids immutable by version; compare landed cost and currency consistently; retain rejected bids; reject unsafe request with field/problem details and no partial posting.
- **M09-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M09-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M09-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M09-F04 — Purchase orders and backorders
**Primary actors:** Buyer. **Eligible reviewers:** Owner, Finance, Stock Manager.
**Web:** `/purchasing/purchase-orders`. **Mobile:** `/(app)/purchasing/purchase-orders` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Independent approval
- changes to approved price/quantity require new version
- no accounting at PO approval
- receipt cannot exceed authorized outstanding

**Form and query fields:** `supplierId` (ref, required; reference-picker), `branchId` (ref, required; reference-picker), `destinationLocationId` (ref, required; reference-picker), `currency` (s, required; text), `fxRate` (rate, optional; decimal), `expectedOn` (date, required; date), `lines` (lines(partId:ref!,qty:qty!,unitCost:money!,taxCode:ref!), required; line-editor), `requisitionId` (ref, optional; reference-picker)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Buyer | Prepare purchase order |
| edit-draft | DRAFT → DRAFT | Buyer | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Buyer | Validate supplier terms budget and totals |
| approve | REVIEW → APPROVED | Owner, Finance, Stock Manager | Commit budget and send versioned order |
| cancel | APPROVED, PARTIALLY_RECEIVED → CANCELLED | Buyer | Cancel only outstanding undelivered quantity |
| close | APPROVED, PARTIALLY_RECEIVED, CANCELLED → CLOSED | Owner, Finance, Stock Manager | Close matched delivered or cancelled balances |

Action payloads:
- `create`: `supplierId` (ref, required; reference-picker), `branchId` (ref, required; reference-picker), `destinationLocationId` (ref, required; reference-picker), `currency` (s, required; text), `fxRate` (rate, optional; decimal), `expectedOn` (date, required; date), `lines` (lines(partId:ref!,qty:qty!,unitCost:money!,taxCode:ref!), required; line-editor), `requisitionId` (ref, optional; reference-picker). Online server authority required.
- `edit-draft`: `supplierId` (ref, required; reference-picker), `branchId` (ref, required; reference-picker), `destinationLocationId` (ref, required; reference-picker), `currency` (s, required; text), `fxRate` (rate, optional; decimal), `expectedOn` (date, required; date), `lines` (lines(partId:ref!,qty:qty!,unitCost:money!,taxCode:ref!), required; line-editor), `requisitionId` (ref, optional; reference-picker). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `cancel`: `lines` (lines(lineId:ref!,qty:qty!), required; line-editor), `reason` (s, required; text). Online server authority required.
- `close`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M09-F04-L** `/purchasing/purchase-orders` — UX-LIST-01. Columns: reference, supplierId, branchId, expectedOn, status; filters: supplierId, branchId, status
- **M09-F04-D** `/purchasing/purchase-orders/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, supplierId, branchId, status; permitted actions: edit-draft, submit, approve, cancel, close
- **M09-F04-A** `/purchasing/purchase-orders/:id/actions/:action` — UX-FORM-01. Create: `/purchasing/purchase-orders/new`; action forms: create, edit-draft, submit, approve, cancel, close

#### API operations
- `GET /api/v1/purchasing/purchase-orders` — permission `purchase-orders:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/purchasing/purchase-orders/{id}` — permission `purchase-orders:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/purchasing/purchase-orders` — permission `purchase-orders:create`. Payload fields: supplierId, branchId, destinationLocationId, currency, fxRate, expectedOn, lines, requisitionId
- `POST /api/v1/purchasing/purchase-orders/{id}/actions/edit-draft` — permission `purchase-orders:edit-draft`. Payload fields: supplierId, branchId, destinationLocationId, currency, fxRate, expectedOn, lines, requisitionId
- `POST /api/v1/purchasing/purchase-orders/{id}/actions/submit` — permission `purchase-orders:submit`. Payload fields: notes
- `POST /api/v1/purchasing/purchase-orders/{id}/actions/approve` — permission `purchase-orders:approve`. Payload fields: reason, evidence
- `POST /api/v1/purchasing/purchase-orders/{id}/actions/cancel` — permission `purchase-orders:cancel`. Payload fields: lines, reason
- `POST /api/v1/purchasing/purchase-orders/{id}/actions/close` — permission `purchase-orders:close`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Independent approval; changes to approved price/quantity require new version; no accounting at PO approval; receipt cannot exceed authorized outstanding

#### Acceptance cases (not executed)
- **M09-F04-T01 happy_path** — Given Authorized Buyer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Close matched delivered or cancelled balances; read detail and audit agree, no unrelated state changes.
- **M09-F04-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M09-F04-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Independent approval; changes to approved price/quantity require new version; no accounting at PO approval; receipt cannot exceed authorized outstanding; reject unsafe request with field/problem details and no partial posting.
- **M09-F04-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M09-F04-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M09-F04-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M09-F04-T-CLOSE maker_checker** — Given Maker also has reviewer role; when Maker attempts close directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M10 — Goods Receiving & Supplier Returns
**Baseline workflow:** Receive against PO → count/inspect → accept or quarantine → authorize posting → reconcile invoice; return approved quantities and track credit
**Retained feature requirements:**
- Approved PO receiving
- accepted/rejected quantity
- quality inspection
- lot/serial
- non-PO emergency receipt with approval
- supplier return
- credit note link
- landed-cost allocation
- receipt-invoice matching

### M10-F01 — Supplier receipt and inspection
**Primary actors:** Warehouse Clerk. **Eligible reviewers:** Stock Manager.
**Web:** `/purchasing/purchase-receipts`. **Mobile:** `/(app)/purchasing/purchase-receipts` (queue). Capture append-only evidence locally; server validates; no posted balance until acknowledgement.
**Business rules:**
- Approved PO required unless approved emergency route
- no overreceipt without reviewed change
- rejected goods segregated and not owned stock unless policy says otherwise

**Form and query fields:** `purchaseOrderId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `supplierDeliveryRef` (s, required; text), `lines` (lines(lineId:ref!,acceptedQty:qty0!,rejectedQty:qty0!,lot:s,serial:s,binId:ref!), required; line-editor), `proof` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Warehouse Clerk | Scan supplier delivery and PO |
| edit-draft | DRAFT → DRAFT | Warehouse Clerk | Update only draft fields with optimistic version; record change history; no posting. |
| inspect | DRAFT → INSPECTED | Warehouse Clerk | Record quality and actual quantities |
| post | INSPECTED → POSTED | Warehouse Clerk | Post accepted stock and goods received not invoiced |
| report-exception | INSPECTED, POSTED → EXCEPTION | Warehouse Clerk | Record rejected or unexpected goods |

Action payloads:
- `create`: `purchaseOrderId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `supplierDeliveryRef` (s, required; text), `lines` (lines(lineId:ref!,acceptedQty:qty0!,rejectedQty:qty0!,lot:s,serial:s,binId:ref!), required; line-editor), `proof` (attachment, optional; secure-file-upload). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `purchaseOrderId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `supplierDeliveryRef` (s, required; text), `lines` (lines(lineId:ref!,acceptedQty:qty0!,rejectedQty:qty0!,lot:s,serial:s,binId:ref!), required; line-editor), `proof` (attachment, optional; secure-file-upload). Online server authority required.
- `inspect`: `lines` (lines(lineId:ref!,acceptedQty:qty0!,rejectedQty:qty0!,binId:ref!,lot:s,serial:s), required; line-editor), `proof` (attachment, optional; secure-file-upload). Online server authority required.
- `post`: `notes` (s, optional; text). Online server authority required.
- `report-exception`: `lineId` (ref, required; reference-picker), `qty` (qty, required; decimal), `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M10-F01-L** `/purchasing/purchase-receipts` — UX-LIST-01. Columns: reference, purchaseOrderId, locationId, status; filters: locationId, status
- **M10-F01-D** `/purchasing/purchase-receipts/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, purchaseOrderId, locationId, status; permitted actions: edit-draft, inspect, post, report-exception
- **M10-F01-A** `/purchasing/purchase-receipts/:id/actions/:action` — UX-FORM-01. Create: `/purchasing/purchase-receipts/new`; action forms: create, edit-draft, inspect, post, report-exception

#### API operations
- `GET /api/v1/purchasing/purchase-receipts` — permission `purchase-receipts:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/purchasing/purchase-receipts/{id}` — permission `purchase-receipts:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/purchasing/purchase-receipts` — permission `purchase-receipts:create`. Payload fields: purchaseOrderId, locationId, supplierDeliveryRef, lines, proof
- `POST /api/v1/purchasing/purchase-receipts/{id}/actions/edit-draft` — permission `purchase-receipts:edit-draft`. Payload fields: purchaseOrderId, locationId, supplierDeliveryRef, lines, proof
- `POST /api/v1/purchasing/purchase-receipts/{id}/actions/inspect` — permission `purchase-receipts:inspect`. Payload fields: lines, proof
- `POST /api/v1/purchasing/purchase-receipts/{id}/actions/post` — permission `purchase-receipts:post`. Payload fields: notes
- `POST /api/v1/purchasing/purchase-receipts/{id}/actions/report-exception` — permission `purchase-receipts:report-exception`. Payload fields: lineId, qty, reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Approved PO required unless approved emergency route; no overreceipt without reviewed change; rejected goods segregated and not owned stock unless policy says otherwise

#### Acceptance cases (not executed)
- **M10-F01-T01 happy_path** — Given Authorized Warehouse Clerk with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record rejected or unexpected goods; read detail and audit agree, no unrelated state changes.
- **M10-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M10-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Approved PO required unless approved emergency route; no overreceipt without reviewed change; rejected goods segregated and not owned stock unless policy says otherwise; reject unsafe request with field/problem details and no partial posting.
- **M10-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M10-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.

### M10-F02 — Emergency non-PO receiving authorization
**Primary actors:** Warehouse Clerk, Buyer. **Eligible reviewers:** Stock Manager, Owner, Finance.
**Web:** `/purchasing/emergency-receipts`. **Mobile:** `/(app)/purchasing/emergency-receipts` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- No saleable stock before approved actual receipt
- do not evade PO controls
- no self approval

**Form and query fields:** `supplierId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `lines` (lines(partId:ref!,qty:qty!,estimatedUnitCost:money!), required; line-editor), `reason` (s, required; text), `proof` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Warehouse Clerk, Buyer | Record exceptional physical custody |
| edit-draft | DRAFT → DRAFT | Warehouse Clerk, Buyer | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Warehouse Clerk, Buyer | Check necessity cost and authority |
| approve | REVIEW → APPROVED | Stock Manager, Owner, Finance | Issue receipt authorization and procurement follow-up |

Action payloads:
- `create`: `supplierId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `lines` (lines(partId:ref!,qty:qty!,estimatedUnitCost:money!), required; line-editor), `reason` (s, required; text), `proof` (attachment, optional; secure-file-upload). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `supplierId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `lines` (lines(partId:ref!,qty:qty!,estimatedUnitCost:money!), required; line-editor), `reason` (s, required; text), `proof` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M10-F02-L** `/purchasing/emergency-receipts` — UX-LIST-01. Columns: supplierId, locationId, status; filters: locationId, status
- **M10-F02-D** `/purchasing/emergency-receipts/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: supplierId, locationId, status, status; permitted actions: edit-draft, submit, approve
- **M10-F02-A** `/purchasing/emergency-receipts/:id/actions/:action` — UX-FORM-01. Create: `/purchasing/emergency-receipts/new`; action forms: create, edit-draft, submit, approve

#### API operations
- `GET /api/v1/purchasing/emergency-receipts` — permission `emergency-receipts:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/purchasing/emergency-receipts/{id}` — permission `emergency-receipts:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/purchasing/emergency-receipts` — permission `emergency-receipts:create`. Payload fields: supplierId, locationId, lines, reason, proof
- `POST /api/v1/purchasing/emergency-receipts/{id}/actions/edit-draft` — permission `emergency-receipts:edit-draft`. Payload fields: supplierId, locationId, lines, reason, proof
- `POST /api/v1/purchasing/emergency-receipts/{id}/actions/submit` — permission `emergency-receipts:submit`. Payload fields: notes
- `POST /api/v1/purchasing/emergency-receipts/{id}/actions/approve` — permission `emergency-receipts:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No saleable stock before approved actual receipt; do not evade PO controls; no self approval

#### Acceptance cases (not executed)
- **M10-F02-T01 happy_path** — Given Authorized Warehouse Clerk with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Issue receipt authorization and procurement follow-up; read detail and audit agree, no unrelated state changes.
- **M10-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M10-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No saleable stock before approved actual receipt; do not evade PO controls; no self approval; reject unsafe request with field/problem details and no partial posting.
- **M10-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M10-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M10-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M10-F03 — Import and landed-cost allocation
**Primary actors:** Buyer, Finance. **Eligible reviewers:** Accountant.
**Web:** `/purchasing/landed-costs`. **Mobile:** `/(app)/purchasing/landed-costs` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Only eligible capitalizable cost
- allocation sum exactly amount
- no revaluation of closed periods
- duplicate invoice prevention

**Form and query fields:** `receiptIds` (ref[], required; multi-reference-picker), `currency` (s, required; text), `costType` (enum(FREIGHT/DUTY/INSURANCE/HANDLING/OTHER), required; select), `amount` (money, required; money), `driver` (enum(VALUE/WEIGHT/QUANTITY), required; select), `invoiceRef` (s, required; text), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Buyer, Finance | Capture eligible cost |
| edit-draft | DRAFT → DRAFT | Buyer, Finance | Update only draft fields with optimistic version; record change history; no posting. |
| calculate | DRAFT → CALCULATED | Buyer, Finance | Allocate across eligible receipt lines |
| submit | CALCULATED → REVIEW | Buyer, Finance | Check residuals and expense classification |
| approve | REVIEW → POSTED | Accountant | Adjust inventory and sold-item COGS as required |

Action payloads:
- `create`: `receiptIds` (ref[], required; multi-reference-picker), `currency` (s, required; text), `costType` (enum(FREIGHT/DUTY/INSURANCE/HANDLING/OTHER), required; select), `amount` (money, required; money), `driver` (enum(VALUE/WEIGHT/QUANTITY), required; select), `invoiceRef` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `edit-draft`: `receiptIds` (ref[], required; multi-reference-picker), `currency` (s, required; text), `costType` (enum(FREIGHT/DUTY/INSURANCE/HANDLING/OTHER), required; select), `amount` (money, required; money), `driver` (enum(VALUE/WEIGHT/QUANTITY), required; select), `invoiceRef` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `calculate`: `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M10-F03-L** `/purchasing/landed-costs` — UX-LIST-01. Columns: invoiceRef, costType, amount, status; filters: costType, status
- **M10-F03-D** `/purchasing/landed-costs/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: invoiceRef, costType, amount, status; permitted actions: edit-draft, calculate, submit, approve
- **M10-F03-A** `/purchasing/landed-costs/:id/actions/:action` — UX-FORM-01. Create: `/purchasing/landed-costs/new`; action forms: create, edit-draft, calculate, submit, approve

#### API operations
- `GET /api/v1/purchasing/landed-costs` — permission `landed-costs:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/purchasing/landed-costs/{id}` — permission `landed-costs:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/purchasing/landed-costs` — permission `landed-costs:create`. Payload fields: receiptIds, currency, costType, amount, driver, invoiceRef, evidence
- `POST /api/v1/purchasing/landed-costs/{id}/actions/edit-draft` — permission `landed-costs:edit-draft`. Payload fields: receiptIds, currency, costType, amount, driver, invoiceRef, evidence
- `POST /api/v1/purchasing/landed-costs/{id}/actions/calculate` — permission `landed-costs:calculate`. Payload fields: notes
- `POST /api/v1/purchasing/landed-costs/{id}/actions/submit` — permission `landed-costs:submit`. Payload fields: notes
- `POST /api/v1/purchasing/landed-costs/{id}/actions/approve` — permission `landed-costs:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Only eligible capitalizable cost; allocation sum exactly amount; no revaluation of closed periods; duplicate invoice prevention

#### Acceptance cases (not executed)
- **M10-F03-T01 happy_path** — Given Authorized Buyer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Adjust inventory and sold-item COGS as required; read detail and audit agree, no unrelated state changes.
- **M10-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M10-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Only eligible capitalizable cost; allocation sum exactly amount; no revaluation of closed periods; duplicate invoice prevention; reject unsafe request with field/problem details and no partial posting.
- **M10-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M10-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M10-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M10-F04 — Supplier returns and credit tracking
**Primary actors:** Warehouse Clerk, Buyer. **Eligible reviewers:** Stock Manager, Finance.
**Web:** `/purchasing/supplier-returns`. **Mobile:** `/(app)/purchasing/supplier-returns` (task). Assigned scan/operational tasks; online mutation, disconnected evidence stays pending.
**Business rules:**
- No returns above remaining owned stock
- dispatch by authorized warehouse role
- credit note not automatic cash refund

**Form and query fields:** `receiptId` (ref, required; reference-picker), `supplierId` (ref, required; reference-picker), `lines` (lines(receiptLineId:ref!,qty:qty!,reason:s!), required; line-editor), `proof` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Warehouse Clerk, Buyer | Identify returnable stock |
| edit-draft | DRAFT → DRAFT | Warehouse Clerk, Buyer | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Warehouse Clerk, Buyer | Check supplier acceptance and quantities |
| approve | REVIEW → APPROVED | Stock Manager, Finance | Reserve return quantity |
| dispatch | APPROVED → DISPATCHED | Warehouse Clerk | Post return movement and AP/clearing effect |
| close | DISPATCHED → CLOSED | Stock Manager, Finance | Reconcile linked supplier credit |

Action payloads:
- `create`: `receiptId` (ref, required; reference-picker), `supplierId` (ref, required; reference-picker), `lines` (lines(receiptLineId:ref!,qty:qty!,reason:s!), required; line-editor), `proof` (attachment, optional; secure-file-upload). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `receiptId` (ref, required; reference-picker), `supplierId` (ref, required; reference-picker), `lines` (lines(receiptLineId:ref!,qty:qty!,reason:s!), required; line-editor), `proof` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `dispatch`: `notes` (s, optional; text). Online server authority required.
- `close`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M10-F04-L** `/purchasing/supplier-returns` — UX-LIST-01. Columns: reference, supplierId, receiptId, status; filters: supplierId, status
- **M10-F04-D** `/purchasing/supplier-returns/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, supplierId, receiptId, status; permitted actions: edit-draft, submit, approve, dispatch, close
- **M10-F04-A** `/purchasing/supplier-returns/:id/actions/:action` — UX-FORM-01. Create: `/purchasing/supplier-returns/new`; action forms: create, edit-draft, submit, approve, dispatch, close

#### API operations
- `GET /api/v1/purchasing/supplier-returns` — permission `supplier-returns:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/purchasing/supplier-returns/{id}` — permission `supplier-returns:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/purchasing/supplier-returns` — permission `supplier-returns:create`. Payload fields: receiptId, supplierId, lines, proof
- `POST /api/v1/purchasing/supplier-returns/{id}/actions/edit-draft` — permission `supplier-returns:edit-draft`. Payload fields: receiptId, supplierId, lines, proof
- `POST /api/v1/purchasing/supplier-returns/{id}/actions/submit` — permission `supplier-returns:submit`. Payload fields: notes
- `POST /api/v1/purchasing/supplier-returns/{id}/actions/approve` — permission `supplier-returns:approve`. Payload fields: reason, evidence
- `POST /api/v1/purchasing/supplier-returns/{id}/actions/dispatch` — permission `supplier-returns:dispatch`. Payload fields: notes
- `POST /api/v1/purchasing/supplier-returns/{id}/actions/close` — permission `supplier-returns:close`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No returns above remaining owned stock; dispatch by authorized warehouse role; credit note not automatic cash refund

#### Acceptance cases (not executed)
- **M10-F04-T01 happy_path** — Given Authorized Warehouse Clerk with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Reconcile linked supplier credit; read detail and audit agree, no unrelated state changes.
- **M10-F04-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M10-F04-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No returns above remaining owned stock; dispatch by authorized warehouse role; credit note not automatic cash refund; reject unsafe request with field/problem details and no partial posting.
- **M10-F04-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M10-F04-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M10-F04-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M10-F04-T-CLOSE maker_checker** — Given Maker also has reviewer role; when Maker attempts close directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M11 — Pricing, Discounts & Quotations
**Baseline workflow:** Find part → select price list → draft quote → approve exceptional discount → send/print → convert to sale or expire
**Retained feature requirements:**
- Retail/wholesale price lists
- customer-tier pricing
- quantity breaks
- validity dates
- floor/margin limits
- quote revisions
- discount approval
- tax snapshots
- expiry and conversion
- no stock reservation without explicit action

### M11-F01 — Price lists tiers and validity
**Primary actors:** Salesperson, Shop Manager. **Eligible reviewers:** Owner, Shop Manager.
**Web:** `/sales/price-lists`. **Mobile:** `/(app)/sales/price-lists` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Deterministic price precedence
- no overlapping equivalent rules
- cost hidden from salesperson
- approved sale retains snapshot

**Form and query fields:** `name` (s, required; text), `branchId` (ref, optional; reference-picker), `customerTier` (s, optional; text), `startsOn` (date, required; date), `endsOn` (date, optional; date), `lines` (lines(partId:ref!,minQty:qty!,price:money!,taxIncluded:bool!), required; line-editor)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Salesperson, Shop Manager | Prepare retail wholesale and tier prices |
| edit-draft | DRAFT → DRAFT | Salesperson, Shop Manager | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Salesperson, Shop Manager | Review floors margins and overlap |
| approve | REVIEW → ACTIVE | Owner, Shop Manager | Publish effective price version |
| retire | ACTIVE → RETIRED | Salesperson, Shop Manager | End future applicability |

Action payloads:
- `create`: `name` (s, required; text), `branchId` (ref, optional; reference-picker), `customerTier` (s, optional; text), `startsOn` (date, required; date), `endsOn` (date, optional; date), `lines` (lines(partId:ref!,minQty:qty!,price:money!,taxIncluded:bool!), required; line-editor). Online server authority required.
- `edit-draft`: `name` (s, required; text), `branchId` (ref, optional; reference-picker), `customerTier` (s, optional; text), `startsOn` (date, required; date), `endsOn` (date, optional; date), `lines` (lines(partId:ref!,minQty:qty!,price:money!,taxIncluded:bool!), required; line-editor). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `retire`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M11-F01-L** `/sales/price-lists` — UX-LIST-01. Columns: name, branchId, customerTier, startsOn, status; filters: branchId, status
- **M11-F01-D** `/sales/price-lists/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: name, branchId, customerTier, status; permitted actions: edit-draft, submit, approve, retire
- **M11-F01-A** `/sales/price-lists/:id/actions/:action` — UX-FORM-01. Create: `/sales/price-lists/new`; action forms: create, edit-draft, submit, approve, retire

#### API operations
- `GET /api/v1/sales/price-lists` — permission `price-lists:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/sales/price-lists/{id}` — permission `price-lists:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/sales/price-lists` — permission `price-lists:create`. Payload fields: name, branchId, customerTier, startsOn, endsOn, lines
- `POST /api/v1/sales/price-lists/{id}/actions/edit-draft` — permission `price-lists:edit-draft`. Payload fields: name, branchId, customerTier, startsOn, endsOn, lines
- `POST /api/v1/sales/price-lists/{id}/actions/submit` — permission `price-lists:submit`. Payload fields: notes
- `POST /api/v1/sales/price-lists/{id}/actions/approve` — permission `price-lists:approve`. Payload fields: reason, evidence
- `POST /api/v1/sales/price-lists/{id}/actions/retire` — permission `price-lists:retire`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Deterministic price precedence; no overlapping equivalent rules; cost hidden from salesperson; approved sale retains snapshot

#### Acceptance cases (not executed)
- **M11-F01-T01 happy_path** — Given Authorized Salesperson with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then End future applicability; read detail and audit agree, no unrelated state changes.
- **M11-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M11-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Deterministic price precedence; no overlapping equivalent rules; cost hidden from salesperson; approved sale retains snapshot; reject unsafe request with field/problem details and no partial posting.
- **M11-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M11-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M11-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M11-F02 — Discount and price-floor exceptions
**Primary actors:** Salesperson, Cashier. **Eligible reviewers:** Shop Manager, Owner.
**Web:** `/sales/discount-requests`. **Mobile:** `/(app)/sales/discount-requests` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- Approver not requester
- no reuse
- approval invalid on quantity price customer change
- negative price prohibited

**Form and query fields:** `saleOrQuoteId` (ref, required; reference-picker), `lineId` (ref, required; reference-picker), `proposedPrice` (money, required; money), `reason` (s, required; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Salesperson, Cashier | Request exact price override |
| edit-draft | DRAFT → DRAFT | Salesperson, Cashier | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Salesperson, Cashier | Evaluate price floor and limit |
| approve | REVIEW → APPROVED | Shop Manager, Owner | Issue one-document version-bound authorization |
| reject | REVIEW → REJECTED | Shop Manager, Owner | Keep standard pricing |

Action payloads:
- `create`: `saleOrQuoteId` (ref, required; reference-picker), `lineId` (ref, required; reference-picker), `proposedPrice` (money, required; money), `reason` (s, required; text). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `saleOrQuoteId` (ref, required; reference-picker), `lineId` (ref, required; reference-picker), `proposedPrice` (money, required; money), `reason` (s, required; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `reject`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M11-F02-L** `/sales/discount-requests` — UX-LIST-01. Columns: saleOrQuoteId, lineId, proposedPrice, status; filters: status
- **M11-F02-D** `/sales/discount-requests/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: saleOrQuoteId, lineId, proposedPrice, status; permitted actions: edit-draft, submit, approve, reject
- **M11-F02-A** `/sales/discount-requests/:id/actions/:action` — UX-FORM-01. Create: `/sales/discount-requests/new`; action forms: create, edit-draft, submit, approve, reject

#### API operations
- `GET /api/v1/sales/discount-requests` — permission `discount-requests:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/sales/discount-requests/{id}` — permission `discount-requests:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/sales/discount-requests` — permission `discount-requests:create`. Payload fields: saleOrQuoteId, lineId, proposedPrice, reason
- `POST /api/v1/sales/discount-requests/{id}/actions/edit-draft` — permission `discount-requests:edit-draft`. Payload fields: saleOrQuoteId, lineId, proposedPrice, reason
- `POST /api/v1/sales/discount-requests/{id}/actions/submit` — permission `discount-requests:submit`. Payload fields: notes
- `POST /api/v1/sales/discount-requests/{id}/actions/approve` — permission `discount-requests:approve`. Payload fields: reason, evidence
- `POST /api/v1/sales/discount-requests/{id}/actions/reject` — permission `discount-requests:reject`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Approver not requester; no reuse; approval invalid on quantity price customer change; negative price prohibited

#### Acceptance cases (not executed)
- **M11-F02-T01 happy_path** — Given Authorized Salesperson with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Keep standard pricing; read detail and audit agree, no unrelated state changes.
- **M11-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M11-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Approver not requester; no reuse; approval invalid on quantity price customer change; negative price prohibited; reject unsafe request with field/problem details and no partial posting.
- **M11-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M11-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M11-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M11-F02-T-REJECT maker_checker** — Given Maker also has reviewer role; when Maker attempts reject directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M11-F03 — Quote creation revision and conversion
**Primary actors:** Salesperson, Shop Manager. **Eligible reviewers:** Shop Manager.
**Web:** `/sales/quotations`. **Mobile:** `/(app)/sales/quotations` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- No stock held by default
- conversion rechecks price expiry availability and credit
- discount requires authorization

**Form and query fields:** `customerId` (ref, optional; reference-picker), `locationId` (ref, required; reference-picker), `validUntil` (date, required; date), `lines` (lines(partId:ref!,qty:qty!,unitPrice:money!,taxCode:ref!), required; line-editor), `notes` (s, optional; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Salesperson, Shop Manager | Prepare priced quote |
| edit-draft | DRAFT → DRAFT | Salesperson, Shop Manager | Update only draft fields with optimistic version; record change history; no posting. |
| issue | DRAFT → ISSUED | Salesperson, Shop Manager | Snapshot tax price and terms |
| revise | ISSUED, ACCEPTED → DRAFT | Salesperson, Shop Manager | Create new revision |
| accept | ISSUED → ACCEPTED | Salesperson, Shop Manager | Record customer acceptance |
| convert | ACCEPTED → CONVERTED | Salesperson, Shop Manager | Create linked sale draft |

Action payloads:
- `create`: `customerId` (ref, optional; reference-picker), `locationId` (ref, required; reference-picker), `validUntil` (date, required; date), `lines` (lines(partId:ref!,qty:qty!,unitPrice:money!,taxCode:ref!), required; line-editor), `notes` (s, optional; text). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `customerId` (ref, optional; reference-picker), `locationId` (ref, required; reference-picker), `validUntil` (date, required; date), `lines` (lines(partId:ref!,qty:qty!,unitPrice:money!,taxCode:ref!), required; line-editor), `notes` (s, optional; text). Online server authority required.
- `issue`: `notes` (s, optional; text). Online server authority required.
- `revise`: `notes` (s, optional; text). Online server authority required.
- `accept`: `notes` (s, optional; text). Online server authority required.
- `convert`: `notes` (s, optional; text). Online server authority required.

#### Screens and layout
- **M11-F03-L** `/sales/quotations` — UX-LIST-01. Columns: reference, customerId, validUntil, total, status; filters: locationId, status
- **M11-F03-D** `/sales/quotations/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, customerId, validUntil, status; permitted actions: edit-draft, issue, revise, accept, convert
- **M11-F03-A** `/sales/quotations/:id/actions/:action` — UX-FORM-01. Create: `/sales/quotations/new`; action forms: create, edit-draft, issue, revise, accept, convert

#### API operations
- `GET /api/v1/sales/quotations` — permission `quotations:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/sales/quotations/{id}` — permission `quotations:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/sales/quotations` — permission `quotations:create`. Payload fields: customerId, locationId, validUntil, lines, notes
- `POST /api/v1/sales/quotations/{id}/actions/edit-draft` — permission `quotations:edit-draft`. Payload fields: customerId, locationId, validUntil, lines, notes
- `POST /api/v1/sales/quotations/{id}/actions/issue` — permission `quotations:issue`. Payload fields: notes
- `POST /api/v1/sales/quotations/{id}/actions/revise` — permission `quotations:revise`. Payload fields: notes
- `POST /api/v1/sales/quotations/{id}/actions/accept` — permission `quotations:accept`. Payload fields: notes
- `POST /api/v1/sales/quotations/{id}/actions/convert` — permission `quotations:convert`. Payload fields: notes

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No stock held by default; conversion rechecks price expiry availability and credit; discount requires authorization

#### Acceptance cases (not executed)
- **M11-F03-T01 happy_path** — Given Authorized Salesperson with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Create linked sale draft; read detail and audit agree, no unrelated state changes.
- **M11-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M11-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No stock held by default; conversion rechecks price expiry availability and credit; discount requires authorization; reject unsafe request with field/problem details and no partial posting.
- **M11-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M11-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.

## M12 — Sales & Point of Sale
**Baseline workflow:** Select part → validate price/stock → approve exceptions → verify payment or credit authorization → post invoice and release linked fulfillment → print receipt
**Retained feature requirements:**
- Fast barcode/OEM search
- cart
- stock reservation
- compatible alternatives
- customer selection
- cash/card/mobile money/bank/credit split tender
- invoice
- release authorization
- partial fulfillment
- receipts
- suspended carts
- reprint audit
- offline controlled sale

### M12-F01 — Sales cart invoice and authorization
**Primary actors:** Salesperson, Cashier. **Eligible reviewers:** Shop Manager, Finance, Stock Manager.
**Web:** `/sales/sales`. **Mobile:** `/(app)/sales/sales` (quota). Strict default offline drafts only; bounded signed allocation mode requires verified policy and successful real-device tests.
**Business rules:**
- No assumed paid status
- release through M16 only
- split tender allocations equal due amount
- no unauthorized discount or stale price
- posted invoice corrected by credit note

**Form and query fields:** `locationId` (ref, required; reference-picker), `customerId` (ref, optional; reference-picker), `lines` (lines(partId:ref!,qty:qty!,uom:s!,priceRuleId:ref!,fitmentAcknowledged:bool), required; line-editor), `quoteId` (ref, optional; reference-picker), `notes` (s, optional; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Salesperson, Cashier | Scan parts and build cart |
| edit-draft | DRAFT → DRAFT | Salesperson, Cashier | Update only draft fields with optimistic version; record change history; no posting. |
| reserve | DRAFT → RESERVED | Salesperson, Cashier | Reserve saleable stock with expiry |
| submit | RESERVED → PAYMENT_PENDING | Salesperson, Cashier | Calculate server totals and initiate authorized tender |
| confirm | PAYMENT_PENDING → AUTHORIZED | Cashier, Finance | Validate confirmed funds or credit approval and fiscal route |
| invoice | AUTHORIZED → INVOICED | Cashier, Finance | Post invoice only when applicable fiscal/accounting event occurs |
| cancel | DRAFT, RESERVED, PAYMENT_PENDING, AUTHORIZED → CANCELLED | Salesperson, Cashier | Release unconsumed reservation and route refunds |

Action payloads:
- `create`: `locationId` (ref, required; reference-picker), `customerId` (ref, optional; reference-picker), `lines` (lines(partId:ref!,qty:qty!,uom:s!,priceRuleId:ref!,fitmentAcknowledged:bool), required; line-editor), `quoteId` (ref, optional; reference-picker), `notes` (s, optional; text). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `locationId` (ref, required; reference-picker), `customerId` (ref, optional; reference-picker), `lines` (lines(partId:ref!,qty:qty!,uom:s!,priceRuleId:ref!,fitmentAcknowledged:bool), required; line-editor), `quoteId` (ref, optional; reference-picker), `notes` (s, optional; text). Online server authority required.
- `reserve`: `notes` (s, optional; text). Online server authority required.
- `submit`: `tenderId` (ref, required; reference-picker), `creditApprovalId` (ref, optional; reference-picker), `discountApprovalIds` (ref[], optional; multi-reference-picker). Online server authority required.
- `confirm`: `confirmedTenderIds` (ref[], required; multi-reference-picker), `creditApprovalId` (ref, optional; reference-picker). Strict default prohibits offline release. Only enabled verified bounded fiscal policy, signed quota, same-device atomic sale/payment/release bundle, sync reconciliation; no offline noncash/credit approval.
- `invoice`: `fiscalAcknowledgementId` (ref, optional; reference-picker). Strict default prohibits offline release. Only enabled verified bounded fiscal policy, signed quota, same-device atomic sale/payment/release bundle, sync reconciliation; no offline noncash/credit approval.
- `cancel`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M12-F01-L** `/sales/sales` — UX-LIST-01. Columns: reference, locationId, customerId, total, status; filters: locationId, customerId, status
- **M12-F01-D** `/sales/sales/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, locationId, customerId, status; permitted actions: edit-draft, reserve, submit, confirm, invoice, cancel
- **M12-F01-A** `/sales/sales/:id/actions/:action` — UX-FORM-01. Create: `/sales/sales/new`; action forms: create, edit-draft, reserve, submit, confirm, invoice, cancel

#### API operations
- `GET /api/v1/sales/sales` — permission `sales:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/sales/sales/{id}` — permission `sales:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/sales/sales` — permission `sales:create`. Payload fields: locationId, customerId, lines, quoteId, notes
- `POST /api/v1/sales/sales/{id}/actions/edit-draft` — permission `sales:edit-draft`. Payload fields: locationId, customerId, lines, quoteId, notes
- `POST /api/v1/sales/sales/{id}/actions/reserve` — permission `sales:reserve`. Payload fields: notes
- `POST /api/v1/sales/sales/{id}/actions/submit` — permission `sales:submit`. Payload fields: tenderId, creditApprovalId, discountApprovalIds
- `POST /api/v1/sales/sales/{id}/actions/confirm` — permission `sales:confirm`. Payload fields: confirmedTenderIds, creditApprovalId
- `POST /api/v1/sales/sales/{id}/actions/invoice` — permission `sales:invoice`. Payload fields: fiscalAcknowledgementId
- `POST /api/v1/sales/sales/{id}/actions/cancel` — permission `sales:cancel`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No assumed paid status; release through M16 only; split tender allocations equal due amount; no unauthorized discount or stale price; posted invoice corrected by credit note

#### Acceptance cases (not executed)
- **M12-F01-T01 happy_path** — Given Authorized Salesperson with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Release unconsumed reservation and route refunds; read detail and audit agree, no unrelated state changes.
- **M12-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M12-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No assumed paid status; release through M16 only; split tender allocations equal due amount; no unauthorized discount or stale price; posted invoice corrected by credit note; reject unsafe request with field/problem details and no partial posting.
- **M12-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M12-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.

### M12-F02 — POS split tender and payment evidence
**Primary actors:** Cashier. **Eligible reviewers:** Finance.
**Web:** `/sales/sales-tenders`. **Mobile:** `/(app)/sales/sales-tenders` (quota). Strict default offline drafts only; bounded signed allocation mode requires verified policy and successful real-device tests.
**Business rules:**
- Provider confirmation or independent verified receipt required for noncash
- cash change computed
- duplicate external reference rejected
- credit grant separate

**Form and query fields:** `saleId` (ref, required; reference-picker), `lines` (lines(method:enum(CASH/CARD/MOBILE_MONEY/BANK/CREDIT)!,amount:money!,externalRef:s), required; line-editor), `cashReceived` (money, optional; money)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Cashier | Enter tender breakdown |
| edit-draft | DRAFT → DRAFT | Cashier | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → PENDING | Cashier | Initiate payment or verify cash |
| confirm | PENDING → CONFIRMED | Cashier, Finance | Record verified settlement and allocation |
| fail | PENDING → FAILED | Cashier | Record failure without releasing goods |

Action payloads:
- `create`: `saleId` (ref, required; reference-picker), `lines` (lines(method:enum(CASH/CARD/MOBILE_MONEY/BANK/CREDIT)!,amount:money!,externalRef:s), required; line-editor), `cashReceived` (money, optional; money). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `saleId` (ref, required; reference-picker), `lines` (lines(method:enum(CASH/CARD/MOBILE_MONEY/BANK/CREDIT)!,amount:money!,externalRef:s), required; line-editor), `cashReceived` (money, optional; money). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `confirm`: `lines` (lines(tenderLineId:ref!,confirmationRef:s,confirmedAmount:money!), required; line-editor), `proof` (attachment, optional; secure-file-upload). Strict default prohibits offline release. Only enabled verified bounded fiscal policy, signed quota, same-device atomic sale/payment/release bundle, sync reconciliation; no offline noncash/credit approval.
- `fail`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M12-F02-L** `/sales/sales-tenders` — UX-LIST-01. Columns: saleId, amount, method, status; filters: method, status
- **M12-F02-D** `/sales/sales-tenders/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: saleId, amount, method, status; permitted actions: edit-draft, submit, confirm, fail
- **M12-F02-A** `/sales/sales-tenders/:id/actions/:action` — UX-FORM-01. Create: `/sales/sales-tenders/new`; action forms: create, edit-draft, submit, confirm, fail

#### API operations
- `GET /api/v1/sales/sales-tenders` — permission `sales-tenders:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/sales/sales-tenders/{id}` — permission `sales-tenders:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/sales/sales-tenders` — permission `sales-tenders:create`. Payload fields: saleId, lines, cashReceived
- `POST /api/v1/sales/sales-tenders/{id}/actions/edit-draft` — permission `sales-tenders:edit-draft`. Payload fields: saleId, lines, cashReceived
- `POST /api/v1/sales/sales-tenders/{id}/actions/submit` — permission `sales-tenders:submit`. Payload fields: notes
- `POST /api/v1/sales/sales-tenders/{id}/actions/confirm` — permission `sales-tenders:confirm`. Payload fields: lines, proof
- `POST /api/v1/sales/sales-tenders/{id}/actions/fail` — permission `sales-tenders:fail`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Provider confirmation or independent verified receipt required for noncash; cash change computed; duplicate external reference rejected; credit grant separate

#### Acceptance cases (not executed)
- **M12-F02-T01 happy_path** — Given Authorized Cashier with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record failure without releasing goods; read detail and audit agree, no unrelated state changes.
- **M12-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M12-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Provider confirmation or independent verified receipt required for noncash; cash change computed; duplicate external reference rejected; credit grant separate; reject unsafe request with field/problem details and no partial posting.
- **M12-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M12-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.

### M12-F03 — Invoice history receipt reprints and suspended carts
**Primary actors:** Cashier, Salesperson, Shop Manager, Owner, Finance. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/sales/sales-history`. **Mobile:** `/(app)/sales/sales-history` (cache). Scoped cached read, timestamp visible; no cost/payroll cache unless explicitly approved; read-only while disconnected.
**Business rules:**
- Reprint marked COPY and logged through M23
- suspended draft resumes with fresh pricing and reservation check
- no delete posted invoice

**Form and query fields:** `locationId` (ref, optional; reference-picker), `customerId` (ref, optional; reference-picker), `reference` (s, optional; text), `fromDate` (date, optional; date), `toDate` (date, optional; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| query | ANY_AUTHORIZED → VIEW | Cashier, Salesperson, Shop Manager, Owner, Finance | Show authorized invoice and held cart history |

Action payloads:
- `query`: `locationId` (ref, optional; reference-picker), `customerId` (ref, optional; reference-picker), `reference` (s, optional; text), `fromDate` (date, optional; date), `toDate` (date, optional; date). Scoped cache permitted.

#### Screens and layout
- **M12-F03-L** `/sales/sales-history` — UX-LIST-01. Columns: reference, customerId, total, status, createdAt; filters: locationId, status, fromDate, toDate
- **M12-F03-D** `/sales/sales-history/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, customerId, total, status; permitted actions: 

#### API operations
- `GET /api/v1/sales/sales-history` — permission `sales-history:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/sales/sales-history/{id}` — permission `sales-history:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness

#### Data ownership and validation
Read projection from owning domain; no independent balance or transaction table
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Reprint marked COPY and logged through M23; suspended draft resumes with fresh pricing and reservation check; no delete posted invoice

#### Acceptance cases (not executed)
- **M12-F03-T01 happy_path** — Given Authorized Cashier with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Show authorized invoice and held cart history; read detail and audit agree, no unrelated state changes.
- **M12-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M12-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Reprint marked COPY and logged through M23; suspended draft resumes with fresh pricing and reservation check; no delete posted invoice; reject unsafe request with field/problem details and no partial posting.
- **M12-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.

## M13 — Customers, Credit & Receivables
**Baseline workflow:** Register customer → approve credit limit → validate available credit → post invoice → allocate payments → follow up overdue debt
**Retained feature requirements:**
- Customer/contact record
- company and fleet details
- credit limit/terms
- outstanding balances
- aging
- partial settlement
- deposit
- statement
- debt collection
- dispute
- credit hold
- approved write-off
- credit override

### M13-F01 — Customer fleet profile and credit terms
**Primary actors:** Salesperson, Finance. **Eligible reviewers:** Finance, Owner.
**Web:** `/customers/customers`. **Mobile:** `/(app)/customers/customers` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Walk-in cash permitted without unnecessary personal data
- salesperson cannot approve credit
- retain debt history

**Form and query fields:** `code` (s, required; text), `name` (s, required; text), `kind` (enum(PERSON/COMPANY/FLEET), required; select), `contact` (s, optional; text), `niu` (s, optional; text), `address` (s, optional; text), `fleetNotes` (s, optional; text), `termsDays` (int, optional; integer), `creditLimit` (money, optional; money)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Salesperson, Finance | Capture customer |
| edit-draft | DRAFT → DRAFT | Salesperson, Finance | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Salesperson, Finance | Check duplicate and requested credit terms |
| approve | REVIEW → ACTIVE | Finance, Owner | Activate approved account |
| hold | ACTIVE → ON_HOLD | Salesperson, Finance | Block new credit |
| retire | ACTIVE, ON_HOLD → RETIRED | Salesperson, Finance | Stop new sales on account |

Action payloads:
- `create`: `code` (s, required; text), `name` (s, required; text), `kind` (enum(PERSON/COMPANY/FLEET), required; select), `contact` (s, optional; text), `niu` (s, optional; text), `address` (s, optional; text), `fleetNotes` (s, optional; text), `termsDays` (int, optional; integer), `creditLimit` (money, optional; money). Online server authority required.
- `edit-draft`: `code` (s, required; text), `name` (s, required; text), `kind` (enum(PERSON/COMPANY/FLEET), required; select), `contact` (s, optional; text), `niu` (s, optional; text), `address` (s, optional; text), `fleetNotes` (s, optional; text), `termsDays` (int, optional; integer), `creditLimit` (money, optional; money). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `hold`: `notes` (s, optional; text). Online server authority required.
- `retire`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M13-F01-L** `/customers/customers` — UX-LIST-01. Columns: code, name, kind, creditLimit, status; filters: kind, status
- **M13-F01-D** `/customers/customers/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: code, name, kind, status; permitted actions: edit-draft, submit, approve, hold, retire
- **M13-F01-A** `/customers/customers/:id/actions/:action` — UX-FORM-01. Create: `/customers/customers/new`; action forms: create, edit-draft, submit, approve, hold, retire

#### API operations
- `GET /api/v1/customers/customers` — permission `customers:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/customers/customers/{id}` — permission `customers:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/customers/customers` — permission `customers:create`. Payload fields: code, name, kind, contact, niu, address, fleetNotes, termsDays, creditLimit
- `POST /api/v1/customers/customers/{id}/actions/edit-draft` — permission `customers:edit-draft`. Payload fields: code, name, kind, contact, niu, address, fleetNotes, termsDays, creditLimit
- `POST /api/v1/customers/customers/{id}/actions/submit` — permission `customers:submit`. Payload fields: notes
- `POST /api/v1/customers/customers/{id}/actions/approve` — permission `customers:approve`. Payload fields: reason, evidence
- `POST /api/v1/customers/customers/{id}/actions/hold` — permission `customers:hold`. Payload fields: notes
- `POST /api/v1/customers/customers/{id}/actions/retire` — permission `customers:retire`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Walk-in cash permitted without unnecessary personal data; salesperson cannot approve credit; retain debt history

#### Acceptance cases (not executed)
- **M13-F01-T01 happy_path** — Given Authorized Salesperson with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Stop new sales on account; read detail and audit agree, no unrelated state changes.
- **M13-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M13-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Walk-in cash permitted without unnecessary personal data; salesperson cannot approve credit; retain debt history; reject unsafe request with field/problem details and no partial posting.
- **M13-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M13-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M13-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M13-F02 — Credit authorization and override
**Primary actors:** Salesperson, Cashier, Finance. **Eligible reviewers:** Finance, Owner.
**Web:** `/customers/credit-requests`. **Mobile:** `/(app)/customers/credit-requests` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Lock exposure
- account hold or delinquency requires owner policy
- approval cannot be reused
- no offline new credit

**Form and query fields:** `customerId` (ref, required; reference-picker), `saleId` (ref, required; reference-picker), `amount` (money, required; money), `reason` (s, required; text), `dueOn` (date, required; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Salesperson, Cashier, Finance | Request credit for exact order |
| edit-draft | DRAFT → DRAFT | Salesperson, Cashier, Finance | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Salesperson, Cashier, Finance | Calculate exposure aging and remaining limit |
| approve | REVIEW → APPROVED | Finance, Owner | Reserve credit exposure for order |
| reject | REVIEW → REJECTED | Finance, Owner | Require other payment |

Action payloads:
- `create`: `customerId` (ref, required; reference-picker), `saleId` (ref, required; reference-picker), `amount` (money, required; money), `reason` (s, required; text), `dueOn` (date, required; date). Online server authority required.
- `edit-draft`: `customerId` (ref, required; reference-picker), `saleId` (ref, required; reference-picker), `amount` (money, required; money), `reason` (s, required; text), `dueOn` (date, required; date). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `reject`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M13-F02-L** `/customers/credit-requests` — UX-LIST-01. Columns: customerId, saleId, amount, dueOn, status; filters: customerId, status
- **M13-F02-D** `/customers/credit-requests/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: customerId, saleId, amount, status; permitted actions: edit-draft, submit, approve, reject
- **M13-F02-A** `/customers/credit-requests/:id/actions/:action` — UX-FORM-01. Create: `/customers/credit-requests/new`; action forms: create, edit-draft, submit, approve, reject

#### API operations
- `GET /api/v1/customers/credit-requests` — permission `credit-requests:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/customers/credit-requests/{id}` — permission `credit-requests:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/customers/credit-requests` — permission `credit-requests:create`. Payload fields: customerId, saleId, amount, reason, dueOn
- `POST /api/v1/customers/credit-requests/{id}/actions/edit-draft` — permission `credit-requests:edit-draft`. Payload fields: customerId, saleId, amount, reason, dueOn
- `POST /api/v1/customers/credit-requests/{id}/actions/submit` — permission `credit-requests:submit`. Payload fields: notes
- `POST /api/v1/customers/credit-requests/{id}/actions/approve` — permission `credit-requests:approve`. Payload fields: reason, evidence
- `POST /api/v1/customers/credit-requests/{id}/actions/reject` — permission `credit-requests:reject`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Lock exposure; account hold or delinquency requires owner policy; approval cannot be reused; no offline new credit

#### Acceptance cases (not executed)
- **M13-F02-T01 happy_path** — Given Authorized Salesperson with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Require other payment; read detail and audit agree, no unrelated state changes.
- **M13-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M13-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Lock exposure; account hold or delinquency requires owner policy; approval cannot be reused; no offline new credit; reject unsafe request with field/problem details and no partial posting.
- **M13-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M13-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M13-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M13-F02-T-REJECT maker_checker** — Given Maker also has reviewer role; when Maker attempts reject directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M13-F03 — Customer receipts deposits and allocation
**Primary actors:** Cashier, Finance. **Eligible reviewers:** Finance.
**Web:** `/customers/customer-settlements`. **Mobile:** `/(app)/customers/customer-settlements` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No overallocate invoice
- unallocated deposits remain liability/credit per mapping
- settlement confirmation separate from initiation

**Form and query fields:** `customerId` (ref, required; reference-picker), `method` (enum(CASH/BANK/CARD/MOBILE_MONEY), required; select), `amount` (money, required; money), `externalRef` (s, optional; text), `allocations` (lines(invoiceId:ref!,amount:money), optional; line-editor), `proof` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Cashier, Finance | Enter payment or deposit |
| edit-draft | DRAFT → DRAFT | Cashier, Finance | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → PENDING | Cashier, Finance | Validate cash or external reference |
| confirm | PENDING → POSTED | Cashier, Finance | Post cash clearing and allocate invoices or unapplied credit |
| reverse | POSTED → REVERSAL_REVIEW | Cashier, Finance | Request linked correction |

Action payloads:
- `create`: `customerId` (ref, required; reference-picker), `method` (enum(CASH/BANK/CARD/MOBILE_MONEY), required; select), `amount` (money, required; money), `externalRef` (s, optional; text), `allocations` (lines(invoiceId:ref!,amount:money), optional; line-editor), `proof` (attachment, optional; secure-file-upload). Online server authority required.
- `edit-draft`: `customerId` (ref, required; reference-picker), `method` (enum(CASH/BANK/CARD/MOBILE_MONEY), required; select), `amount` (money, required; money), `externalRef` (s, optional; text), `allocations` (lines(invoiceId:ref!,amount:money), optional; line-editor), `proof` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `confirm`: `verifiedReference` (s, optional; text), `proof` (attachment, optional; secure-file-upload). Online server authority required.
- `reverse`: `notes` (s, optional; text). Online server authority required.

#### Screens and layout
- **M13-F03-L** `/customers/customer-settlements` — UX-LIST-01. Columns: reference, customerId, amount, status; filters: customerId, status
- **M13-F03-D** `/customers/customer-settlements/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, customerId, amount, status; permitted actions: edit-draft, submit, confirm, reverse
- **M13-F03-A** `/customers/customer-settlements/:id/actions/:action` — UX-FORM-01. Create: `/customers/customer-settlements/new`; action forms: create, edit-draft, submit, confirm, reverse

#### API operations
- `GET /api/v1/customers/customer-settlements` — permission `customer-settlements:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/customers/customer-settlements/{id}` — permission `customer-settlements:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/customers/customer-settlements` — permission `customer-settlements:create`. Payload fields: customerId, method, amount, externalRef, allocations, proof
- `POST /api/v1/customers/customer-settlements/{id}/actions/edit-draft` — permission `customer-settlements:edit-draft`. Payload fields: customerId, method, amount, externalRef, allocations, proof
- `POST /api/v1/customers/customer-settlements/{id}/actions/submit` — permission `customer-settlements:submit`. Payload fields: notes
- `POST /api/v1/customers/customer-settlements/{id}/actions/confirm` — permission `customer-settlements:confirm`. Payload fields: verifiedReference, proof
- `POST /api/v1/customers/customer-settlements/{id}/actions/reverse` — permission `customer-settlements:reverse`. Payload fields: notes

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No overallocate invoice; unallocated deposits remain liability/credit per mapping; settlement confirmation separate from initiation

#### Acceptance cases (not executed)
- **M13-F03-T01 happy_path** — Given Authorized Cashier with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Request linked correction; read detail and audit agree, no unrelated state changes.
- **M13-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M13-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No overallocate invoice; unallocated deposits remain liability/credit per mapping; settlement confirmation separate from initiation; reject unsafe request with field/problem details and no partial posting.
- **M13-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M13-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.

### M13-F04 — Debt collection disputes and write-offs
**Primary actors:** Finance. **Eligible reviewers:** Owner, Accountant.
**Web:** `/customers/collections`. **Mobile:** `/(app)/customers/collections` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- No automatic debt erasure
- write-off dual independent approval and GL mapping
- no coercive messaging

**Form and query fields:** `customerId` (ref, required; reference-picker), `invoiceId` (ref, required; reference-picker), `kind` (enum(FOLLOW_UP/DISPUTE/WRITE_OFF), required; select), `amount` (money, optional; money), `reason` (s, required; text), `nextContactOn` (date, optional; date), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → OPEN | Finance | Record follow-up or dispute |
| submit | OPEN → REVIEW | Finance | Propose resolution |
| approve | REVIEW → CLOSED | Owner, Accountant | Record approved decision and write-off if applicable |

Action payloads:
- `create`: `customerId` (ref, required; reference-picker), `invoiceId` (ref, required; reference-picker), `kind` (enum(FOLLOW_UP/DISPUTE/WRITE_OFF), required; select), `amount` (money, optional; money), `reason` (s, required; text), `nextContactOn` (date, optional; date), `evidence` (attachment, optional; secure-file-upload). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M13-F04-L** `/customers/collections` — UX-LIST-01. Columns: customerId, invoiceId, kind, status; filters: customerId, kind, status
- **M13-F04-D** `/customers/collections/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: customerId, invoiceId, kind, status; permitted actions: submit, approve
- **M13-F04-A** `/customers/collections/:id/actions/:action` — UX-FORM-01. Create: `/customers/collections/new`; action forms: create, submit, approve

#### API operations
- `GET /api/v1/customers/collections` — permission `collections:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/customers/collections/{id}` — permission `collections:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/customers/collections` — permission `collections:create`. Payload fields: customerId, invoiceId, kind, amount, reason, nextContactOn, evidence
- `POST /api/v1/customers/collections/{id}/actions/submit` — permission `collections:submit`. Payload fields: notes
- `POST /api/v1/customers/collections/{id}/actions/approve` — permission `collections:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No automatic debt erasure; write-off dual independent approval and GL mapping; no coercive messaging

#### Acceptance cases (not executed)
- **M13-F04-T01 happy_path** — Given Authorized Finance with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record approved decision and write-off if applicable; read detail and audit agree, no unrelated state changes.
- **M13-F04-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M13-F04-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No automatic debt erasure; write-off dual independent approval and GL mapping; no coercive messaging; reject unsafe request with field/problem details and no partial posting.
- **M13-F04-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M13-F04-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M13-F04-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M14 — Sales Returns, Warranty & Refunds
**Baseline workflow:** Request return → inspect against invoice → approve quantity and refund → receive to appropriate bucket → post credit/refund → close case
**Retained feature requirements:**
- Original sale lookup
- return eligibility
- quantity caps
- condition/serial check
- warranty claim
- exchange
- inspection quarantine
- credit note
- refund approval
- reversal and cash reconciliation

### M14-F01 — Sales returns and warranty inspection
**Primary actors:** Shop Employee, Shop Manager. **Eligible reviewers:** Stock Manager, Shop Manager, Finance.
**Web:** `/sales/returns`. **Mobile:** `/(app)/sales/returns` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- Cumulative returns cannot exceed fulfilled quantity
- no unauthorized sellable stock
- independent financial approval
- retain original invoice

**Form and query fields:** `saleId` (ref, required; reference-picker), `lines` (lines(saleLineId:ref!,qty:qty!,condition:enum(UNOPENED/USED/DAMAGED/DEFECTIVE)!,serial:s,reason:s!), required; line-editor), `proof` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Shop Employee, Shop Manager | Locate original sale and eligibility |
| edit-draft | DRAFT → DRAFT | Shop Employee, Shop Manager | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Shop Employee, Shop Manager | Validate returnable quantity and warranty terms |
| inspect | REVIEW → INSPECTED | Shop Employee, Shop Manager | Record condition and quarantine custody |
| approve | INSPECTED → APPROVED | Stock Manager, Shop Manager, Finance | Authorize disposition and financial credit |
| post | APPROVED → POSTED | Shop Employee, Shop Manager | Post returned stock and credit note as appropriate |

Action payloads:
- `create`: `saleId` (ref, required; reference-picker), `lines` (lines(saleLineId:ref!,qty:qty!,condition:enum(UNOPENED/USED/DAMAGED/DEFECTIVE)!,serial:s,reason:s!), required; line-editor), `proof` (attachment, optional; secure-file-upload). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `saleId` (ref, required; reference-picker), `lines` (lines(saleLineId:ref!,qty:qty!,condition:enum(UNOPENED/USED/DAMAGED/DEFECTIVE)!,serial:s,reason:s!), required; line-editor), `proof` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `inspect`: `lines` (lines(saleLineId:ref!,qty:qty!,condition:enum(UNOPENED/USED/DAMAGED/DEFECTIVE)!,disposition:enum(QUARANTINE/SALEABLE/RETURN_TO_SUPPLIER/LOSS)!), required; line-editor), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `post`: `notes` (s, optional; text). Online server authority required.

#### Screens and layout
- **M14-F01-L** `/sales/returns` — UX-LIST-01. Columns: reference, saleId, status; filters: locationId, status
- **M14-F01-D** `/sales/returns/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, saleId, status, status; permitted actions: edit-draft, submit, inspect, approve, post
- **M14-F01-A** `/sales/returns/:id/actions/:action` — UX-FORM-01. Create: `/sales/returns/new`; action forms: create, edit-draft, submit, inspect, approve, post

#### API operations
- `GET /api/v1/sales/returns` — permission `returns:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/sales/returns/{id}` — permission `returns:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/sales/returns` — permission `returns:create`. Payload fields: saleId, lines, proof
- `POST /api/v1/sales/returns/{id}/actions/edit-draft` — permission `returns:edit-draft`. Payload fields: saleId, lines, proof
- `POST /api/v1/sales/returns/{id}/actions/submit` — permission `returns:submit`. Payload fields: notes
- `POST /api/v1/sales/returns/{id}/actions/inspect` — permission `returns:inspect`. Payload fields: lines, evidence
- `POST /api/v1/sales/returns/{id}/actions/approve` — permission `returns:approve`. Payload fields: reason, evidence
- `POST /api/v1/sales/returns/{id}/actions/post` — permission `returns:post`. Payload fields: notes

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Cumulative returns cannot exceed fulfilled quantity; no unauthorized sellable stock; independent financial approval; retain original invoice

#### Acceptance cases (not executed)
- **M14-F01-T01 happy_path** — Given Authorized Shop Employee with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Post returned stock and credit note as appropriate; read detail and audit agree, no unrelated state changes.
- **M14-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M14-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Cumulative returns cannot exceed fulfilled quantity; no unauthorized sellable stock; independent financial approval; retain original invoice; reject unsafe request with field/problem details and no partial posting.
- **M14-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M14-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M14-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M14-F02 — Warranty claims and replacement
**Primary actors:** Shop Employee, Shop Manager. **Eligible reviewers:** Stock Manager, Shop Manager, Finance.
**Web:** `/sales/warranty-claims`. **Mobile:** `/(app)/sales/warranty-claims` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- Replacement stock release follows M16
- no double compensation
- rejected claim reason mandatory

**Form and query fields:** `returnId` (ref, required; reference-picker), `partId` (ref, required; reference-picker), `serial` (s, optional; text), `claimType` (enum(REPAIR/REPLACE/CREDIT), required; select), `defect` (s, required; text), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → OPEN | Shop Employee, Shop Manager | Register claim |
| submit | OPEN → REVIEW | Shop Employee, Shop Manager | Check warranty evidence and supplier eligibility |
| approve | REVIEW → APPROVED | Stock Manager, Shop Manager, Finance | Authorize replacement or financial remedy |
| close | APPROVED → CLOSED | Stock Manager, Shop Manager, Finance | Link fulfilled replacement or credit and supplier recovery |

Action payloads:
- `create`: `returnId` (ref, required; reference-picker), `partId` (ref, required; reference-picker), `serial` (s, optional; text), `claimType` (enum(REPAIR/REPLACE/CREDIT), required; select), `defect` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `close`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M14-F02-L** `/sales/warranty-claims` — UX-LIST-01. Columns: returnId, partId, claimType, status; filters: claimType, status
- **M14-F02-D** `/sales/warranty-claims/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: returnId, partId, claimType, status; permitted actions: submit, approve, close
- **M14-F02-A** `/sales/warranty-claims/:id/actions/:action` — UX-FORM-01. Create: `/sales/warranty-claims/new`; action forms: create, submit, approve, close

#### API operations
- `GET /api/v1/sales/warranty-claims` — permission `warranty-claims:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/sales/warranty-claims/{id}` — permission `warranty-claims:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/sales/warranty-claims` — permission `warranty-claims:create`. Payload fields: returnId, partId, serial, claimType, defect, evidence
- `POST /api/v1/sales/warranty-claims/{id}/actions/submit` — permission `warranty-claims:submit`. Payload fields: notes
- `POST /api/v1/sales/warranty-claims/{id}/actions/approve` — permission `warranty-claims:approve`. Payload fields: reason, evidence
- `POST /api/v1/sales/warranty-claims/{id}/actions/close` — permission `warranty-claims:close`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Replacement stock release follows M16; no double compensation; rejected claim reason mandatory

#### Acceptance cases (not executed)
- **M14-F02-T01 happy_path** — Given Authorized Shop Employee with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Link fulfilled replacement or credit and supplier recovery; read detail and audit agree, no unrelated state changes.
- **M14-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M14-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Replacement stock release follows M16; no double compensation; rejected claim reason mandatory; reject unsafe request with field/problem details and no partial posting.
- **M14-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M14-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M14-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M14-F02-T-CLOSE maker_checker** — Given Maker also has reviewer role; when Maker attempts close directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M14-F03 — Refund approval and settlement
**Primary actors:** Cashier, Finance. **Eligible reviewers:** Finance, Owner.
**Web:** `/sales/refunds`. **Mobile:** `/(app)/sales/refunds` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No self approval
- refund <= refundable paid amount
- credit customer balance adjusted separately
- duplicate payout blocked

**Form and query fields:** `returnId` (ref, required; reference-picker), `amount` (money, required; money), `method` (enum(CASH/BANK/CARD/MOBILE_MONEY), required; select), `reason` (s, required; text), `beneficiaryRef` (s, optional; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Cashier, Finance | Prepare refund against approved credit |
| edit-draft | DRAFT → DRAFT | Cashier, Finance | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Cashier, Finance | Verify original payment and outstanding refundable balance |
| approve | REVIEW → AUTHORIZED | Finance, Owner | Authorize payment |
| settle | AUTHORIZED → SETTLED | Finance, Treasury Officer | Record confirmed refund and cash/GL effect |

Action payloads:
- `create`: `returnId` (ref, required; reference-picker), `amount` (money, required; money), `method` (enum(CASH/BANK/CARD/MOBILE_MONEY), required; select), `reason` (s, required; text), `beneficiaryRef` (s, optional; text). Online server authority required.
- `edit-draft`: `returnId` (ref, required; reference-picker), `amount` (money, required; money), `method` (enum(CASH/BANK/CARD/MOBILE_MONEY), required; select), `reason` (s, required; text), `beneficiaryRef` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `settle`: `settlementId` (ref, required; reference-picker), `proof` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M14-F03-L** `/sales/refunds` — UX-LIST-01. Columns: reference, returnId, amount, status; filters: status
- **M14-F03-D** `/sales/refunds/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, returnId, amount, status; permitted actions: edit-draft, submit, approve, settle
- **M14-F03-A** `/sales/refunds/:id/actions/:action` — UX-FORM-01. Create: `/sales/refunds/new`; action forms: create, edit-draft, submit, approve, settle

#### API operations
- `GET /api/v1/sales/refunds` — permission `refunds:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/sales/refunds/{id}` — permission `refunds:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/sales/refunds` — permission `refunds:create`. Payload fields: returnId, amount, method, reason, beneficiaryRef
- `POST /api/v1/sales/refunds/{id}/actions/edit-draft` — permission `refunds:edit-draft`. Payload fields: returnId, amount, method, reason, beneficiaryRef
- `POST /api/v1/sales/refunds/{id}/actions/submit` — permission `refunds:submit`. Payload fields: notes
- `POST /api/v1/sales/refunds/{id}/actions/approve` — permission `refunds:approve`. Payload fields: reason, evidence
- `POST /api/v1/sales/refunds/{id}/actions/settle` — permission `refunds:settle`. Payload fields: settlementId, proof

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No self approval; refund <= refundable paid amount; credit customer balance adjusted separately; duplicate payout blocked

#### Acceptance cases (not executed)
- **M14-F03-T01 happy_path** — Given Authorized Cashier with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record confirmed refund and cash/GL effect; read detail and audit agree, no unrelated state changes.
- **M14-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M14-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No self approval; refund <= refundable paid amount; credit customer balance adjusted separately; duplicate payout blocked; reject unsafe request with field/problem details and no partial posting.
- **M14-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M14-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M14-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M14-F03-T-SETTLE maker_checker** — Given Maker also has reviewer role; when Maker attempts settle directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M15 — Cash, Payments & Shift Control
**Baseline workflow:** Open shift → receive tender → verify provider/record cash → close blind count → supervisor reconciles variance → deposit or carry float
**Retained feature requirements:**
- Opening float
- tender transactions
- change
- payment references
- pending/confirmed/failed payment
- split tender
- cash expenses
- safe drops
- deposits
- opening/closing count
- cash variance
- reconciliation
- payment reversal

### M15-F01 — Cashier shifts and float
**Primary actors:** Cashier. **Eligible reviewers:** Shop Manager, Finance.
**Web:** `/cash/shifts`. **Mobile:** `/(app)/cash/shifts` (task). Assigned scan/operational tasks; online mutation, disconnected evidence stays pending.
**Business rules:**
- Only one active shift per register/cashier unless reviewed policy
- cannot self approve variance
- unconfirmed payment separate

**Form and query fields:** `registerId` (ref, required; reference-picker), `openingFloat` (money, required; money), `currency` (enum(XAF), required; select), `countBreakdown` (json, optional; structured-editor)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| open | NEW → OPEN | Cashier | Record float and assigned cashier |
| request-close | OPEN → CLOSING | Cashier | Freeze tender additions and enter blind cash count |
| submit | CLOSING → REVIEW | Cashier | Compute variance |
| approve | REVIEW → CLOSED | Shop Manager, Finance | Reconcile expected cash and authorized variance |

Action payloads:
- `open`: `registerId` (ref, required; reference-picker), `openingFloat` (money, required; money), `currency` (enum(XAF), required; select), `countBreakdown` (json, optional; structured-editor). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `request-close`: `actualCash` (money, required; money), `countBreakdown` (json, required; structured-editor), `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M15-F01-L** `/cash/shifts` — UX-LIST-01. Columns: reference, registerId, cashierId, openedAt, status; filters: registerId, status
- **M15-F01-D** `/cash/shifts/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, registerId, cashierId, status; permitted actions: request-close, submit, approve
- **M15-F01-A** `/cash/shifts/:id/actions/:action` — UX-FORM-01. Create: `/cash/shifts/new`; action forms: open, request-close, submit, approve

#### API operations
- `GET /api/v1/cash/shifts` — permission `shifts:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/cash/shifts/{id}` — permission `shifts:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/cash/shifts` — permission `shifts:open`. Payload fields: registerId, openingFloat, currency, countBreakdown
- `POST /api/v1/cash/shifts/{id}/actions/request-close` — permission `shifts:request-close`. Payload fields: actualCash, countBreakdown, notes
- `POST /api/v1/cash/shifts/{id}/actions/submit` — permission `shifts:submit`. Payload fields: notes
- `POST /api/v1/cash/shifts/{id}/actions/approve` — permission `shifts:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Only one active shift per register/cashier unless reviewed policy; cannot self approve variance; unconfirmed payment separate

#### Acceptance cases (not executed)
- **M15-F01-T01 happy_path** — Given Authorized Cashier with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Reconcile expected cash and authorized variance; read detail and audit agree, no unrelated state changes.
- **M15-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M15-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Only one active shift per register/cashier unless reviewed policy; cannot self approve variance; unconfirmed payment separate; reject unsafe request with field/problem details and no partial posting.
- **M15-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M15-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M15-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M15-F02 — Cash drops expenses and shift corrections
**Primary actors:** Cashier. **Eligible reviewers:** Shop Manager, Finance.
**Web:** `/cash/cash-movements`. **Mobile:** `/(app)/cash/cash-movements` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- No negative till
- cash expenses link M17/M30
- physical transfer tracked to receiving treasury account
- correction linked to original

**Form and query fields:** `shiftId` (ref, required; reference-picker), `kind` (enum(SAFE_DROP/FLOAT_TOPUP/EXPENSE/DEPOSIT/CORRECTION), required; select), `amount` (money, required; money), `reason` (s, required; text), `proof` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Cashier | Request cash movement |
| edit-draft | DRAFT → DRAFT | Cashier | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Cashier | Check cash availability and evidence |
| approve | REVIEW → AUTHORIZED | Shop Manager, Finance | Authorize exact movement |
| post | AUTHORIZED → POSTED | Cashier | Record handover and accounting |

Action payloads:
- `create`: `shiftId` (ref, required; reference-picker), `kind` (enum(SAFE_DROP/FLOAT_TOPUP/EXPENSE/DEPOSIT/CORRECTION), required; select), `amount` (money, required; money), `reason` (s, required; text), `proof` (attachment, optional; secure-file-upload). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `shiftId` (ref, required; reference-picker), `kind` (enum(SAFE_DROP/FLOAT_TOPUP/EXPENSE/DEPOSIT/CORRECTION), required; select), `amount` (money, required; money), `reason` (s, required; text), `proof` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `post`: `handoverReference` (s, required; text), `proof` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M15-F02-L** `/cash/cash-movements` — UX-LIST-01. Columns: shiftId, kind, amount, status; filters: kind, status
- **M15-F02-D** `/cash/cash-movements/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: shiftId, kind, amount, status; permitted actions: edit-draft, submit, approve, post
- **M15-F02-A** `/cash/cash-movements/:id/actions/:action` — UX-FORM-01. Create: `/cash/cash-movements/new`; action forms: create, edit-draft, submit, approve, post

#### API operations
- `GET /api/v1/cash/cash-movements` — permission `cash-movements:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/cash/cash-movements/{id}` — permission `cash-movements:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/cash/cash-movements` — permission `cash-movements:create`. Payload fields: shiftId, kind, amount, reason, proof
- `POST /api/v1/cash/cash-movements/{id}/actions/edit-draft` — permission `cash-movements:edit-draft`. Payload fields: shiftId, kind, amount, reason, proof
- `POST /api/v1/cash/cash-movements/{id}/actions/submit` — permission `cash-movements:submit`. Payload fields: notes
- `POST /api/v1/cash/cash-movements/{id}/actions/approve` — permission `cash-movements:approve`. Payload fields: reason, evidence
- `POST /api/v1/cash/cash-movements/{id}/actions/post` — permission `cash-movements:post`. Payload fields: handoverReference, proof

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No negative till; cash expenses link M17/M30; physical transfer tracked to receiving treasury account; correction linked to original

#### Acceptance cases (not executed)
- **M15-F02-T01 happy_path** — Given Authorized Cashier with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record handover and accounting; read detail and audit agree, no unrelated state changes.
- **M15-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M15-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No negative till; cash expenses link M17/M30; physical transfer tracked to receiving treasury account; correction linked to original; reject unsafe request with field/problem details and no partial posting.
- **M15-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M15-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M15-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M15-F03 — Tender settlement and discrepancy
**Primary actors:** Finance, Treasury Officer. **Eligible reviewers:** Accountant.
**Web:** `/cash/payment-reconciliation`. **Mobile:** `/(app)/cash/payment-reconciliation` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Never manufacture provider confirmation
- settlement fees separately posted
- duplicate refs detected

**Form and query fields:** `method` (enum(CASH/CARD/MOBILE_MONEY/BANK), required; select), `periodFrom` (date, required; date), `periodTo` (date, required; date), `statement` (attachment, optional; secure-file-upload), `notes` (s, optional; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Finance, Treasury Officer | Collect tender report and verified statement |
| edit-draft | DRAFT → DRAFT | Finance, Treasury Officer | Update only draft fields with optimistic version; record change history; no posting. |
| match | DRAFT → REVIEW | Finance, Treasury Officer | Match external settlements and differences |
| approve | REVIEW → CLOSED | Accountant | Confirm matched lines and open unresolved cases |

Action payloads:
- `create`: `method` (enum(CASH/CARD/MOBILE_MONEY/BANK), required; select), `periodFrom` (date, required; date), `periodTo` (date, required; date), `statement` (attachment, optional; secure-file-upload), `notes` (s, optional; text). Online server authority required.
- `edit-draft`: `method` (enum(CASH/CARD/MOBILE_MONEY/BANK), required; select), `periodFrom` (date, required; date), `periodTo` (date, required; date), `statement` (attachment, optional; secure-file-upload), `notes` (s, optional; text). Online server authority required.
- `match`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M15-F03-L** `/cash/payment-reconciliation` — UX-LIST-01. Columns: method, periodFrom, periodTo, status; filters: method, status
- **M15-F03-D** `/cash/payment-reconciliation/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: method, periodFrom, periodTo, status; permitted actions: edit-draft, match, approve
- **M15-F03-A** `/cash/payment-reconciliation/:id/actions/:action` — UX-FORM-01. Create: `/cash/payment-reconciliation/new`; action forms: create, edit-draft, match, approve

#### API operations
- `GET /api/v1/cash/payment-reconciliation` — permission `payment-reconciliation:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/cash/payment-reconciliation/{id}` — permission `payment-reconciliation:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/cash/payment-reconciliation` — permission `payment-reconciliation:create`. Payload fields: method, periodFrom, periodTo, statement, notes
- `POST /api/v1/cash/payment-reconciliation/{id}/actions/edit-draft` — permission `payment-reconciliation:edit-draft`. Payload fields: method, periodFrom, periodTo, statement, notes
- `POST /api/v1/cash/payment-reconciliation/{id}/actions/match` — permission `payment-reconciliation:match`. Payload fields: notes
- `POST /api/v1/cash/payment-reconciliation/{id}/actions/approve` — permission `payment-reconciliation:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Never manufacture provider confirmation; settlement fees separately posted; duplicate refs detected

#### Acceptance cases (not executed)
- **M15-F03-T01 happy_path** — Given Authorized Finance with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Confirm matched lines and open unresolved cases; read detail and audit agree, no unrelated state changes.
- **M15-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M15-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Never manufacture provider confirmation; settlement fees separately posted; duplicate refs detected; reject unsafe request with field/problem details and no partial posting.
- **M15-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M15-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M15-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M16 — Stock Release & Customer Fulfillment
**Baseline workflow:** Approve/redeem order authorization → scan pick → confirm handover → post exact quantity and COGS; refund/cancel unfulfilled remainder through controlled workflow
**Retained feature requirements:**
- Pick ticket
- policy or order-specific release approval
- staged pickup
- partial fulfillment
- identity/recipient reference
- delivery proof
- uncollected order
- reservation expiry
- release quantities bounded by paid/credit-authorized order

### M16-F01 — Authorized customer stock release
**Primary actors:** Warehouse Clerk, Shop Employee, Cashier. **Eligible reviewers:** Stock Manager, Deputy Stock Manager.
**Web:** `/sales/releases`. **Mobile:** `/(app)/sales/releases` (quota). Strict default offline drafts only; bounded signed allocation mode requires verified policy and successful real-device tests.
**Business rules:**
- Strict mode default: cashier cannot independently remove goods
- policy mode only bounded preapproval
- paid/credit-authorized and fiscal clearance required
- no duplicate handover

**Form and query fields:** `saleId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `lines` (lines(saleLineId:ref!,binId:ref!,qty:qty!,lot:s,serial:s), required; line-editor), `recipient` (s, optional; text), `deliveryProof` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Warehouse Clerk, Shop Employee, Cashier | Prepare pick from valid sale |
| edit-draft | DRAFT → DRAFT | Warehouse Clerk, Shop Employee, Cashier | Update only draft fields with optimistic version; record change history; no posting. |
| authorize | DRAFT → AUTHORIZED | Stock Manager, Deputy Stock Manager | Bind exact manager approval or existing approved policy |
| pick | AUTHORIZED → PICKED | Warehouse Clerk, Shop Employee, Cashier | Scan reserved stock |
| release | PICKED → RELEASED | Warehouse Clerk, Shop Employee, Cashier | Hand over and post stock and COGS once |
| cancel | DRAFT, AUTHORIZED, PICKED → CANCELLED | Warehouse Clerk, Shop Employee, Cashier | Release unconsumed pick authorization |

Action payloads:
- `create`: `saleId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `lines` (lines(saleLineId:ref!,binId:ref!,qty:qty!,lot:s,serial:s), required; line-editor), `recipient` (s, optional; text), `deliveryProof` (attachment, optional; secure-file-upload). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `saleId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `lines` (lines(saleLineId:ref!,binId:ref!,qty:qty!,lot:s,serial:s), required; line-editor), `recipient` (s, optional; text), `deliveryProof` (attachment, optional; secure-file-upload). Online server authority required.
- `authorize`: `approvalPolicyId` (ref, optional; reference-picker), `lines` (lines(saleLineId:ref!,qty:qty!), required; line-editor), `expiresAt` (dt, required; datetime). Independent reviewer required. Online server authority required.
- `pick`: `lines` (lines(saleLineId:ref!,binId:ref!,qty:qty!,lot:s,serial:s), required; line-editor). Online server authority required.
- `release`: `lines` (lines(saleLineId:ref!,qty:qty!), required; line-editor), `recipient` (s, optional; text), `deliveryProof` (attachment, optional; secure-file-upload). Strict default prohibits offline release. Only enabled verified bounded fiscal policy, signed quota, same-device atomic sale/payment/release bundle, sync reconciliation; no offline noncash/credit approval.
- `cancel`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M16-F01-L** `/sales/releases` — UX-LIST-01. Columns: reference, saleId, locationId, status; filters: locationId, status
- **M16-F01-D** `/sales/releases/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, saleId, locationId, status; permitted actions: edit-draft, authorize, pick, release, cancel
- **M16-F01-A** `/sales/releases/:id/actions/:action` — UX-FORM-01. Create: `/sales/releases/new`; action forms: create, edit-draft, authorize, pick, release, cancel

#### API operations
- `GET /api/v1/sales/releases` — permission `releases:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/sales/releases/{id}` — permission `releases:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/sales/releases` — permission `releases:create`. Payload fields: saleId, locationId, lines, recipient, deliveryProof
- `POST /api/v1/sales/releases/{id}/actions/edit-draft` — permission `releases:edit-draft`. Payload fields: saleId, locationId, lines, recipient, deliveryProof
- `POST /api/v1/sales/releases/{id}/actions/authorize` — permission `releases:authorize`. Payload fields: approvalPolicyId, lines, expiresAt
- `POST /api/v1/sales/releases/{id}/actions/pick` — permission `releases:pick`. Payload fields: lines
- `POST /api/v1/sales/releases/{id}/actions/release` — permission `releases:release`. Payload fields: lines, recipient, deliveryProof
- `POST /api/v1/sales/releases/{id}/actions/cancel` — permission `releases:cancel`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Strict mode default: cashier cannot independently remove goods; policy mode only bounded preapproval; paid/credit-authorized and fiscal clearance required; no duplicate handover

#### Acceptance cases (not executed)
- **M16-F01-T01 happy_path** — Given Authorized Warehouse Clerk with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Release unconsumed pick authorization; read detail and audit agree, no unrelated state changes.
- **M16-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M16-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Strict mode default: cashier cannot independently remove goods; policy mode only bounded preapproval; paid/credit-authorized and fiscal clearance required; no duplicate handover; reject unsafe request with field/problem details and no partial posting.
- **M16-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M16-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M16-F01-T-AUTHORIZE maker_checker** — Given Maker also has reviewer role; when Maker attempts authorize directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M16-F02 — Customer delivery and uncollected order
**Primary actors:** Warehouse Clerk, Shop Employee, Shop Manager. **Eligible reviewers:** Stock Manager, Shop Manager.
**Web:** `/sales/deliveries`. **Mobile:** `/(app)/sales/deliveries` (task). Assigned scan/operational tasks; online mutation, disconnected evidence stays pending.
**Business rules:**
- No second COGS posting when already recognized
- ownership and recognition policy explicit
- return goods through inspected return workflow

**Form and query fields:** `releaseId` (ref, required; reference-picker), `recipient` (s, required; text), `contact` (s, optional; text), `address` (s, optional; text), `carrier` (s, optional; text), `scheduledOn` (date, required; date), `proof` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Warehouse Clerk, Shop Employee, Shop Manager | Schedule authorized fulfillment |
| edit-draft | DRAFT → DRAFT | Warehouse Clerk, Shop Employee, Shop Manager | Update only draft fields with optimistic version; record change history; no posting. |
| dispatch | DRAFT → IN_TRANSIT | Warehouse Clerk, Shop Employee, Shop Manager | Record carrier handover |
| confirm | IN_TRANSIT → DELIVERED | Warehouse Clerk, Shop Employee, Shop Manager | Record proof and accounting event if delivery is recognition trigger |
| exception | IN_TRANSIT → EXCEPTION | Warehouse Clerk, Shop Employee, Shop Manager | Record refusal loss or failed delivery |

Action payloads:
- `create`: `releaseId` (ref, required; reference-picker), `recipient` (s, required; text), `contact` (s, optional; text), `address` (s, optional; text), `carrier` (s, optional; text), `scheduledOn` (date, required; date), `proof` (attachment, optional; secure-file-upload). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `releaseId` (ref, required; reference-picker), `recipient` (s, required; text), `contact` (s, optional; text), `address` (s, optional; text), `carrier` (s, optional; text), `scheduledOn` (date, required; date), `proof` (attachment, optional; secure-file-upload). Online server authority required.
- `dispatch`: `notes` (s, optional; text). Online server authority required.
- `confirm`: `proof` (attachment, required; secure-file-upload), `deliveredAt` (dt, required; datetime). Online server authority required.
- `exception`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M16-F02-L** `/sales/deliveries` — UX-LIST-01. Columns: releaseId, recipient, scheduledOn, status; filters: status, scheduledOn
- **M16-F02-D** `/sales/deliveries/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: releaseId, recipient, scheduledOn, status; permitted actions: edit-draft, dispatch, confirm, exception
- **M16-F02-A** `/sales/deliveries/:id/actions/:action` — UX-FORM-01. Create: `/sales/deliveries/new`; action forms: create, edit-draft, dispatch, confirm, exception

#### API operations
- `GET /api/v1/sales/deliveries` — permission `deliveries:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/sales/deliveries/{id}` — permission `deliveries:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/sales/deliveries` — permission `deliveries:create`. Payload fields: releaseId, recipient, contact, address, carrier, scheduledOn, proof
- `POST /api/v1/sales/deliveries/{id}/actions/edit-draft` — permission `deliveries:edit-draft`. Payload fields: releaseId, recipient, contact, address, carrier, scheduledOn, proof
- `POST /api/v1/sales/deliveries/{id}/actions/dispatch` — permission `deliveries:dispatch`. Payload fields: notes
- `POST /api/v1/sales/deliveries/{id}/actions/confirm` — permission `deliveries:confirm`. Payload fields: proof, deliveredAt
- `POST /api/v1/sales/deliveries/{id}/actions/exception` — permission `deliveries:exception`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No second COGS posting when already recognized; ownership and recognition policy explicit; return goods through inspected return workflow

#### Acceptance cases (not executed)
- **M16-F02-T01 happy_path** — Given Authorized Warehouse Clerk with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record refusal loss or failed delivery; read detail and audit agree, no unrelated state changes.
- **M16-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M16-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No second COGS posting when already recognized; ownership and recognition policy explicit; return goods through inspected return workflow; reject unsafe request with field/problem details and no partial posting.
- **M16-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M16-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.

### M16-F03 — Routine release and offline authorization policy
**Primary actors:** Stock Manager. **Eligible reviewers:** Owner, Deputy Stock Manager.
**Web:** `/sales/release-policies`. **Mobile:** `/(app)/sales/release-policies` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Default strict
- no open-ended offline grants
- no direct transfers via policy
- stock manager grant plus owner approval for bounded mode

**Form and query fields:** `locationId` (ref, required; reference-picker), `mode` (enum(STRICT/BOUNDED), required; select), `maxUnits` (qty, optional; decimal), `maxValue` (money, optional; money), `validUntil` (dt, optional; datetime), `reason` (s, required; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Stock Manager | Define limits and eligible roles |
| edit-draft | DRAFT → DRAFT | Stock Manager | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Stock Manager | Validate separation and fiscal policy |
| approve | REVIEW → ACTIVE | Owner, Deputy Stock Manager | Activate effective authorization |
| revoke | ACTIVE → REVOKED | Owner, Stock Manager | Stop new grants |

Action payloads:
- `create`: `locationId` (ref, required; reference-picker), `mode` (enum(STRICT/BOUNDED), required; select), `maxUnits` (qty, optional; decimal), `maxValue` (money, optional; money), `validUntil` (dt, optional; datetime), `reason` (s, required; text). Online server authority required.
- `edit-draft`: `locationId` (ref, required; reference-picker), `mode` (enum(STRICT/BOUNDED), required; select), `maxUnits` (qty, optional; decimal), `maxValue` (money, optional; money), `validUntil` (dt, optional; datetime), `reason` (s, required; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `revoke`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M16-F03-L** `/sales/release-policies` — UX-LIST-01. Columns: locationId, mode, validUntil, status; filters: locationId, status
- **M16-F03-D** `/sales/release-policies/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: locationId, mode, validUntil, status; permitted actions: edit-draft, submit, approve, revoke
- **M16-F03-A** `/sales/release-policies/:id/actions/:action` — UX-FORM-01. Create: `/sales/release-policies/new`; action forms: create, edit-draft, submit, approve, revoke

#### API operations
- `GET /api/v1/sales/release-policies` — permission `release-policies:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/sales/release-policies/{id}` — permission `release-policies:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/sales/release-policies` — permission `release-policies:create`. Payload fields: locationId, mode, maxUnits, maxValue, validUntil, reason
- `POST /api/v1/sales/release-policies/{id}/actions/edit-draft` — permission `release-policies:edit-draft`. Payload fields: locationId, mode, maxUnits, maxValue, validUntil, reason
- `POST /api/v1/sales/release-policies/{id}/actions/submit` — permission `release-policies:submit`. Payload fields: notes
- `POST /api/v1/sales/release-policies/{id}/actions/approve` — permission `release-policies:approve`. Payload fields: reason, evidence
- `POST /api/v1/sales/release-policies/{id}/actions/revoke` — permission `release-policies:revoke`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Default strict; no open-ended offline grants; no direct transfers via policy; stock manager grant plus owner approval for bounded mode

#### Acceptance cases (not executed)
- **M16-F03-T01 happy_path** — Given Authorized Stock Manager with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Stop new grants; read detail and audit agree, no unrelated state changes.
- **M16-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M16-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Default strict; no open-ended offline grants; no direct transfers via policy; stock manager grant plus owner approval for bounded mode; reject unsafe request with field/problem details and no partial posting.
- **M16-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M16-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M16-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M17 — SYSCOHADA Accounting & Tax
**Baseline workflow:** Business command → validate period/tax/account mapping → balanced journal → reconcile → close period with approval → export reports
**Retained feature requirements:**
- Double-entry GL
- SYSCOHADA mapping
- customer/supplier subledgers
- journals
- period locks
- XAF
- tax rules effective dated
- cash/bank
- expenses
- accruals
- landed cost
- COGS
- credit notes
- asset/expense categories
- accountant exports
- fiscal adapter and acknowledgement
- Complete verified revised SYSCOHADA chart of accounts, account hierarchy and versioning; statutory statement mappings; configured normal system or legally applicable minimal cash system
- Accounting journals and sequences, general and auxiliary ledgers, opening balances, manual journal maker/checker, recurring entries, accruals/prepayments, provisions, impairments, FX, VAT, withholding, statutory financial statement notes, closing and retained earnings
- Branch and cost-centre dimensions; internal clearing and consolidated entity reporting; payroll, asset, budget and treasury integration; export mapping for Cameroon DSF

### M17-F01 — Official SYSCOHADA chart and control accounts
**Primary actors:** Accountant. **Eligible reviewers:** Owner, Finance.
**Web:** `/accounting/chart-of-accounts`. **Mobile:** `/(app)/accounting/chart-of-accounts` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Official chart and applicable regime verified by accountant
- no invented production codes
- immutable historical chart version
- control accounts restricted to subledgers

**Form and query fields:** `sourceEdition` (s, required; text), `sourceChecksum` (s, required; text), `effectiveDate` (date, required; date), `chartFile` (attachment, required; secure-file-upload), `regime` (enum(NORMAL/SMT), required; select), `evidence` (attachment, required; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Accountant | Stage official chart import |
| edit-draft | DRAFT → DRAFT | Accountant | Update only draft fields with optimistic version; record change history; no posting. |
| validate | DRAFT → VALIDATED | Accountant | Check hierarchy posting flags and control types |
| submit | VALIDATED → REVIEW | Accountant | Show validation and official-source evidence |
| approve | REVIEW → ACTIVE | Owner, Finance | Activate chart version |

Action payloads:
- `create`: `sourceEdition` (s, required; text), `sourceChecksum` (s, required; text), `effectiveDate` (date, required; date), `chartFile` (attachment, required; secure-file-upload), `regime` (enum(NORMAL/SMT), required; select), `evidence` (attachment, required; secure-file-upload). Online server authority required.
- `edit-draft`: `sourceEdition` (s, required; text), `sourceChecksum` (s, required; text), `effectiveDate` (date, required; date), `chartFile` (attachment, required; secure-file-upload), `regime` (enum(NORMAL/SMT), required; select), `evidence` (attachment, required; secure-file-upload). Online server authority required.
- `validate`: `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M17-F01-L** `/accounting/chart-of-accounts` — UX-LIST-01. Columns: sourceEdition, regime, effectiveDate, status; filters: regime, status
- **M17-F01-D** `/accounting/chart-of-accounts/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: sourceEdition, regime, effectiveDate, status; permitted actions: edit-draft, validate, submit, approve
- **M17-F01-A** `/accounting/chart-of-accounts/:id/actions/:action` — UX-FORM-01. Create: `/accounting/chart-of-accounts/new`; action forms: create, edit-draft, validate, submit, approve

#### API operations
- `GET /api/v1/accounting/chart-of-accounts` — permission `chart-of-accounts:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/accounting/chart-of-accounts/{id}` — permission `chart-of-accounts:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/accounting/chart-of-accounts` — permission `chart-of-accounts:create`. Payload fields: sourceEdition, sourceChecksum, effectiveDate, chartFile, regime, evidence
- `POST /api/v1/accounting/chart-of-accounts/{id}/actions/edit-draft` — permission `chart-of-accounts:edit-draft`. Payload fields: sourceEdition, sourceChecksum, effectiveDate, chartFile, regime, evidence
- `POST /api/v1/accounting/chart-of-accounts/{id}/actions/validate` — permission `chart-of-accounts:validate`. Payload fields: notes
- `POST /api/v1/accounting/chart-of-accounts/{id}/actions/submit` — permission `chart-of-accounts:submit`. Payload fields: notes
- `POST /api/v1/accounting/chart-of-accounts/{id}/actions/approve` — permission `chart-of-accounts:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Official chart and applicable regime verified by accountant; no invented production codes; immutable historical chart version; control accounts restricted to subledgers

#### Acceptance cases (not executed)
- **M17-F01-T01 happy_path** — Given Authorized Accountant with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Activate chart version; read detail and audit agree, no unrelated state changes.
- **M17-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M17-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Official chart and applicable regime verified by accountant; no invented production codes; immutable historical chart version; control accounts restricted to subledgers; reject unsafe request with field/problem details and no partial posting.
- **M17-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M17-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M17-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M17-F02 — Accounting event mapping and tax rule packs
**Primary actors:** Accountant. **Eligible reviewers:** Owner, Finance.
**Web:** `/accounting/posting-rules`. **Mobile:** `/(app)/accounting/posting-rules` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Debit credit balance and account validity
- forbid direct control account bypass
- block posting when mapping missing
- statutory rule source independent verification

**Form and query fields:** `eventType` (s, required; text), `chartVersionId` (ref, required; reference-picker), `effectiveDate` (date, required; date), `debitRules` (json, required; structured-editor), `creditRules` (json, required; structured-editor), `taxRuleVersionId` (ref, optional; reference-picker), `sourceEvidence` (attachment, required; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Accountant | Define balanced accounting and tax mapping |
| edit-draft | DRAFT → DRAFT | Accountant | Update only draft fields with optimistic version; record change history; no posting. |
| validate | DRAFT → VALIDATED | Accountant | Run sample postings and fiscal rounding |
| submit | VALIDATED → REVIEW | Accountant | Review exception and statement mappings |
| approve | REVIEW → ACTIVE | Owner, Finance | Activate effective version |

Action payloads:
- `create`: `eventType` (s, required; text), `chartVersionId` (ref, required; reference-picker), `effectiveDate` (date, required; date), `debitRules` (json, required; structured-editor), `creditRules` (json, required; structured-editor), `taxRuleVersionId` (ref, optional; reference-picker), `sourceEvidence` (attachment, required; secure-file-upload). Online server authority required.
- `edit-draft`: `eventType` (s, required; text), `chartVersionId` (ref, required; reference-picker), `effectiveDate` (date, required; date), `debitRules` (json, required; structured-editor), `creditRules` (json, required; structured-editor), `taxRuleVersionId` (ref, optional; reference-picker), `sourceEvidence` (attachment, required; secure-file-upload). Online server authority required.
- `validate`: `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M17-F02-L** `/accounting/posting-rules` — UX-LIST-01. Columns: eventType, chartVersionId, effectiveDate, status; filters: eventType, status
- **M17-F02-D** `/accounting/posting-rules/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: eventType, chartVersionId, effectiveDate, status; permitted actions: edit-draft, validate, submit, approve
- **M17-F02-A** `/accounting/posting-rules/:id/actions/:action` — UX-FORM-01. Create: `/accounting/posting-rules/new`; action forms: create, edit-draft, validate, submit, approve

#### API operations
- `GET /api/v1/accounting/posting-rules` — permission `posting-rules:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/accounting/posting-rules/{id}` — permission `posting-rules:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/accounting/posting-rules` — permission `posting-rules:create`. Payload fields: eventType, chartVersionId, effectiveDate, debitRules, creditRules, taxRuleVersionId, sourceEvidence
- `POST /api/v1/accounting/posting-rules/{id}/actions/edit-draft` — permission `posting-rules:edit-draft`. Payload fields: eventType, chartVersionId, effectiveDate, debitRules, creditRules, taxRuleVersionId, sourceEvidence
- `POST /api/v1/accounting/posting-rules/{id}/actions/validate` — permission `posting-rules:validate`. Payload fields: notes
- `POST /api/v1/accounting/posting-rules/{id}/actions/submit` — permission `posting-rules:submit`. Payload fields: notes
- `POST /api/v1/accounting/posting-rules/{id}/actions/approve` — permission `posting-rules:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Debit credit balance and account validity; forbid direct control account bypass; block posting when mapping missing; statutory rule source independent verification

#### Acceptance cases (not executed)
- **M17-F02-T01 happy_path** — Given Authorized Accountant with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Activate effective version; read detail and audit agree, no unrelated state changes.
- **M17-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M17-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Debit credit balance and account validity; forbid direct control account bypass; block posting when mapping missing; statutory rule source independent verification; reject unsafe request with field/problem details and no partial posting.
- **M17-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M17-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M17-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M17-F03 — Manual journals and reversing entries
**Primary actors:** Accountant, Finance. **Eligible reviewers:** Accountant, Owner.
**Web:** `/accounting/journals`. **Mobile:** `/(app)/accounting/journals` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Exact debit=credit
- one side per line
- control accounts through authorized source event
- no mutation or deletion of posted lines
- locked period rejected

**Form and query fields:** `journalCode` (s, required; text), `branchId` (ref, required; reference-picker), `postingDate` (date, required; date), `description` (s, required; text), `lines` (lines(accountId:ref!,debit:money,credit:money,costCentreId:ref,reference:s), required; line-editor), `evidence` (attachment, optional; secure-file-upload), `reversalOfId` (ref, optional; reference-picker)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Accountant, Finance | Enter journal |
| edit-draft | DRAFT → DRAFT | Accountant, Finance | Update only draft fields with optimistic version; record change history; no posting. |
| validate | DRAFT → VALIDATED | Accountant, Finance | Check totals open period account mapping |
| submit | VALIDATED → REVIEW | Accountant, Finance | Route to independent accountant |
| approve | REVIEW → POSTED | Accountant, Owner | Post immutable balanced journal |
| request-reversal | POSTED → REVERSAL_REVIEW | Accountant, Finance | Create separate correcting journal request |

Action payloads:
- `create`: `journalCode` (s, required; text), `branchId` (ref, required; reference-picker), `postingDate` (date, required; date), `description` (s, required; text), `lines` (lines(accountId:ref!,debit:money,credit:money,costCentreId:ref,reference:s), required; line-editor), `evidence` (attachment, optional; secure-file-upload), `reversalOfId` (ref, optional; reference-picker). Online server authority required.
- `edit-draft`: `journalCode` (s, required; text), `branchId` (ref, required; reference-picker), `postingDate` (date, required; date), `description` (s, required; text), `lines` (lines(accountId:ref!,debit:money,credit:money,costCentreId:ref,reference:s), required; line-editor), `evidence` (attachment, optional; secure-file-upload), `reversalOfId` (ref, optional; reference-picker). Online server authority required.
- `validate`: `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `request-reversal`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M17-F03-L** `/accounting/journals` — UX-LIST-01. Columns: reference, journalCode, postingDate, branchId, debitTotal, status; filters: branchId, journalCode, postingDate, status
- **M17-F03-D** `/accounting/journals/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, journalCode, postingDate, status; permitted actions: edit-draft, validate, submit, approve, request-reversal
- **M17-F03-A** `/accounting/journals/:id/actions/:action` — UX-FORM-01. Create: `/accounting/journals/new`; action forms: create, edit-draft, validate, submit, approve, request-reversal

#### API operations
- `GET /api/v1/accounting/journals` — permission `journals:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/accounting/journals/{id}` — permission `journals:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/accounting/journals` — permission `journals:create`. Payload fields: journalCode, branchId, postingDate, description, lines, evidence, reversalOfId
- `POST /api/v1/accounting/journals/{id}/actions/edit-draft` — permission `journals:edit-draft`. Payload fields: journalCode, branchId, postingDate, description, lines, evidence, reversalOfId
- `POST /api/v1/accounting/journals/{id}/actions/validate` — permission `journals:validate`. Payload fields: notes
- `POST /api/v1/accounting/journals/{id}/actions/submit` — permission `journals:submit`. Payload fields: notes
- `POST /api/v1/accounting/journals/{id}/actions/approve` — permission `journals:approve`. Payload fields: reason, evidence
- `POST /api/v1/accounting/journals/{id}/actions/request-reversal` — permission `journals:request-reversal`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Exact debit=credit; one side per line; control accounts through authorized source event; no mutation or deletion of posted lines; locked period rejected

#### Acceptance cases (not executed)
- **M17-F03-T01 happy_path** — Given Authorized Accountant with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Create separate correcting journal request; read detail and audit agree, no unrelated state changes.
- **M17-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M17-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Exact debit=credit; one side per line; control accounts through authorized source event; no mutation or deletion of posted lines; locked period rejected; reject unsafe request with field/problem details and no partial posting.
- **M17-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M17-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M17-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M17-F04 — Operating expenses accruals and prepayments
**Primary actors:** Finance, Branch Manager, Accountant. **Eligible reviewers:** Accountant, Owner.
**Web:** `/accounting/expenses`. **Mobile:** `/(app)/accounting/expenses` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- Payment separately authorized M31
- no duplicate supplier invoice
- recurring accrual reversal scheduled
- no direct cash adjustment

**Form and query fields:** `branchId` (ref, required; reference-picker), `costCentreId` (ref, required; reference-picker), `categoryId` (ref, required; reference-picker), `amount` (money, required; money), `taxCode` (ref, optional; reference-picker), `incurredOn` (date, required; date), `supplierId` (ref, optional; reference-picker), `kind` (enum(EXPENSE/ACCRUAL/PREPAYMENT/PROVISION), required; select), `evidence` (attachment, required; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Finance, Branch Manager, Accountant | Capture obligation and support |
| edit-draft | DRAFT → DRAFT | Finance, Branch Manager, Accountant | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Finance, Branch Manager, Accountant | Check budget tax and recognition period |
| approve | REVIEW → POSTED | Accountant, Owner | Post expense or asset/liability and schedule where needed |

Action payloads:
- `create`: `branchId` (ref, required; reference-picker), `costCentreId` (ref, required; reference-picker), `categoryId` (ref, required; reference-picker), `amount` (money, required; money), `taxCode` (ref, optional; reference-picker), `incurredOn` (date, required; date), `supplierId` (ref, optional; reference-picker), `kind` (enum(EXPENSE/ACCRUAL/PREPAYMENT/PROVISION), required; select), `evidence` (attachment, required; secure-file-upload). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `branchId` (ref, required; reference-picker), `costCentreId` (ref, required; reference-picker), `categoryId` (ref, required; reference-picker), `amount` (money, required; money), `taxCode` (ref, optional; reference-picker), `incurredOn` (date, required; date), `supplierId` (ref, optional; reference-picker), `kind` (enum(EXPENSE/ACCRUAL/PREPAYMENT/PROVISION), required; select), `evidence` (attachment, required; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M17-F04-L** `/accounting/expenses` — UX-LIST-01. Columns: reference, branchId, categoryId, amount, status; filters: branchId, kind, status
- **M17-F04-D** `/accounting/expenses/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, branchId, categoryId, status; permitted actions: edit-draft, submit, approve
- **M17-F04-A** `/accounting/expenses/:id/actions/:action` — UX-FORM-01. Create: `/accounting/expenses/new`; action forms: create, edit-draft, submit, approve

#### API operations
- `GET /api/v1/accounting/expenses` — permission `expenses:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/accounting/expenses/{id}` — permission `expenses:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/accounting/expenses` — permission `expenses:create`. Payload fields: branchId, costCentreId, categoryId, amount, taxCode, incurredOn, supplierId, kind, evidence
- `POST /api/v1/accounting/expenses/{id}/actions/edit-draft` — permission `expenses:edit-draft`. Payload fields: branchId, costCentreId, categoryId, amount, taxCode, incurredOn, supplierId, kind, evidence
- `POST /api/v1/accounting/expenses/{id}/actions/submit` — permission `expenses:submit`. Payload fields: notes
- `POST /api/v1/accounting/expenses/{id}/actions/approve` — permission `expenses:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Payment separately authorized M31; no duplicate supplier invoice; recurring accrual reversal scheduled; no direct cash adjustment

#### Acceptance cases (not executed)
- **M17-F04-T01 happy_path** — Given Authorized Finance with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Post expense or asset/liability and schedule where needed; read detail and audit agree, no unrelated state changes.
- **M17-F04-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M17-F04-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Payment separately authorized M31; no duplicate supplier invoice; recurring accrual reversal scheduled; no direct cash adjustment; reject unsafe request with field/problem details and no partial posting.
- **M17-F04-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M17-F04-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M17-F04-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M17-F05 — Monthly close annual close and reopening
**Primary actors:** Accountant. **Eligible reviewers:** Owner, Finance.
**Web:** `/accounting/financial-periods`. **Mobile:** `/(app)/accounting/financial-periods` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Reject unresolved critical reconciliation
- no backdated silent posting
- reopening dual approval and statement version increment
- retain audit

**Form and query fields:** `fiscalYear` (int, required; integer), `periodStart` (date, required; date), `periodEnd` (date, required; date), `closeType` (enum(MONTH/YEAR), required; select), `checklist` (json, required; structured-editor), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → OPEN | Accountant | Create nonoverlapping period |
| review | OPEN → SOFT_CLOSED | Accountant | Reconcile subledgers stock payroll tax and bank |
| submit | SOFT_CLOSED → REVIEW | Accountant | Collect financial statements and signoffs |
| approve | REVIEW → LOCKED | Owner, Finance | Lock period and carry forward annual balances once |
| request-reopen | LOCKED → REOPEN_REVIEW | Accountant | Record reason and affected statements |
| reopen | REOPEN_REVIEW → OPEN | Owner, Finance | Allow only approved controlled correction |

Action payloads:
- `create`: `fiscalYear` (int, required; integer), `periodStart` (date, required; date), `periodEnd` (date, required; date), `closeType` (enum(MONTH/YEAR), required; select), `checklist` (json, required; structured-editor), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `review`: `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `request-reopen`: `reason` (s, required; text), `evidence` (attachment, required; secure-file-upload). Online server authority required.
- `reopen`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M17-F05-L** `/accounting/financial-periods` — UX-LIST-01. Columns: fiscalYear, periodStart, periodEnd, closeType, status; filters: fiscalYear, status
- **M17-F05-D** `/accounting/financial-periods/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: fiscalYear, periodStart, periodEnd, status; permitted actions: review, submit, approve, request-reopen, reopen
- **M17-F05-A** `/accounting/financial-periods/:id/actions/:action` — UX-FORM-01. Create: `/accounting/financial-periods/new`; action forms: create, review, submit, approve, request-reopen, reopen

#### API operations
- `GET /api/v1/accounting/financial-periods` — permission `financial-periods:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/accounting/financial-periods/{id}` — permission `financial-periods:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/accounting/financial-periods` — permission `financial-periods:create`. Payload fields: fiscalYear, periodStart, periodEnd, closeType, checklist, evidence
- `POST /api/v1/accounting/financial-periods/{id}/actions/review` — permission `financial-periods:review`. Payload fields: notes
- `POST /api/v1/accounting/financial-periods/{id}/actions/submit` — permission `financial-periods:submit`. Payload fields: notes
- `POST /api/v1/accounting/financial-periods/{id}/actions/approve` — permission `financial-periods:approve`. Payload fields: reason, evidence
- `POST /api/v1/accounting/financial-periods/{id}/actions/request-reopen` — permission `financial-periods:request-reopen`. Payload fields: reason, evidence
- `POST /api/v1/accounting/financial-periods/{id}/actions/reopen` — permission `financial-periods:reopen`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Reject unresolved critical reconciliation; no backdated silent posting; reopening dual approval and statement version increment; retain audit

#### Acceptance cases (not executed)
- **M17-F05-T01 happy_path** — Given Authorized Accountant with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Allow only approved controlled correction; read detail and audit agree, no unrelated state changes.
- **M17-F05-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M17-F05-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Reject unresolved critical reconciliation; no backdated silent posting; reopening dual approval and statement version increment; retain audit; reject unsafe request with field/problem details and no partial posting.
- **M17-F05-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M17-F05-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M17-F05-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M17-F05-T-REOPEN maker_checker** — Given Maker also has reviewer role; when Maker attempts reopen directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M17-F06 — VAT withholding fiscal invoices and DSF preparation
**Primary actors:** Accountant, Finance. **Eligible reviewers:** Accountant, Owner.
**Web:** `/accounting/tax-filings`. **Mobile:** `/(app)/accounting/tax-filings` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No fabricated DGI acknowledgement
- distinguish prepared vs filed
- missing verified form/rule blocks production filing
- corrective filing version linked

**Form and query fields:** `periodId` (ref, required; reference-picker), `filingType` (enum(VAT/WITHHOLDING/DSF/OTHER), required; select), `rulePackId` (ref, required; reference-picker), `formEdition` (s, required; text), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Accountant, Finance | Calculate from posted tax lines and official mapping |
| edit-draft | DRAFT → DRAFT | Accountant, Finance | Update only draft fields with optimistic version; record change history; no posting. |
| validate | DRAFT → VALIDATED | Accountant, Finance | Reconcile return to GL and exceptions |
| submit | VALIDATED → REVIEW | Accountant, Finance | Independent tax review |
| approve | REVIEW → APPROVED | Accountant, Owner | Freeze filing package |
| record-filing | APPROVED → FILED | Accountant, Owner | Capture verified acknowledgement and payment obligation |

Action payloads:
- `create`: `periodId` (ref, required; reference-picker), `filingType` (enum(VAT/WITHHOLDING/DSF/OTHER), required; select), `rulePackId` (ref, required; reference-picker), `formEdition` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `edit-draft`: `periodId` (ref, required; reference-picker), `filingType` (enum(VAT/WITHHOLDING/DSF/OTHER), required; select), `rulePackId` (ref, required; reference-picker), `formEdition` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `validate`: `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `record-filing`: `authorityReference` (s, required; text), `filedAt` (dt, required; datetime), `evidence` (attachment, required; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M17-F06-L** `/accounting/tax-filings` — UX-LIST-01. Columns: periodId, filingType, formEdition, status; filters: filingType, status
- **M17-F06-D** `/accounting/tax-filings/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: periodId, filingType, formEdition, status; permitted actions: edit-draft, validate, submit, approve, record-filing
- **M17-F06-A** `/accounting/tax-filings/:id/actions/:action` — UX-FORM-01. Create: `/accounting/tax-filings/new`; action forms: create, edit-draft, validate, submit, approve, record-filing

#### API operations
- `GET /api/v1/accounting/tax-filings` — permission `tax-filings:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/accounting/tax-filings/{id}` — permission `tax-filings:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/accounting/tax-filings` — permission `tax-filings:create`. Payload fields: periodId, filingType, rulePackId, formEdition, evidence
- `POST /api/v1/accounting/tax-filings/{id}/actions/edit-draft` — permission `tax-filings:edit-draft`. Payload fields: periodId, filingType, rulePackId, formEdition, evidence
- `POST /api/v1/accounting/tax-filings/{id}/actions/validate` — permission `tax-filings:validate`. Payload fields: notes
- `POST /api/v1/accounting/tax-filings/{id}/actions/submit` — permission `tax-filings:submit`. Payload fields: notes
- `POST /api/v1/accounting/tax-filings/{id}/actions/approve` — permission `tax-filings:approve`. Payload fields: reason, evidence
- `POST /api/v1/accounting/tax-filings/{id}/actions/record-filing` — permission `tax-filings:record-filing`. Payload fields: authorityReference, filedAt, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No fabricated DGI acknowledgement; distinguish prepared vs filed; missing verified form/rule blocks production filing; corrective filing version linked

#### Acceptance cases (not executed)
- **M17-F06-T01 happy_path** — Given Authorized Accountant with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Capture verified acknowledgement and payment obligation; read detail and audit agree, no unrelated state changes.
- **M17-F06-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M17-F06-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No fabricated DGI acknowledgement; distinguish prepared vs filed; missing verified form/rule blocks production filing; corrective filing version linked; reject unsafe request with field/problem details and no partial posting.
- **M17-F06-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M17-F06-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M17-F06-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M17-F06-T-RECORD-FILING maker_checker** — Given Maker also has reviewer role; when Maker attempts record-filing directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M17-F07 — Ledger trial balance and statutory statements
**Primary actors:** Accountant, Finance, Owner, Auditor, Branch Manager. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/accounting/financial-reports`. **Mobile:** `/(app)/accounting/financial-reports` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Statutory statements entity-wide unless clearly internal
- branch reports not separate legal consolidation
- cash flow and notes require verified mapping
- report posted data only

**Form and query fields:** `periodId` (ref, required; reference-picker), `branchId` (ref, optional; reference-picker), `costCentreId` (ref, optional; reference-picker), `reportType` (enum(JOURNAL/GENERAL_LEDGER/TRIAL_BALANCE/BALANCE_SHEET/INCOME_STATEMENT/CASH_FLOW/NOTES/AR/AP/INVENTORY/DSF), required; select), `asOf` (dt, optional; datetime)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| query | ANY_AUTHORIZED → VIEW | Accountant, Finance, Owner, Auditor, Branch Manager | Generate reconciled report with scope cutoff and mapping version |

Action payloads:
- `query`: `periodId` (ref, required; reference-picker), `branchId` (ref, optional; reference-picker), `costCentreId` (ref, optional; reference-picker), `reportType` (enum(JOURNAL/GENERAL_LEDGER/TRIAL_BALANCE/BALANCE_SHEET/INCOME_STATEMENT/CASH_FLOW/NOTES/AR/AP/INVENTORY/DSF), required; select), `asOf` (dt, optional; datetime). Online server authority required.

#### Screens and layout
- **M17-F07-L** `/accounting/financial-reports` — UX-LIST-01. Columns: accountCode, accountName, opening, debit, credit, closing; filters: periodId, branchId, reportType
- **M17-F07-D** `/accounting/financial-reports/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: accountCode, accountName, opening; permitted actions: 

#### API operations
- `GET /api/v1/accounting/financial-reports` — permission `financial-reports:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/accounting/financial-reports/{id}` — permission `financial-reports:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness

#### Data ownership and validation
Read projection from owning domain; no independent balance or transaction table
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Statutory statements entity-wide unless clearly internal; branch reports not separate legal consolidation; cash flow and notes require verified mapping; report posted data only

#### Acceptance cases (not executed)
- **M17-F07-T01 happy_path** — Given Authorized Accountant with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Generate reconciled report with scope cutoff and mapping version; read detail and audit agree, no unrelated state changes.
- **M17-F07-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M17-F07-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Statutory statements entity-wide unless clearly internal; branch reports not separate legal consolidation; cash flow and notes require verified mapping; report posted data only; reject unsafe request with field/problem details and no partial posting.
- **M17-F07-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.

## M18 — Supplier Invoices & Payables
**Baseline workflow:** Record invoice → match PO and GRN → resolve variance → approve payable → authorize payment → reconcile bank
**Retained feature requirements:**
- Supplier invoice registration
- duplicate invoice detection
- 2/3-way matching
- price/quantity tolerance
- prepayments
- credit notes
- due dates
- payment approvals
- supplier statement
- withholding configuration

### M18-F01 — Invoice registration and three-way matching
**Primary actors:** Buyer, Finance. **Eligible reviewers:** Accountant, Finance.
**Web:** `/accounting/supplier-invoices`. **Mobile:** `/(app)/accounting/supplier-invoices` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Unique supplier invoice normalization
- quantity/price discrepancy independent approval
- tax and FX snapshots
- no double inventory recognition

**Form and query fields:** `supplierId` (ref, required; reference-picker), `supplierInvoiceNo` (s, required; text), `invoiceDate` (date, required; date), `currency` (s, required; text), `fxRate` (rate, optional; decimal), `receiptIds` (ref[], optional; multi-reference-picker), `lines` (lines(partId:ref,qty:qty,amount:money!,taxCode:ref!), required; line-editor), `dueDate` (date, required; date), `evidence` (attachment, required; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Buyer, Finance | Register supplier document |
| edit-draft | DRAFT → DRAFT | Buyer, Finance | Update only draft fields with optimistic version; record change history; no posting. |
| match | DRAFT → MATCHED | Buyer, Finance | Compare PO receipt invoice and tolerance |
| submit | MATCHED → REVIEW | Buyer, Finance | Resolve mismatches and prepayments |
| approve | REVIEW → POSTED | Accountant, Finance | Post supplier payable and clear receipt accrual |

Action payloads:
- `create`: `supplierId` (ref, required; reference-picker), `supplierInvoiceNo` (s, required; text), `invoiceDate` (date, required; date), `currency` (s, required; text), `fxRate` (rate, optional; decimal), `receiptIds` (ref[], optional; multi-reference-picker), `lines` (lines(partId:ref,qty:qty,amount:money!,taxCode:ref!), required; line-editor), `dueDate` (date, required; date), `evidence` (attachment, required; secure-file-upload). Online server authority required.
- `edit-draft`: `supplierId` (ref, required; reference-picker), `supplierInvoiceNo` (s, required; text), `invoiceDate` (date, required; date), `currency` (s, required; text), `fxRate` (rate, optional; decimal), `receiptIds` (ref[], optional; multi-reference-picker), `lines` (lines(partId:ref,qty:qty,amount:money!,taxCode:ref!), required; line-editor), `dueDate` (date, required; date), `evidence` (attachment, required; secure-file-upload). Online server authority required.
- `match`: `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M18-F01-L** `/accounting/supplier-invoices` — UX-LIST-01. Columns: supplierInvoiceNo, supplierId, dueDate, amount, status; filters: supplierId, status, dueDate
- **M18-F01-D** `/accounting/supplier-invoices/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: supplierInvoiceNo, supplierId, dueDate, status; permitted actions: edit-draft, match, submit, approve
- **M18-F01-A** `/accounting/supplier-invoices/:id/actions/:action` — UX-FORM-01. Create: `/accounting/supplier-invoices/new`; action forms: create, edit-draft, match, submit, approve

#### API operations
- `GET /api/v1/accounting/supplier-invoices` — permission `supplier-invoices:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/accounting/supplier-invoices/{id}` — permission `supplier-invoices:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/accounting/supplier-invoices` — permission `supplier-invoices:create`. Payload fields: supplierId, supplierInvoiceNo, invoiceDate, currency, fxRate, receiptIds, lines, dueDate, evidence
- `POST /api/v1/accounting/supplier-invoices/{id}/actions/edit-draft` — permission `supplier-invoices:edit-draft`. Payload fields: supplierId, supplierInvoiceNo, invoiceDate, currency, fxRate, receiptIds, lines, dueDate, evidence
- `POST /api/v1/accounting/supplier-invoices/{id}/actions/match` — permission `supplier-invoices:match`. Payload fields: notes
- `POST /api/v1/accounting/supplier-invoices/{id}/actions/submit` — permission `supplier-invoices:submit`. Payload fields: notes
- `POST /api/v1/accounting/supplier-invoices/{id}/actions/approve` — permission `supplier-invoices:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Unique supplier invoice normalization; quantity/price discrepancy independent approval; tax and FX snapshots; no double inventory recognition

#### Acceptance cases (not executed)
- **M18-F01-T01 happy_path** — Given Authorized Buyer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Post supplier payable and clear receipt accrual; read detail and audit agree, no unrelated state changes.
- **M18-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M18-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Unique supplier invoice normalization; quantity/price discrepancy independent approval; tax and FX snapshots; no double inventory recognition; reject unsafe request with field/problem details and no partial posting.
- **M18-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M18-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M18-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M18-F02 — Supplier credit notes prepayments and offsets
**Primary actors:** Finance, Buyer. **Eligible reviewers:** Accountant.
**Web:** `/accounting/supplier-credits`. **Mobile:** `/(app)/accounting/supplier-credits` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Credit note distinct from supplier payment
- no over-allocation
- duplicate supplier credit reference blocked

**Form and query fields:** `supplierId` (ref, required; reference-picker), `invoiceId` (ref, optional; reference-picker), `returnId` (ref, optional; reference-picker), `kind` (enum(CREDIT_NOTE/PREPAYMENT/OFFSET), required; select), `amount` (money, required; money), `externalRef` (s, required; text), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Finance, Buyer | Capture source and balance |
| edit-draft | DRAFT → DRAFT | Finance, Buyer | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Finance, Buyer | Reconcile return invoice or verified prepayment |
| approve | REVIEW → POSTED | Accountant | Post credit or allocation under approved mapping |

Action payloads:
- `create`: `supplierId` (ref, required; reference-picker), `invoiceId` (ref, optional; reference-picker), `returnId` (ref, optional; reference-picker), `kind` (enum(CREDIT_NOTE/PREPAYMENT/OFFSET), required; select), `amount` (money, required; money), `externalRef` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `edit-draft`: `supplierId` (ref, required; reference-picker), `invoiceId` (ref, optional; reference-picker), `returnId` (ref, optional; reference-picker), `kind` (enum(CREDIT_NOTE/PREPAYMENT/OFFSET), required; select), `amount` (money, required; money), `externalRef` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M18-F02-L** `/accounting/supplier-credits` — UX-LIST-01. Columns: supplierId, invoiceId, kind, amount, status; filters: supplierId, kind, status
- **M18-F02-D** `/accounting/supplier-credits/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: supplierId, invoiceId, kind, status; permitted actions: edit-draft, submit, approve
- **M18-F02-A** `/accounting/supplier-credits/:id/actions/:action` — UX-FORM-01. Create: `/accounting/supplier-credits/new`; action forms: create, edit-draft, submit, approve

#### API operations
- `GET /api/v1/accounting/supplier-credits` — permission `supplier-credits:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/accounting/supplier-credits/{id}` — permission `supplier-credits:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/accounting/supplier-credits` — permission `supplier-credits:create`. Payload fields: supplierId, invoiceId, returnId, kind, amount, externalRef, evidence
- `POST /api/v1/accounting/supplier-credits/{id}/actions/edit-draft` — permission `supplier-credits:edit-draft`. Payload fields: supplierId, invoiceId, returnId, kind, amount, externalRef, evidence
- `POST /api/v1/accounting/supplier-credits/{id}/actions/submit` — permission `supplier-credits:submit`. Payload fields: notes
- `POST /api/v1/accounting/supplier-credits/{id}/actions/approve` — permission `supplier-credits:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Credit note distinct from supplier payment; no over-allocation; duplicate supplier credit reference blocked

#### Acceptance cases (not executed)
- **M18-F02-T01 happy_path** — Given Authorized Finance with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Post credit or allocation under approved mapping; read detail and audit agree, no unrelated state changes.
- **M18-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M18-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Credit note distinct from supplier payment; no over-allocation; duplicate supplier credit reference blocked; reject unsafe request with field/problem details and no partial posting.
- **M18-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M18-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M18-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M18-F03 — Supplier statements aging and payment proposals
**Primary actors:** Finance, Treasury Officer, Accountant, Owner. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/accounting/payables`. **Mobile:** `/(app)/accounting/payables` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Open balances use posted documents and settled allocations
- no pay-now bypass
- withholding and FX shown separately

**Form and query fields:** `supplierId` (ref, optional; reference-picker), `branchId` (ref, optional; reference-picker), `asOf` (date, required; date), `dueBefore` (date, optional; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| query | ANY_AUTHORIZED → VIEW | Finance, Treasury Officer, Accountant, Owner | List outstanding items aging and reconciliation; propose payment via M31 |

Action payloads:
- `query`: `supplierId` (ref, optional; reference-picker), `branchId` (ref, optional; reference-picker), `asOf` (date, required; date), `dueBefore` (date, optional; date). Online server authority required.

#### Screens and layout
- **M18-F03-L** `/accounting/payables` — UX-LIST-01. Columns: supplierId, invoiceRef, dueDate, originalAmount, openAmount, agingBucket; filters: supplierId, branchId, dueBefore
- **M18-F03-D** `/accounting/payables/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: supplierId, invoiceRef, dueDate; permitted actions: 

#### API operations
- `GET /api/v1/accounting/payables` — permission `payables:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/accounting/payables/{id}` — permission `payables:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness

#### Data ownership and validation
Read projection from owning domain; no independent balance or transaction table
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Open balances use posted documents and settled allocations; no pay-now bypass; withholding and FX shown separately

#### Acceptance cases (not executed)
- **M18-F03-T01 happy_path** — Given Authorized Finance with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then List outstanding items aging and reconciliation; propose payment via M31; read detail and audit agree, no unrelated state changes.
- **M18-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M18-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Open balances use posted documents and settled allocations; no pay-now bypass; withholding and FX shown separately; reject unsafe request with field/problem details and no partial posting.
- **M18-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.

## M19 — Replenishment & Stock Planning
**Baseline workflow:** Review suggestion → compare available network stock → create transfer or requisition → approval; no automatic release
**Retained feature requirements:**
- Location min/max
- safety stock
- lead time
- ABC/XYZ
- historical demand
- dead-stock detection
- suggested transfers before purchasing
- supplier order suggestions
- demand exceptions

### M19-F01 — Min-max safety stock and sourcing policy
**Primary actors:** Stock Manager, Buyer. **Eligible reviewers:** Owner, Stock Manager.
**Web:** `/inventory/reorder-policies`. **Mobile:** `/(app)/inventory/reorder-policies` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- min <= max
- positive reorder multiple
- no automatic transfer or PO
- version and source

**Form and query fields:** `partId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `minQty` (qty0, required; decimal), `maxQty` (qty, required; decimal), `safetyStock` (qty0, required; decimal), `leadDays` (int, required; integer), `preferredSupplierId` (ref, optional; reference-picker), `reorderMultiple` (qty, optional; decimal)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Stock Manager, Buyer | Set stock planning parameters |
| edit-draft | DRAFT → DRAFT | Stock Manager, Buyer | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Stock Manager, Buyer | Check demand and lead time |
| approve | REVIEW → ACTIVE | Owner, Stock Manager | Activate effective parameters |

Action payloads:
- `create`: `partId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `minQty` (qty0, required; decimal), `maxQty` (qty, required; decimal), `safetyStock` (qty0, required; decimal), `leadDays` (int, required; integer), `preferredSupplierId` (ref, optional; reference-picker), `reorderMultiple` (qty, optional; decimal). Online server authority required.
- `edit-draft`: `partId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `minQty` (qty0, required; decimal), `maxQty` (qty, required; decimal), `safetyStock` (qty0, required; decimal), `leadDays` (int, required; integer), `preferredSupplierId` (ref, optional; reference-picker), `reorderMultiple` (qty, optional; decimal). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M19-F01-L** `/inventory/reorder-policies` — UX-LIST-01. Columns: partId, locationId, minQty, maxQty, status; filters: locationId, status
- **M19-F01-D** `/inventory/reorder-policies/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: partId, locationId, minQty, status; permitted actions: edit-draft, submit, approve
- **M19-F01-A** `/inventory/reorder-policies/:id/actions/:action` — UX-FORM-01. Create: `/inventory/reorder-policies/new`; action forms: create, edit-draft, submit, approve

#### API operations
- `GET /api/v1/inventory/reorder-policies` — permission `reorder-policies:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/inventory/reorder-policies/{id}` — permission `reorder-policies:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/inventory/reorder-policies` — permission `reorder-policies:create`. Payload fields: partId, locationId, minQty, maxQty, safetyStock, leadDays, preferredSupplierId, reorderMultiple
- `POST /api/v1/inventory/reorder-policies/{id}/actions/edit-draft` — permission `reorder-policies:edit-draft`. Payload fields: partId, locationId, minQty, maxQty, safetyStock, leadDays, preferredSupplierId, reorderMultiple
- `POST /api/v1/inventory/reorder-policies/{id}/actions/submit` — permission `reorder-policies:submit`. Payload fields: notes
- `POST /api/v1/inventory/reorder-policies/{id}/actions/approve` — permission `reorder-policies:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- min <= max; positive reorder multiple; no automatic transfer or PO; version and source

#### Acceptance cases (not executed)
- **M19-F01-T01 happy_path** — Given Authorized Stock Manager with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Activate effective parameters; read detail and audit agree, no unrelated state changes.
- **M19-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M19-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then min <= max; positive reorder multiple; no automatic transfer or PO; version and source; reject unsafe request with field/problem details and no partial posting.
- **M19-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M19-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M19-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M19-F02 — Demand planning and suggested replenishment
**Primary actors:** Stock Manager, Buyer. **Eligible reviewers:** Stock Manager, Owner.
**Web:** `/inventory/replenishment-plans`. **Mobile:** `/(app)/inventory/replenishment-plans` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Suggestions cannot post stock or bypass approvals
- exclude stale availability
- demand net of returns and exceptional events
- prevent duplicate proposals

**Form and query fields:** `branchId` (ref, optional; reference-picker), `locationId` (ref, required; reference-picker), `horizonDays` (int, required; integer), `fromDate` (date, required; date), `method` (enum(MIN_MAX/HISTORICAL_DEMAND), required; select), `notes` (s, optional; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Stock Manager, Buyer | Select planning horizon |
| edit-draft | DRAFT → DRAFT | Stock Manager, Buyer | Update only draft fields with optimistic version; record change history; no posting. |
| calculate | DRAFT → CALCULATED | Stock Manager, Buyer | Use available stock open commitments demand and lead time |
| submit | CALCULATED → REVIEW | Stock Manager, Buyer | Review transfer-first suggestions and exceptions |
| approve | REVIEW → APPROVED | Stock Manager, Owner | Generate linked M06 or M09 drafts only |

Action payloads:
- `create`: `branchId` (ref, optional; reference-picker), `locationId` (ref, required; reference-picker), `horizonDays` (int, required; integer), `fromDate` (date, required; date), `method` (enum(MIN_MAX/HISTORICAL_DEMAND), required; select), `notes` (s, optional; text). Online server authority required.
- `edit-draft`: `branchId` (ref, optional; reference-picker), `locationId` (ref, required; reference-picker), `horizonDays` (int, required; integer), `fromDate` (date, required; date), `method` (enum(MIN_MAX/HISTORICAL_DEMAND), required; select), `notes` (s, optional; text). Online server authority required.
- `calculate`: `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M19-F02-L** `/inventory/replenishment-plans` — UX-LIST-01. Columns: locationId, horizonDays, suggestedCount, status; filters: locationId, status
- **M19-F02-D** `/inventory/replenishment-plans/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: locationId, horizonDays, suggestedCount, status; permitted actions: edit-draft, calculate, submit, approve
- **M19-F02-A** `/inventory/replenishment-plans/:id/actions/:action` — UX-FORM-01. Create: `/inventory/replenishment-plans/new`; action forms: create, edit-draft, calculate, submit, approve

#### API operations
- `GET /api/v1/inventory/replenishment-plans` — permission `replenishment-plans:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/inventory/replenishment-plans/{id}` — permission `replenishment-plans:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/inventory/replenishment-plans` — permission `replenishment-plans:create`. Payload fields: branchId, locationId, horizonDays, fromDate, method, notes
- `POST /api/v1/inventory/replenishment-plans/{id}/actions/edit-draft` — permission `replenishment-plans:edit-draft`. Payload fields: branchId, locationId, horizonDays, fromDate, method, notes
- `POST /api/v1/inventory/replenishment-plans/{id}/actions/calculate` — permission `replenishment-plans:calculate`. Payload fields: notes
- `POST /api/v1/inventory/replenishment-plans/{id}/actions/submit` — permission `replenishment-plans:submit`. Payload fields: notes
- `POST /api/v1/inventory/replenishment-plans/{id}/actions/approve` — permission `replenishment-plans:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Suggestions cannot post stock or bypass approvals; exclude stale availability; demand net of returns and exceptional events; prevent duplicate proposals

#### Acceptance cases (not executed)
- **M19-F02-T01 happy_path** — Given Authorized Stock Manager with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Generate linked M06 or M09 drafts only; read detail and audit agree, no unrelated state changes.
- **M19-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M19-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Suggestions cannot post stock or bypass approvals; exclude stale availability; demand net of returns and exceptional events; prevent duplicate proposals; reject unsafe request with field/problem details and no partial posting.
- **M19-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M19-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M19-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M19-F03 — ABC XYZ slow and dead-stock analysis
**Primary actors:** Stock Manager, Buyer, Owner, Accountant. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/inventory/inventory-analysis`. **Mobile:** `/(app)/inventory/inventory-analysis` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Expose calculation and date range
- no automated write-off
- cost visible only with permission
- null demand distinct from zero

**Form and query fields:** `branchId` (ref, optional; reference-picker), `locationId` (ref, optional; reference-picker), `fromDate` (date, required; date), `toDate` (date, required; date), `analysisType` (enum(ABC/XYZ/SLOW/DEAD/STOCKOUT), required; select)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| query | ANY_AUTHORIZED → VIEW | Stock Manager, Buyer, Owner, Accountant | Calculate documented demand value variability and aging metrics |

Action payloads:
- `query`: `branchId` (ref, optional; reference-picker), `locationId` (ref, optional; reference-picker), `fromDate` (date, required; date), `toDate` (date, required; date), `analysisType` (enum(ABC/XYZ/SLOW/DEAD/STOCKOUT), required; select). Online server authority required.

#### Screens and layout
- **M19-F03-L** `/inventory/inventory-analysis` — UX-LIST-01. Columns: partId, locationId, demand, stockAge, classification; filters: branchId, locationId, analysisType
- **M19-F03-D** `/inventory/inventory-analysis/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: partId, locationId, demand; permitted actions: 

#### API operations
- `GET /api/v1/inventory/inventory-analysis` — permission `inventory-analysis:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/inventory/inventory-analysis/{id}` — permission `inventory-analysis:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness

#### Data ownership and validation
Read projection from owning domain; no independent balance or transaction table
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Expose calculation and date range; no automated write-off; cost visible only with permission; null demand distinct from zero

#### Acceptance cases (not executed)
- **M19-F03-T01 happy_path** — Given Authorized Stock Manager with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Calculate documented demand value variability and aging metrics; read detail and audit agree, no unrelated state changes.
- **M19-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M19-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Expose calculation and date range; no automated write-off; cost visible only with permission; null demand distinct from zero; reject unsafe request with field/problem details and no partial posting.
- **M19-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.

## M20 — Owner Dashboard & Analytics
**Baseline workflow:** Choose location/date → review KPI → drill into transactions → assign exception → review closure
**Retained feature requirements:**
- All-location or scoped KPI
- drill-through to source
- sales vs targets
- gross/net profit distinction
- stock value
- available and transit
- debts
- overdue approvals
- offline site freshness
- exception and employee activity
- export

### M20-F01 — Owner and branch operational dashboard
**Primary actors:** Owner, Branch Manager, Shop Manager, Stock Manager, Finance, Accountant. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/reports/business-overview`. **Mobile:** `/(app)/reports/business-overview` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No cost/profit leakage to unauthorized role
- KPI drill-through uses same scope and cutoff
- pending offline excluded or separate

**Form and query fields:** `branchId` (ref, optional; reference-picker), `locationId` (ref, optional; reference-picker), `fromDate` (date, required; date), `toDate` (date, required; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| query | ANY_AUTHORIZED → VIEW | Owner, Branch Manager, Shop Manager, Stock Manager, Finance, Accountant | Aggregate authorized posted sales profit cash inventory transit debt approvals and site freshness |

Action payloads:
- `query`: `branchId` (ref, optional; reference-picker), `locationId` (ref, optional; reference-picker), `fromDate` (date, required; date), `toDate` (date, required; date). Online server authority required.

#### Screens and layout
- **M20-F01-L** `/reports/business-overview` — UX-LIST-01. Columns: metric, value, previousPeriod, asOf, coverage; filters: branchId, locationId, fromDate, toDate
- **M20-F01-D** `/reports/business-overview/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: metric, value, previousPeriod; permitted actions: 

#### API operations
- `GET /api/v1/reports/business-overview` — permission `business-overview:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/reports/business-overview/{id}` — permission `business-overview:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness

#### Data ownership and validation
Read projection from owning domain; no independent balance or transaction table
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No cost/profit leakage to unauthorized role; KPI drill-through uses same scope and cutoff; pending offline excluded or separate

#### Acceptance cases (not executed)
- **M20-F01-T01 happy_path** — Given Authorized Owner with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Aggregate authorized posted sales profit cash inventory transit debt approvals and site freshness; read detail and audit agree, no unrelated state changes.
- **M20-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M20-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No cost/profit leakage to unauthorized role; KPI drill-through uses same scope and cutoff; pending offline excluded or separate; reject unsafe request with field/problem details and no partial posting.
- **M20-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.

### M20-F02 — Saved reports exports and targets
**Primary actors:** Owner, Branch Manager, Stock Manager, Finance, Accountant. **Eligible reviewers:** Owner.
**Web:** `/reports/saved-reports`. **Mobile:** `/(app)/reports/saved-reports` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Saved filter cannot expand permission
- recheck access at generation and download
- no secrets or restricted cost by default

**Form and query fields:** `name` (s, required; text), `reportType` (s, required; text), `scopeId` (ref, optional; reference-picker), `filters` (json, required; structured-editor), `targetValue` (decimal, optional; decimal), `targetPeriod` (s, optional; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Owner, Branch Manager, Stock Manager, Finance, Accountant | Configure report or management target |
| edit-draft | DRAFT → DRAFT | Owner, Branch Manager, Stock Manager, Finance, Accountant | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Owner, Branch Manager, Stock Manager, Finance, Accountant | Validate allowed fields and scope |
| approve | REVIEW → ACTIVE | Owner | Save authorized definition |
| export | ACTIVE → ACTIVE | Owner, Branch Manager, Stock Manager, Finance, Accountant | Queue audited scoped export |

Action payloads:
- `create`: `name` (s, required; text), `reportType` (s, required; text), `scopeId` (ref, optional; reference-picker), `filters` (json, required; structured-editor), `targetValue` (decimal, optional; decimal), `targetPeriod` (s, optional; text). Online server authority required.
- `edit-draft`: `name` (s, required; text), `reportType` (s, required; text), `scopeId` (ref, optional; reference-picker), `filters` (json, required; structured-editor), `targetValue` (decimal, optional; decimal), `targetPeriod` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `export`: `notes` (s, optional; text). Online server authority required.

#### Screens and layout
- **M20-F02-L** `/reports/saved-reports` — UX-LIST-01. Columns: name, reportType, scopeId, status; filters: reportType, status
- **M20-F02-D** `/reports/saved-reports/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: name, reportType, scopeId, status; permitted actions: edit-draft, submit, approve, export
- **M20-F02-A** `/reports/saved-reports/:id/actions/:action` — UX-FORM-01. Create: `/reports/saved-reports/new`; action forms: create, edit-draft, submit, approve, export

#### API operations
- `GET /api/v1/reports/saved-reports` — permission `saved-reports:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/reports/saved-reports/{id}` — permission `saved-reports:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/reports/saved-reports` — permission `saved-reports:create`. Payload fields: name, reportType, scopeId, filters, targetValue, targetPeriod
- `POST /api/v1/reports/saved-reports/{id}/actions/edit-draft` — permission `saved-reports:edit-draft`. Payload fields: name, reportType, scopeId, filters, targetValue, targetPeriod
- `POST /api/v1/reports/saved-reports/{id}/actions/submit` — permission `saved-reports:submit`. Payload fields: notes
- `POST /api/v1/reports/saved-reports/{id}/actions/approve` — permission `saved-reports:approve`. Payload fields: reason, evidence
- `POST /api/v1/reports/saved-reports/{id}/actions/export` — permission `saved-reports:export`. Payload fields: notes

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Saved filter cannot expand permission; recheck access at generation and download; no secrets or restricted cost by default

#### Acceptance cases (not executed)
- **M20-F02-T01 happy_path** — Given Authorized Owner with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Queue audited scoped export; read detail and audit agree, no unrelated state changes.
- **M20-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M20-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Saved filter cannot expand permission; recheck access at generation and download; no secrets or restricted cost by default; reject unsafe request with field/problem details and no partial posting.
- **M20-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M20-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M20-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M20-F03 — Operational queue and SLA monitoring
**Primary actors:** Owner, Branch Manager, Stock Manager, Shop Manager, Finance, HR Manager. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/reports/operational-exceptions`. **Mobile:** `/(app)/reports/operational-exceptions` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Queue links to owning module
- never resolve by dashboard flag alone
- mask salary and sensitive HR details

**Form and query fields:** `branchId` (ref, optional; reference-picker), `kind` (s, optional; text), `severity` (enum(INFO/WARNING/CRITICAL), optional; select), `fromDate` (date, optional; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| query | ANY_AUTHORIZED → VIEW | Owner, Branch Manager, Stock Manager, Shop Manager, Finance, HR Manager | Show overdue approvals discrepancies stale sites and financial exceptions |

Action payloads:
- `query`: `branchId` (ref, optional; reference-picker), `kind` (s, optional; text), `severity` (enum(INFO/WARNING/CRITICAL), optional; select), `fromDate` (date, optional; date). Online server authority required.

#### Screens and layout
- **M20-F03-L** `/reports/operational-exceptions` — UX-LIST-01. Columns: sourceRef, kind, severity, age, status; filters: branchId, kind, severity
- **M20-F03-D** `/reports/operational-exceptions/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: sourceRef, kind, severity, status; permitted actions: 

#### API operations
- `GET /api/v1/reports/operational-exceptions` — permission `operational-exceptions:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/reports/operational-exceptions/{id}` — permission `operational-exceptions:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness

#### Data ownership and validation
Read projection from owning domain; no independent balance or transaction table
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Queue links to owning module; never resolve by dashboard flag alone; mask salary and sensitive HR details

#### Acceptance cases (not executed)
- **M20-F03-T01 happy_path** — Given Authorized Owner with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Show overdue approvals discrepancies stale sites and financial exceptions; read detail and audit agree, no unrelated state changes.
- **M20-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M20-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Queue links to owning module; never resolve by dashboard flag alone; mask salary and sensitive HR details; reject unsafe request with field/problem details and no partial posting.
- **M20-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.

## M21 — Audit, Fraud Controls & Exceptions
**Baseline workflow:** Detect exception → triage → assign investigator → add evidence → authorized corrective workflow → close case
**Retained feature requirements:**
- Append-only audit
- actor/action/before-after
- login and permission events
- approvals
- export logs
- price overrides
- repeated discrepancies
- duplicate payments
- stale devices
- tamper-evident digests
- incident cases

### M21-F01 — Immutable audit and transaction timeline
**Primary actors:** Auditor, Owner, Stock Manager, Finance, Accountant. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/audit/audit-events`. **Mobile:** `/(app)/audit/audit-events` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Append-only audit with restricted fields
- redact credentials and HR content
- export logged
- no deletion/edit API

**Form and query fields:** `actorId` (ref, optional; reference-picker), `branchId` (ref, optional; reference-picker), `entityType` (s, optional; text), `entityId` (ref, optional; reference-picker), `fromDate` (date, optional; date), `toDate` (date, optional; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| query | ANY_AUTHORIZED → VIEW | Auditor, Owner, Stock Manager, Finance, Accountant | Read actor action object timestamp before/after summary approval and correlation |

Action payloads:
- `query`: `actorId` (ref, optional; reference-picker), `branchId` (ref, optional; reference-picker), `entityType` (s, optional; text), `entityId` (ref, optional; reference-picker), `fromDate` (date, optional; date), `toDate` (date, optional; date). Online server authority required.

#### Screens and layout
- **M21-F01-L** `/audit/audit-events` — UX-LIST-01. Columns: eventId, actorId, action, entityType, entityId, occurredAt; filters: actorId, branchId, entityType, fromDate, toDate
- **M21-F01-D** `/audit/audit-events/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: eventId, actorId, action; permitted actions: 

#### API operations
- `GET /api/v1/audit/audit-events` — permission `audit-events:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/audit/audit-events/{id}` — permission `audit-events:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness

#### Data ownership and validation
Read projection from owning domain; no independent balance or transaction table
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Append-only audit with restricted fields; redact credentials and HR content; export logged; no deletion/edit API

#### Acceptance cases (not executed)
- **M21-F01-T01 happy_path** — Given Authorized Auditor with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Read actor action object timestamp before/after summary approval and correlation; read detail and audit agree, no unrelated state changes.
- **M21-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M21-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Append-only audit with restricted fields; redact credentials and HR content; export logged; no deletion/edit API; reject unsafe request with field/problem details and no partial posting.
- **M21-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.

### M21-F02 — Fraud alerts and investigation cases
**Primary actors:** Auditor, Owner, Stock Manager, Finance. **Eligible reviewers:** Owner, Auditor.
**Web:** `/audit/investigations`. **Mobile:** `/(app)/audit/investigations` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No auto-accusation or punitive action
- preserve original evidence and access scope
- corrections executed by domain owner
- reviewer distinct from subject

**Form and query fields:** `sourceEventIds` (ref[], required; multi-reference-picker), `kind` (enum(STOCK/CASH/ACCESS/PRICE/SYNC/OTHER), required; select), `severity` (enum(LOW/MEDIUM/HIGH), required; select), `assignedTo` (ref, required; reference-picker), `summary` (s, required; text), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → OPEN | Owner, Stock Manager, Finance | Open case on rule or report |
| assign | OPEN → IN_PROGRESS | Owner, Stock Manager, Finance | Allocate independent investigator |
| submit | IN_PROGRESS → REVIEW | Owner, Stock Manager, Finance | Record evidence conclusions and corrective action |
| approve | REVIEW → CLOSED | Owner | Close reviewed case with references |

Action payloads:
- `create`: `sourceEventIds` (ref[], required; multi-reference-picker), `kind` (enum(STOCK/CASH/ACCESS/PRICE/SYNC/OTHER), required; select), `severity` (enum(LOW/MEDIUM/HIGH), required; select), `assignedTo` (ref, required; reference-picker), `summary` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `assign`: `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M21-F02-L** `/audit/investigations` — UX-LIST-01. Columns: reference, kind, severity, assignedTo, status; filters: kind, severity, status
- **M21-F02-D** `/audit/investigations/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, kind, severity, status; permitted actions: assign, submit, approve
- **M21-F02-A** `/audit/investigations/:id/actions/:action` — UX-FORM-01. Create: `/audit/investigations/new`; action forms: create, assign, submit, approve

#### API operations
- `GET /api/v1/audit/investigations` — permission `investigations:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/audit/investigations/{id}` — permission `investigations:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/audit/investigations` — permission `investigations:create`. Payload fields: sourceEventIds, kind, severity, assignedTo, summary, evidence
- `POST /api/v1/audit/investigations/{id}/actions/assign` — permission `investigations:assign`. Payload fields: notes
- `POST /api/v1/audit/investigations/{id}/actions/submit` — permission `investigations:submit`. Payload fields: notes
- `POST /api/v1/audit/investigations/{id}/actions/approve` — permission `investigations:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No auto-accusation or punitive action; preserve original evidence and access scope; corrections executed by domain owner; reviewer distinct from subject

#### Acceptance cases (not executed)
- **M21-F02-T01 happy_path** — Given Authorized Auditor with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Close reviewed case with references; read detail and audit agree, no unrelated state changes.
- **M21-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M21-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No auto-accusation or punitive action; preserve original evidence and access scope; corrections executed by domain owner; reviewer distinct from subject; reject unsafe request with field/problem details and no partial posting.
- **M21-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M21-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M21-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M21-F03 — Audit digest and privileged activity verification
**Primary actors:** Auditor, Administrator. **Eligible reviewers:** Owner.
**Web:** `/audit/integrity-checks`. **Mobile:** `/(app)/audit/integrity-checks` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- External protected digest anchor
- system admin cannot erase evidence
- failures alert owner and open incident
- digest not proof of all fraud prevention

**Form and query fields:** `fromDate` (date, required; date), `toDate` (date, required; date), `checkType` (enum(DIGEST/ACCESS/EXPORT), required; select), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Administrator | Schedule verification snapshot |
| edit-draft | DRAFT → DRAFT | Administrator | Update only draft fields with optimistic version; record change history; no posting. |
| run | DRAFT → REVIEW | Administrator | Compare digest and identify anomalies |
| approve | REVIEW → CLOSED | Owner | Document verified result or incident link |

Action payloads:
- `create`: `fromDate` (date, required; date), `toDate` (date, required; date), `checkType` (enum(DIGEST/ACCESS/EXPORT), required; select), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `edit-draft`: `fromDate` (date, required; date), `toDate` (date, required; date), `checkType` (enum(DIGEST/ACCESS/EXPORT), required; select), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `run`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M21-F03-L** `/audit/integrity-checks` — UX-LIST-01. Columns: checkType, fromDate, toDate, status; filters: checkType, status
- **M21-F03-D** `/audit/integrity-checks/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: checkType, fromDate, toDate, status; permitted actions: edit-draft, run, approve
- **M21-F03-A** `/audit/integrity-checks/:id/actions/:action` — UX-FORM-01. Create: `/audit/integrity-checks/new`; action forms: create, edit-draft, run, approve

#### API operations
- `GET /api/v1/audit/integrity-checks` — permission `integrity-checks:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/audit/integrity-checks/{id}` — permission `integrity-checks:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/audit/integrity-checks` — permission `integrity-checks:create`. Payload fields: fromDate, toDate, checkType, evidence
- `POST /api/v1/audit/integrity-checks/{id}/actions/edit-draft` — permission `integrity-checks:edit-draft`. Payload fields: fromDate, toDate, checkType, evidence
- `POST /api/v1/audit/integrity-checks/{id}/actions/run` — permission `integrity-checks:run`. Payload fields: notes
- `POST /api/v1/audit/integrity-checks/{id}/actions/approve` — permission `integrity-checks:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- External protected digest anchor; system admin cannot erase evidence; failures alert owner and open incident; digest not proof of all fraud prevention

#### Acceptance cases (not executed)
- **M21-F03-T01 happy_path** — Given Authorized Auditor with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Document verified result or incident link; read detail and audit agree, no unrelated state changes.
- **M21-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M21-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then External protected digest anchor; system admin cannot erase evidence; failures alert owner and open incident; digest not proof of all fraud prevention; reject unsafe request with field/problem details and no partial posting.
- **M21-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M21-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M21-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M22 — Offline & Synchronization
**Baseline workflow:** Allocate signed rights centrally → capture authorized offline operation → durable commit → sync ordered commands → reconcile → release unused rights only after proof
**Retained feature requirements:**
- Device/gateway registry
- encrypted local cache
- signed grants
- exclusive quota
- durable outbox
- sync status
- retries
- idempotent inbox
- conflict quarantine
- revocation
- stale data
- reconciliation
- lost-device process

### M22-F01 — Device quota issuance revocation and settlement
**Primary actors:** Stock Manager, Administrator. **Eligible reviewers:** Owner, Deputy Stock Manager.
**Web:** `/system/offline-grants`. **Mobile:** `/(app)/system/offline-grants` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Device-specific stock slice cannot be sold online
- expiry alone does not prove unused
- strict default no offline sale
- fiscal rules and verified signed native device required

**Form and query fields:** `deviceId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `lines` (lines(partId:ref!,qty:qty!), required; line-editor), `expiresAt` (dt, required; datetime), `maxValue` (money, required; money), `policyId` (ref, required; reference-picker), `reason` (s, required; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Stock Manager, Administrator | Prepare exclusive allocation |
| edit-draft | DRAFT → DRAFT | Stock Manager, Administrator | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Stock Manager, Administrator | Validate device fiscal policy and stock |
| approve | REVIEW → ACTIVE | Owner, Deputy Stock Manager | Reserve centrally and issue signed bounded grant |
| revoke | ACTIVE → RECONCILING | Administrator, Stock Manager | Stop future grants and require device outcome |
| settle | ACTIVE, RECONCILING → CLOSED | Owner, Deputy Stock Manager | Release unused allocation only after proof |

Action payloads:
- `create`: `deviceId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `lines` (lines(partId:ref!,qty:qty!), required; line-editor), `expiresAt` (dt, required; datetime), `maxValue` (money, required; money), `policyId` (ref, required; reference-picker), `reason` (s, required; text). Online server authority required.
- `edit-draft`: `deviceId` (ref, required; reference-picker), `locationId` (ref, required; reference-picker), `lines` (lines(partId:ref!,qty:qty!), required; line-editor), `expiresAt` (dt, required; datetime), `maxValue` (money, required; money), `policyId` (ref, required; reference-picker), `reason` (s, required; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `revoke`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `settle`: `deviceReportId` (ref, required; reference-picker), `countEvidence` (attachment, optional; secure-file-upload), `reason` (s, required; text). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M22-F01-L** `/system/offline-grants` — UX-LIST-01. Columns: deviceId, locationId, expiresAt, status; filters: locationId, status
- **M22-F01-D** `/system/offline-grants/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: deviceId, locationId, expiresAt, status; permitted actions: edit-draft, submit, approve, revoke, settle
- **M22-F01-A** `/system/offline-grants/:id/actions/:action` — UX-FORM-01. Create: `/system/offline-grants/new`; action forms: create, edit-draft, submit, approve, revoke, settle

#### API operations
- `GET /api/v1/system/offline-grants` — permission `offline-grants:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/system/offline-grants/{id}` — permission `offline-grants:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/system/offline-grants` — permission `offline-grants:create`. Payload fields: deviceId, locationId, lines, expiresAt, maxValue, policyId, reason
- `POST /api/v1/system/offline-grants/{id}/actions/edit-draft` — permission `offline-grants:edit-draft`. Payload fields: deviceId, locationId, lines, expiresAt, maxValue, policyId, reason
- `POST /api/v1/system/offline-grants/{id}/actions/submit` — permission `offline-grants:submit`. Payload fields: notes
- `POST /api/v1/system/offline-grants/{id}/actions/approve` — permission `offline-grants:approve`. Payload fields: reason, evidence
- `POST /api/v1/system/offline-grants/{id}/actions/revoke` — permission `offline-grants:revoke`. Payload fields: reason, evidence
- `POST /api/v1/system/offline-grants/{id}/actions/settle` — permission `offline-grants:settle`. Payload fields: deviceReportId, countEvidence, reason

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Device-specific stock slice cannot be sold online; expiry alone does not prove unused; strict default no offline sale; fiscal rules and verified signed native device required

#### Acceptance cases (not executed)
- **M22-F01-T01 happy_path** — Given Authorized Stock Manager with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Release unused allocation only after proof; read detail and audit agree, no unrelated state changes.
- **M22-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M22-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Device-specific stock slice cannot be sold online; expiry alone does not prove unused; strict default no offline sale; fiscal rules and verified signed native device required; reject unsafe request with field/problem details and no partial posting.
- **M22-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M22-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M22-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M22-F01-T-SETTLE maker_checker** — Given Maker also has reviewer role; when Maker attempts settle directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M22-F02 — Durable queue and command outcomes
**Primary actors:** Administrator, Stock Manager, Shop Manager, Owner, Auditor. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/system/sync-commands`. **Mobile:** `/(app)/system/sync-commands` (cache). Scoped cached read, timestamp visible; no cost/payroll cache unless explicitly approved; read-only while disconnected.
**Business rules:**
- Never discard pending event silently
- idempotent replay returns same result
- payload mismatch on reused key conflict
- details scoped and redacted

**Form and query fields:** `deviceId` (ref, optional; reference-picker), `commandId` (uuid, optional; hidden-generated), `state` (enum(PENDING/ACKNOWLEDGED/REJECTED/QUARANTINED), optional; select), `fromDate` (date, optional; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| query | ANY_AUTHORIZED → VIEW | Administrator, Stock Manager, Shop Manager, Owner, Auditor | Show client queue server inbox command result cursor and freshness |

Action payloads:
- `query`: `deviceId` (ref, optional; reference-picker), `commandId` (uuid, optional; hidden-generated), `state` (enum(PENDING/ACKNOWLEDGED/REJECTED/QUARANTINED), optional; select), `fromDate` (date, optional; date). Scoped cache permitted.

#### Screens and layout
- **M22-F02-L** `/system/sync-commands` — UX-LIST-01. Columns: commandId, deviceId, occurredAt, receivedAt, state; filters: deviceId, state
- **M22-F02-D** `/system/sync-commands/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: commandId, deviceId, occurredAt; permitted actions: 

#### API operations
- `GET /api/v1/system/sync-commands` — permission `sync-commands:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/system/sync-commands/{id}` — permission `sync-commands:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness

#### Data ownership and validation
Read projection from owning domain; no independent balance or transaction table
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Never discard pending event silently; idempotent replay returns same result; payload mismatch on reused key conflict; details scoped and redacted

#### Acceptance cases (not executed)
- **M22-F02-T01 happy_path** — Given Authorized Administrator with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Show client queue server inbox command result cursor and freshness; read detail and audit agree, no unrelated state changes.
- **M22-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M22-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Never discard pending event silently; idempotent replay returns same result; payload mismatch on reused key conflict; details scoped and redacted; reject unsafe request with field/problem details and no partial posting.
- **M22-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.

### M22-F03 — Offline reconciliation and lost-device exceptions
**Primary actors:** Administrator, Stock Manager, Shop Manager. **Eligible reviewers:** Stock Manager, Owner, Auditor.
**Web:** `/system/sync-conflicts`. **Mobile:** `/(app)/system/sync-conflicts` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No last-write-wins stock
- no manual replay with altered payload
- lost device requires evidence and count
- release grant only after independent resolution

**Form and query fields:** `deviceId` (ref, required; reference-picker), `commandIds` (ref[], optional; multi-reference-picker), `kind` (enum(CONFLICT/LOST_DEVICE/EXPIRED_GRANT/CLOCK_SKEW), required; select), `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → OPEN | Administrator, Stock Manager, Shop Manager | Quarantine disputed events and retain allocations |
| submit | OPEN → REVIEW | Administrator, Stock Manager, Shop Manager | Compare local receipt server result physical count and audit |
| approve | REVIEW → RESOLVED | Stock Manager, Owner | Record approved reconciliation and domain correction |

Action payloads:
- `create`: `deviceId` (ref, required; reference-picker), `commandIds` (ref[], optional; multi-reference-picker), `kind` (enum(CONFLICT/LOST_DEVICE/EXPIRED_GRANT/CLOCK_SKEW), required; select), `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `resolution` (enum(REPLAY_ORIGINAL/DOMAIN_CORRECTION/CONFIRMED_UNUSED/REJECTED_WITH_EVIDENCE), required; select), `evidence` (attachment, required; secure-file-upload), `reason` (s, required; text). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M22-F03-L** `/system/sync-conflicts` — UX-LIST-01. Columns: deviceId, kind, status; filters: kind, status
- **M22-F03-D** `/system/sync-conflicts/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: deviceId, kind, status, status; permitted actions: submit, approve
- **M22-F03-A** `/system/sync-conflicts/:id/actions/:action` — UX-FORM-01. Create: `/system/sync-conflicts/new`; action forms: create, submit, approve

#### API operations
- `GET /api/v1/system/sync-conflicts` — permission `sync-conflicts:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/system/sync-conflicts/{id}` — permission `sync-conflicts:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/system/sync-conflicts` — permission `sync-conflicts:create`. Payload fields: deviceId, commandIds, kind, reason, evidence
- `POST /api/v1/system/sync-conflicts/{id}/actions/submit` — permission `sync-conflicts:submit`. Payload fields: notes
- `POST /api/v1/system/sync-conflicts/{id}/actions/approve` — permission `sync-conflicts:approve`. Payload fields: resolution, evidence, reason

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No last-write-wins stock; no manual replay with altered payload; lost device requires evidence and count; release grant only after independent resolution

#### Acceptance cases (not executed)
- **M22-F03-T01 happy_path** — Given Authorized Administrator with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record approved reconciliation and domain correction; read detail and audit agree, no unrelated state changes.
- **M22-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M22-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No last-write-wins stock; no manual replay with altered payload; lost device requires evidence and count; release grant only after independent resolution; reject unsafe request with field/problem details and no partial posting.
- **M22-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M22-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M22-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M22-F04 — Site freshness and managed gateway status
**Primary actors:** Administrator, Owner, Stock Manager, Branch Manager. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/system/site-connectivity`. **Mobile:** `/(app)/system/site-connectivity` (cache). Scoped cached read, timestamp visible; no cost/payroll cache unless explicitly approved; read-only while disconnected.
**Business rules:**
- Offline stale data labelled timestamp
- gateway and mobile quotas disjoint
- no raw central database exposure

**Form and query fields:** `branchId` (ref, optional; reference-picker), `locationId` (ref, optional; reference-picker), `deviceId` (ref, optional; reference-picker)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| query | ANY_AUTHORIZED → VIEW | Administrator, Owner, Stock Manager, Branch Manager | Show last successful push/pull schema version and queue age |

Action payloads:
- `query`: `branchId` (ref, optional; reference-picker), `locationId` (ref, optional; reference-picker), `deviceId` (ref, optional; reference-picker). Scoped cache permitted.

#### Screens and layout
- **M22-F04-L** `/system/site-connectivity` — UX-LIST-01. Columns: locationId, deviceId, lastSyncAt, queueDepth, status; filters: branchId, status
- **M22-F04-D** `/system/site-connectivity/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: locationId, deviceId, lastSyncAt, status; permitted actions: 

#### API operations
- `GET /api/v1/system/site-connectivity` — permission `site-connectivity:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/system/site-connectivity/{id}` — permission `site-connectivity:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness

#### Data ownership and validation
Read projection from owning domain; no independent balance or transaction table
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Offline stale data labelled timestamp; gateway and mobile quotas disjoint; no raw central database exposure

#### Acceptance cases (not executed)
- **M22-F04-T01 happy_path** — Given Authorized Administrator with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Show last successful push/pull schema version and queue age; read detail and audit agree, no unrelated state changes.
- **M22-F04-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M22-F04-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Offline stale data labelled timestamp; gateway and mobile quotas disjoint; no raw central database exposure; reject unsafe request with field/problem details and no partial posting.
- **M22-F04-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.

## M23 — Documents, Notifications & Integrations
**Baseline workflow:** Post approved business transaction → render immutable snapshot → deliver/print → record status → retry idempotently
**Retained feature requirements:**
- PDF/A4 invoices/GRNs/transfer notes
- thermal receipts
- barcode labels
- versioned templates
- print history
- in-app approval and exception alerts
- optional SMS/email
- accounting exports
- fiscal adapter
- provider callbacks
- retries
- webhook signatures

### M23-F01 — Versioned invoices receipts labels and forms
**Primary actors:** Administrator, Finance. **Eligible reviewers:** Accountant, Owner.
**Web:** `/system/document-templates`. **Mobile:** `/(app)/system/document-templates` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Never change historical rendered invoice
- escape template values
- no arbitrary template code
- payslip access self and payroll only

**Form and query fields:** `documentType` (enum(INVOICE/RECEIPT/GRN/TRANSFER/LABEL/PAYSLIP/REPORT), required; select), `language` (enum(en/fr), required; select), `format` (enum(A4/THERMAL_58/THERMAL_80/LABEL), required; select), `template` (attachment, required; secure-file-upload), `effectiveDate` (date, required; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Administrator, Finance | Upload controlled template |
| edit-draft | DRAFT → DRAFT | Administrator, Finance | Update only draft fields with optimistic version; record change history; no posting. |
| preview | DRAFT → VALIDATED | Administrator, Finance | Render synthetic data and layout |
| submit | VALIDATED → REVIEW | Administrator, Finance | Validate legal fields and privacy |
| approve | REVIEW → ACTIVE | Accountant, Owner | Activate version for future documents |

Action payloads:
- `create`: `documentType` (enum(INVOICE/RECEIPT/GRN/TRANSFER/LABEL/PAYSLIP/REPORT), required; select), `language` (enum(en/fr), required; select), `format` (enum(A4/THERMAL_58/THERMAL_80/LABEL), required; select), `template` (attachment, required; secure-file-upload), `effectiveDate` (date, required; date). Online server authority required.
- `edit-draft`: `documentType` (enum(INVOICE/RECEIPT/GRN/TRANSFER/LABEL/PAYSLIP/REPORT), required; select), `language` (enum(en/fr), required; select), `format` (enum(A4/THERMAL_58/THERMAL_80/LABEL), required; select), `template` (attachment, required; secure-file-upload), `effectiveDate` (date, required; date). Online server authority required.
- `preview`: `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M23-F01-L** `/system/document-templates` — UX-LIST-01. Columns: documentType, language, format, effectiveDate, status; filters: documentType, status
- **M23-F01-D** `/system/document-templates/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: documentType, language, format, status; permitted actions: edit-draft, preview, submit, approve
- **M23-F01-A** `/system/document-templates/:id/actions/:action` — UX-FORM-01. Create: `/system/document-templates/new`; action forms: create, edit-draft, preview, submit, approve

#### API operations
- `GET /api/v1/system/document-templates` — permission `document-templates:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/system/document-templates/{id}` — permission `document-templates:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/system/document-templates` — permission `document-templates:create`. Payload fields: documentType, language, format, template, effectiveDate
- `POST /api/v1/system/document-templates/{id}/actions/edit-draft` — permission `document-templates:edit-draft`. Payload fields: documentType, language, format, template, effectiveDate
- `POST /api/v1/system/document-templates/{id}/actions/preview` — permission `document-templates:preview`. Payload fields: notes
- `POST /api/v1/system/document-templates/{id}/actions/submit` — permission `document-templates:submit`. Payload fields: notes
- `POST /api/v1/system/document-templates/{id}/actions/approve` — permission `document-templates:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Never change historical rendered invoice; escape template values; no arbitrary template code; payslip access self and payroll only

#### Acceptance cases (not executed)
- **M23-F01-T01 happy_path** — Given Authorized Administrator with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Activate version for future documents; read detail and audit agree, no unrelated state changes.
- **M23-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M23-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Never change historical rendered invoice; escape template values; no arbitrary template code; payslip access self and payroll only; reject unsafe request with field/problem details and no partial posting.
- **M23-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M23-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M23-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M23-F02 — Print export and notification delivery
**Primary actors:** Administrator, Finance, Cashier, Warehouse Clerk, Shop Employee, Owner, Accountant, HR Manager. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/system/document-jobs`. **Mobile:** `/(app)/system/document-jobs` (task). Assigned scan/operational tasks; online mutation, disconnected evidence stays pending.
**Business rules:**
- Recheck source permission at render/download
- copy and reprint marked
- no unnecessary PII in alerts
- rate limit and provider receipts not fabricated

**Form and query fields:** `sourceType` (s, required; text), `sourceId` (ref, required; reference-picker), `kind` (enum(PRINT/EXPORT/NOTICE), required; select), `format` (s, required; text), `channel` (enum(IN_APP/EMAIL/SMS/LOCAL), required; select), `reason` (s, optional; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → QUEUED | Administrator, Finance, Cashier, Warehouse Clerk, Shop Employee, Owner, Accountant, HR Manager | Validate source authorization and enqueue |
| mark-failed | QUEUED → FAILED | Administrator, Finance, Cashier, Warehouse Clerk, Shop Employee, Owner, Accountant, HR Manager | Worker records retryable delivery failure |
| mark-delivered | QUEUED → DELIVERED | Administrator, Finance, Cashier, Warehouse Clerk, Shop Employee, Owner, Accountant, HR Manager | Worker stores verified rendering or provider acknowledgement |
| retry | FAILED → QUEUED | Administrator, Finance, Cashier, Warehouse Clerk, Shop Employee, Owner, Accountant, HR Manager | Retry retryable failure with same idempotency key |
| cancel | QUEUED → CANCELLED | Administrator, Owner, Finance, Cashier, Warehouse Clerk, Shop Employee, Accountant, HR Manager | Cancel only unstarted job |

Action payloads:
- `create`: `sourceType` (s, required; text), `sourceId` (ref, required; reference-picker), `kind` (enum(PRINT/EXPORT/NOTICE), required; select), `format` (s, required; text), `channel` (enum(IN_APP/EMAIL/SMS/LOCAL), required; select), `reason` (s, optional; text). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `mark-failed`: `notes` (s, optional; text). Online server authority required.
- `mark-delivered`: `notes` (s, optional; text). Online server authority required.
- `retry`: `reason` (s, optional; text). Online server authority required.
- `cancel`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M23-F02-L** `/system/document-jobs` — UX-LIST-01. Columns: sourceType, sourceId, kind, createdAt, status; filters: kind, status
- **M23-F02-D** `/system/document-jobs/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: sourceType, sourceId, kind, status; permitted actions: mark-failed, mark-delivered, retry, cancel
- **M23-F02-A** `/system/document-jobs/:id/actions/:action` — UX-FORM-01. Create: `/system/document-jobs/new`; action forms: create, retry, cancel

#### API operations
- `GET /api/v1/system/document-jobs` — permission `document-jobs:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/system/document-jobs/{id}` — permission `document-jobs:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/system/document-jobs` — permission `document-jobs:create`. Payload fields: sourceType, sourceId, kind, format, channel, reason
- `POST /api/v1/system/document-jobs/{id}/actions/retry` — permission `document-jobs:retry`. Payload fields: reason
- `POST /api/v1/system/document-jobs/{id}/actions/cancel` — permission `document-jobs:cancel`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Recheck source permission at render/download; copy and reprint marked; no unnecessary PII in alerts; rate limit and provider receipts not fabricated

#### Acceptance cases (not executed)
- **M23-F02-T01 happy_path** — Given Authorized Administrator with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Cancel only unstarted job; read detail and audit agree, no unrelated state changes.
- **M23-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M23-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Recheck source permission at render/download; copy and reprint marked; no unnecessary PII in alerts; rate limit and provider receipts not fabricated; reject unsafe request with field/problem details and no partial posting.
- **M23-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M23-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.

### M23-F03 — Fiscal payment SMS email and webhook adapters
**Primary actors:** Administrator, Finance. **Eligible reviewers:** Owner, Accountant.
**Web:** `/system/integration-configs`. **Mobile:** `/(app)/system/integration-configs` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No raw secrets in UI/log
- TLS and signature/replay validation
- no fake success
- unavailable fiscal route follows verified permitted fallback only

**Form and query fields:** `providerType` (enum(FISCAL/PAYMENT/SMS/EMAIL/ACCOUNTING), required; select), `endpoint` (s, required; text), `secretRef` (s, required; text), `environment` (enum(TEST/PRODUCTION), required; select), `effectiveDate` (date, required; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Administrator, Finance | Configure approved adapter references |
| edit-draft | DRAFT → DRAFT | Administrator, Finance | Update only draft fields with optimistic version; record change history; no posting. |
| test | DRAFT → VALIDATED | Administrator, Finance | Test sandbox contract and signature handling |
| submit | VALIDATED → REVIEW | Administrator, Finance | Verify authority/provider credentials |
| approve | REVIEW → ACTIVE | Owner, Accountant | Enable controlled integration |
| disable | ACTIVE → DISABLED | Administrator, Finance | Stop new requests and retain reconciliation |

Action payloads:
- `create`: `providerType` (enum(FISCAL/PAYMENT/SMS/EMAIL/ACCOUNTING), required; select), `endpoint` (s, required; text), `secretRef` (s, required; text), `environment` (enum(TEST/PRODUCTION), required; select), `effectiveDate` (date, required; date). Online server authority required.
- `edit-draft`: `providerType` (enum(FISCAL/PAYMENT/SMS/EMAIL/ACCOUNTING), required; select), `endpoint` (s, required; text), `secretRef` (s, required; text), `environment` (enum(TEST/PRODUCTION), required; select), `effectiveDate` (date, required; date). Online server authority required.
- `test`: `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `disable`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M23-F03-L** `/system/integration-configs` — UX-LIST-01. Columns: providerType, environment, effectiveDate, status; filters: providerType, status
- **M23-F03-D** `/system/integration-configs/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: providerType, environment, effectiveDate, status; permitted actions: edit-draft, test, submit, approve, disable
- **M23-F03-A** `/system/integration-configs/:id/actions/:action` — UX-FORM-01. Create: `/system/integration-configs/new`; action forms: create, edit-draft, test, submit, approve, disable

#### API operations
- `GET /api/v1/system/integration-configs` — permission `integration-configs:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/system/integration-configs/{id}` — permission `integration-configs:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/system/integration-configs` — permission `integration-configs:create`. Payload fields: providerType, endpoint, secretRef, environment, effectiveDate
- `POST /api/v1/system/integration-configs/{id}/actions/edit-draft` — permission `integration-configs:edit-draft`. Payload fields: providerType, endpoint, secretRef, environment, effectiveDate
- `POST /api/v1/system/integration-configs/{id}/actions/test` — permission `integration-configs:test`. Payload fields: notes
- `POST /api/v1/system/integration-configs/{id}/actions/submit` — permission `integration-configs:submit`. Payload fields: notes
- `POST /api/v1/system/integration-configs/{id}/actions/approve` — permission `integration-configs:approve`. Payload fields: reason, evidence
- `POST /api/v1/system/integration-configs/{id}/actions/disable` — permission `integration-configs:disable`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No raw secrets in UI/log; TLS and signature/replay validation; no fake success; unavailable fiscal route follows verified permitted fallback only

#### Acceptance cases (not executed)
- **M23-F03-T01 happy_path** — Given Authorized Administrator with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Stop new requests and retain reconciliation; read detail and audit agree, no unrelated state changes.
- **M23-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M23-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No raw secrets in UI/log; TLS and signature/replay validation; no fake success; unavailable fiscal route follows verified permitted fallback only; reject unsafe request with field/problem details and no partial posting.
- **M23-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M23-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M23-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M24 — Administration, Imports & Disaster Recovery
**Baseline workflow:** Validate import in staging → reconcile totals → approve opening posting → activate; schedule backup → test restore in isolation → sign off
**Retained feature requirements:**
- Setup wizard
- configuration history
- CSV/XLSX staging and preview
- duplicates
- opening balances
- approval
- health checks
- encrypted backup
- restore drill
- upgrade/rollback
- license entitlement
- support access time-bound

### M24-F01 — Staged CSV XLSX and opening balance import
**Primary actors:** Administrator, Catalog Clerk, Finance, Accountant. **Eligible reviewers:** Owner, Stock Manager, Accountant.
**Web:** `/system/import-batches`. **Mobile:** `/(app)/system/import-batches` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No direct SQL balance writes
- formula injection safe export
- deterministic row idempotency
- opening stock and GL reconcile
- failed rows explicit and no unreviewed partial result

**Form and query fields:** `importType` (enum(PARTS/EMPLOYEES/OPENING_STOCK/OPENING_GL/AR/AP/ASSETS), required; select), `sourceFile` (attachment, required; secure-file-upload), `mapping` (json, required; structured-editor), `effectiveDate` (date, required; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → STAGED | Administrator, Catalog Clerk, Finance, Accountant | Upload isolated file and parse safely |
| edit-draft | STAGED → STAGED | Administrator, Catalog Clerk, Finance, Accountant | Update only draft fields with optimistic version; record change history; no posting. |
| validate | STAGED → VALIDATED | Administrator, Catalog Clerk, Finance, Accountant | Show row errors duplicates and totals |
| submit | VALIDATED → REVIEW | Administrator, Catalog Clerk, Finance, Accountant | Review dry-run diff and reconciliation |
| approve | REVIEW → POSTED | Owner, Stock Manager, Accountant | Execute domain commands with checkpoints |

Action payloads:
- `create`: `importType` (enum(PARTS/EMPLOYEES/OPENING_STOCK/OPENING_GL/AR/AP/ASSETS), required; select), `sourceFile` (attachment, required; secure-file-upload), `mapping` (json, required; structured-editor), `effectiveDate` (date, required; date). Online server authority required.
- `edit-draft`: `importType` (enum(PARTS/EMPLOYEES/OPENING_STOCK/OPENING_GL/AR/AP/ASSETS), required; select), `sourceFile` (attachment, required; secure-file-upload), `mapping` (json, required; structured-editor), `effectiveDate` (date, required; date). Online server authority required.
- `validate`: `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M24-F01-L** `/system/import-batches` — UX-LIST-01. Columns: reference, importType, sourceName, rowCount, status; filters: importType, status
- **M24-F01-D** `/system/import-batches/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, importType, sourceName, status; permitted actions: edit-draft, validate, submit, approve
- **M24-F01-A** `/system/import-batches/:id/actions/:action` — UX-FORM-01. Create: `/system/import-batches/new`; action forms: create, edit-draft, validate, submit, approve

#### API operations
- `GET /api/v1/system/import-batches` — permission `import-batches:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/system/import-batches/{id}` — permission `import-batches:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/system/import-batches` — permission `import-batches:create`. Payload fields: importType, sourceFile, mapping, effectiveDate
- `POST /api/v1/system/import-batches/{id}/actions/edit-draft` — permission `import-batches:edit-draft`. Payload fields: importType, sourceFile, mapping, effectiveDate
- `POST /api/v1/system/import-batches/{id}/actions/validate` — permission `import-batches:validate`. Payload fields: notes
- `POST /api/v1/system/import-batches/{id}/actions/submit` — permission `import-batches:submit`. Payload fields: notes
- `POST /api/v1/system/import-batches/{id}/actions/approve` — permission `import-batches:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No direct SQL balance writes; formula injection safe export; deterministic row idempotency; opening stock and GL reconcile; failed rows explicit and no unreviewed partial result

#### Acceptance cases (not executed)
- **M24-F01-T01 happy_path** — Given Authorized Administrator with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Execute domain commands with checkpoints; read detail and audit agree, no unrelated state changes.
- **M24-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M24-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No direct SQL balance writes; formula injection safe export; deterministic row idempotency; opening stock and GL reconcile; failed rows explicit and no unreviewed partial result; reject unsafe request with field/problem details and no partial posting.
- **M24-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M24-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M24-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M24-F02 — Backup verification and restore exercises
**Primary actors:** Administrator. **Eligible reviewers:** Owner, Auditor.
**Web:** `/system/backup-jobs`. **Mobile:** `/(app)/system/backup-jobs` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Restore drill isolated
- production restore requires maintenance freeze and independent explicit approval
- encrypted offsite retention
- no credentials exposed

**Form and query fields:** `kind` (enum(BACKUP/RESTORE_DRILL), required; select), `targetRef` (s, required; text), `backupId` (ref, optional; reference-picker), `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → QUEUED | Administrator | Schedule encrypted backup or isolated restore |
| run | QUEUED → REVIEW | Administrator | Collect checksums recoverability and restore metrics |
| approve | REVIEW → CLOSED | Owner | Record verified evidence and remediation |

Action payloads:
- `create`: `kind` (enum(BACKUP/RESTORE_DRILL), required; select), `targetRef` (s, required; text), `backupId` (ref, optional; reference-picker), `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `run`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M24-F02-L** `/system/backup-jobs` — UX-LIST-01. Columns: kind, targetRef, startedAt, status; filters: kind, status
- **M24-F02-D** `/system/backup-jobs/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: kind, targetRef, startedAt, status; permitted actions: run, approve
- **M24-F02-A** `/system/backup-jobs/:id/actions/:action` — UX-FORM-01. Create: `/system/backup-jobs/new`; action forms: create, approve

#### API operations
- `GET /api/v1/system/backup-jobs` — permission `backup-jobs:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/system/backup-jobs/{id}` — permission `backup-jobs:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/system/backup-jobs` — permission `backup-jobs:create`. Payload fields: kind, targetRef, backupId, reason, evidence
- `POST /api/v1/system/backup-jobs/{id}/actions/approve` — permission `backup-jobs:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Restore drill isolated; production restore requires maintenance freeze and independent explicit approval; encrypted offsite retention; no credentials exposed

#### Acceptance cases (not executed)
- **M24-F02-T01 happy_path** — Given Authorized Administrator with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record verified evidence and remediation; read detail and audit agree, no unrelated state changes.
- **M24-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M24-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Restore drill isolated; production restore requires maintenance freeze and independent explicit approval; encrypted offsite retention; no credentials exposed; reject unsafe request with field/problem details and no partial posting.
- **M24-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M24-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M24-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M24-F03 — Upgrade configuration license and support access
**Primary actors:** Administrator. **Eligible reviewers:** Owner.
**Web:** `/system/system-changes`. **Mobile:** `/(app)/system/system-changes` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Support least privilege time bound and audited
- no license lockout of export/backup
- failed migrations rollback or recovery plan
- no remote access without approval

**Form and query fields:** `changeType` (enum(UPGRADE/CONFIGURATION/LICENSE/SUPPORT), required; select), `targetVersion` (s, optional; text), `scope` (s, required; text), `startsAt` (dt, required; datetime), `endsAt` (dt, optional; datetime), `rollbackPlan` (s, required; text), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Administrator | Prepare change impact and rollback |
| edit-draft | DRAFT → DRAFT | Administrator | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Administrator | Verify backup and test evidence |
| approve | REVIEW → AUTHORIZED | Owner | Schedule controlled change |
| execute | AUTHORIZED → EXECUTED | Administrator | Run approved change and smoke tests |
| close | EXECUTED → CLOSED | Owner | Record result and revoke temporary access |

Action payloads:
- `create`: `changeType` (enum(UPGRADE/CONFIGURATION/LICENSE/SUPPORT), required; select), `targetVersion` (s, optional; text), `scope` (s, required; text), `startsAt` (dt, required; datetime), `endsAt` (dt, optional; datetime), `rollbackPlan` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `edit-draft`: `changeType` (enum(UPGRADE/CONFIGURATION/LICENSE/SUPPORT), required; select), `targetVersion` (s, optional; text), `scope` (s, required; text), `startsAt` (dt, required; datetime), `endsAt` (dt, optional; datetime), `rollbackPlan` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `execute`: `notes` (s, optional; text). Online server authority required.
- `close`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M24-F03-L** `/system/system-changes` — UX-LIST-01. Columns: changeType, targetVersion, startsAt, status; filters: changeType, status
- **M24-F03-D** `/system/system-changes/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: changeType, targetVersion, startsAt, status; permitted actions: edit-draft, submit, approve, execute, close
- **M24-F03-A** `/system/system-changes/:id/actions/:action` — UX-FORM-01. Create: `/system/system-changes/new`; action forms: create, edit-draft, submit, approve, execute, close

#### API operations
- `GET /api/v1/system/system-changes` — permission `system-changes:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/system/system-changes/{id}` — permission `system-changes:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/system/system-changes` — permission `system-changes:create`. Payload fields: changeType, targetVersion, scope, startsAt, endsAt, rollbackPlan, evidence
- `POST /api/v1/system/system-changes/{id}/actions/edit-draft` — permission `system-changes:edit-draft`. Payload fields: changeType, targetVersion, scope, startsAt, endsAt, rollbackPlan, evidence
- `POST /api/v1/system/system-changes/{id}/actions/submit` — permission `system-changes:submit`. Payload fields: notes
- `POST /api/v1/system/system-changes/{id}/actions/approve` — permission `system-changes:approve`. Payload fields: reason, evidence
- `POST /api/v1/system/system-changes/{id}/actions/execute` — permission `system-changes:execute`. Payload fields: notes
- `POST /api/v1/system/system-changes/{id}/actions/close` — permission `system-changes:close`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Support least privilege time bound and audited; no license lockout of export/backup; failed migrations rollback or recovery plan; no remote access without approval

#### Acceptance cases (not executed)
- **M24-F03-T01 happy_path** — Given Authorized Administrator with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record result and revoke temporary access; read detail and audit agree, no unrelated state changes.
- **M24-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M24-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Support least privilege time bound and audited; no license lockout of export/backup; failed migrations rollback or recovery plan; no remote access without approval; reject unsafe request with field/problem details and no partial posting.
- **M24-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M24-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M24-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M24-F03-T-CLOSE maker_checker** — Given Maker also has reviewer role; when Maker attempts close directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M24-F04 — Service health and capacity monitoring
**Primary actors:** Administrator, Owner, Auditor. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/system/health-checks`. **Mobile:** `/(app)/system/health-checks` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No secrets or stack traces to business users
- distinguish unavailable and unknown
- operational metrics separate from financial audit

**Form and query fields:** `component` (s, optional; text), `fromDate` (date, optional; date), `toDate` (date, optional; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| query | ANY_AUTHORIZED → VIEW | Administrator, Owner, Auditor | Display database app storage queues jobs backup health and alert history |

Action payloads:
- `query`: `component` (s, optional; text), `fromDate` (date, optional; date), `toDate` (date, optional; date). Online server authority required.

#### Screens and layout
- **M24-F04-L** `/system/health-checks` — UX-LIST-01. Columns: component, lastCheckAt, result, latency, status; filters: component, status
- **M24-F04-D** `/system/health-checks/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: component, lastCheckAt, result, status; permitted actions: 

#### API operations
- `GET /api/v1/system/health-checks` — permission `health-checks:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/system/health-checks/{id}` — permission `health-checks:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness

#### Data ownership and validation
Read projection from owning domain; no independent balance or transaction table
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No secrets or stack traces to business users; distinguish unavailable and unknown; operational metrics separate from financial audit

#### Acceptance cases (not executed)
- **M24-F04-T01 happy_path** — Given Authorized Administrator with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Display database app storage queues jobs backup health and alert history; read detail and audit agree, no unrelated state changes.
- **M24-F04-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M24-F04-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No secrets or stack traces to business users; distinguish unavailable and unknown; operational metrics separate from financial audit; reject unsafe request with field/problem details and no partial posting.
- **M24-F04-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.

## M25 — Human Resources Management
**Baseline workflow:** Create personnel record → HR verifies → approve contract/assignment → provision IAM access independently → track amendments and transfers → initiate exit → calculate settlement, recover assets, revoke access and archive lawfully.
**Retained feature requirements:**
- Personnel registry with unique matricule, effective-dated branch/department/job/manager, contact and emergency details, employment status, CNPS registration, tax attributes and restricted salary information
- Employment contracts (CDI/CDD and other lawful categories), probation, amendments, renewals, contract expiry, scanned documents and certificates; separate restricted document ACL
- Onboarding checklists, employee transfers, promotions, compensation history, disciplinary records with restricted access, resignation/termination, asset clearance and final settlement request
- Employee directory with redacted fields; approved employee self-service requests; human review of sensitive actions; employment history never silently overwritten
- Personnel access by purpose/role; encrypted documents; consent or other lawful basis and retention by record class

### M25-F01 — Personnel registry employment and assignments
**Primary actors:** HR Officer, HR Manager. **Eligible reviewers:** HR Manager, Owner.
**Web:** `/hr/employees`. **Mobile:** `/(app)/hr/employees` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Matricule unique
- HR record separate from login
- salary and documents field-scoped
- no backdated rewrite
- transfer triggers IAM review

**Form and query fields:** `matricule` (s, required; text), `givenName` (s, required; text), `familyName` (s, required; text), `branchId` (ref, required; reference-picker), `departmentId` (ref, required; reference-picker), `positionId` (ref, required; reference-picker), `managerId` (ref, optional; reference-picker), `hireDate` (date, required; date), `contact` (s, optional; text), `emergencyContact` (json, optional; structured-editor), `cnpsNo` (s, optional; text), `taxAttributes` (json, optional; structured-editor)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | HR Officer, HR Manager | Create personnel record and assignment |
| edit-draft | DRAFT → DRAFT | HR Officer, HR Manager | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | HR Officer, HR Manager | Validate identity and employment terms |
| approve | REVIEW → ACTIVE | HR Manager, Owner | Activate employment and onboarding handoff |
| transfer | ACTIVE → CHANGE_REVIEW | HR Officer, HR Manager | Request effective assignment change |
| approve-change | CHANGE_REVIEW → ACTIVE | HR Manager, Owner | Version branch department job and reporting line |

Action payloads:
- `create`: `matricule` (s, required; text), `givenName` (s, required; text), `familyName` (s, required; text), `branchId` (ref, required; reference-picker), `departmentId` (ref, required; reference-picker), `positionId` (ref, required; reference-picker), `managerId` (ref, optional; reference-picker), `hireDate` (date, required; date), `contact` (s, optional; text), `emergencyContact` (json, optional; structured-editor), `cnpsNo` (s, optional; text), `taxAttributes` (json, optional; structured-editor). Online server authority required.
- `edit-draft`: `matricule` (s, required; text), `givenName` (s, required; text), `familyName` (s, required; text), `branchId` (ref, required; reference-picker), `departmentId` (ref, required; reference-picker), `positionId` (ref, required; reference-picker), `managerId` (ref, optional; reference-picker), `hireDate` (date, required; date), `contact` (s, optional; text), `emergencyContact` (json, optional; structured-editor), `cnpsNo` (s, optional; text), `taxAttributes` (json, optional; structured-editor). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `transfer`: `branchId` (ref, required; reference-picker), `departmentId` (ref, required; reference-picker), `positionId` (ref, required; reference-picker), `effectiveDate` (date, required; date), `reason` (s, required; text). Online server authority required.
- `approve-change`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M25-F01-L** `/hr/employees` — UX-LIST-01. Columns: matricule, givenName, familyName, branchId, positionId, status; filters: branchId, departmentId, status
- **M25-F01-D** `/hr/employees/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: matricule, givenName, familyName, status; permitted actions: edit-draft, submit, approve, transfer, approve-change
- **M25-F01-A** `/hr/employees/:id/actions/:action` — UX-FORM-01. Create: `/hr/employees/new`; action forms: create, edit-draft, submit, approve, transfer, approve-change

#### API operations
- `GET /api/v1/hr/employees` — permission `employees:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/hr/employees/{id}` — permission `employees:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/hr/employees` — permission `employees:create`. Payload fields: matricule, givenName, familyName, branchId, departmentId, positionId, managerId, hireDate, contact, emergencyContact, cnpsNo, taxAttributes
- `POST /api/v1/hr/employees/{id}/actions/edit-draft` — permission `employees:edit-draft`. Payload fields: matricule, givenName, familyName, branchId, departmentId, positionId, managerId, hireDate, contact, emergencyContact, cnpsNo, taxAttributes
- `POST /api/v1/hr/employees/{id}/actions/submit` — permission `employees:submit`. Payload fields: notes
- `POST /api/v1/hr/employees/{id}/actions/approve` — permission `employees:approve`. Payload fields: reason, evidence
- `POST /api/v1/hr/employees/{id}/actions/transfer` — permission `employees:transfer`. Payload fields: branchId, departmentId, positionId, effectiveDate, reason
- `POST /api/v1/hr/employees/{id}/actions/approve-change` — permission `employees:approve-change`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Matricule unique; HR record separate from login; salary and documents field-scoped; no backdated rewrite; transfer triggers IAM review

#### Acceptance cases (not executed)
- **M25-F01-T01 happy_path** — Given Authorized HR Officer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Version branch department job and reporting line; read detail and audit agree, no unrelated state changes.
- **M25-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M25-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Matricule unique; HR record separate from login; salary and documents field-scoped; no backdated rewrite; transfer triggers IAM review; reject unsafe request with field/problem details and no partial posting.
- **M25-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M25-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M25-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M25-F01-T-APPROVE-CHANGE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve-change directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M25-F02 — Employment contracts amendments and renewals
**Primary actors:** HR Officer, HR Manager. **Eligible reviewers:** HR Manager, Owner.
**Web:** `/hr/contracts`. **Mobile:** `/(app)/hr/contracts` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No overlapping primary contract unless lawful reviewed case
- employment law pack verified
- restricted salary/document ACL
- no unilateral automatic termination on expiry

**Form and query fields:** `employeeId` (ref, required; reference-picker), `contractType` (enum(CDI/CDD/OTHER), required; select), `startDate` (date, required; date), `endDate` (date, optional; date), `probationEnd` (date, optional; date), `positionId` (ref, required; reference-picker), `compensationPlanId` (ref, required; reference-picker), `signedDocument` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | HR Officer, HR Manager | Prepare terms and legal category |
| edit-draft | DRAFT → DRAFT | HR Officer, HR Manager | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | HR Officer, HR Manager | Check dates compensation and signed evidence |
| approve | REVIEW → ACTIVE | HR Manager, Owner | Activate effective contract version |
| renew | ACTIVE → RENEWAL_REVIEW | HR Officer, HR Manager | Propose new contract version |
| approve-renewal | RENEWAL_REVIEW → ACTIVE | HR Manager, Owner | Independently approve new effective contract version |
| end | ACTIVE, RENEWAL_REVIEW → ENDED | HR Manager, Owner | Record authorized end and offboarding link |

Action payloads:
- `create`: `employeeId` (ref, required; reference-picker), `contractType` (enum(CDI/CDD/OTHER), required; select), `startDate` (date, required; date), `endDate` (date, optional; date), `probationEnd` (date, optional; date), `positionId` (ref, required; reference-picker), `compensationPlanId` (ref, required; reference-picker), `signedDocument` (attachment, optional; secure-file-upload). Online server authority required.
- `edit-draft`: `employeeId` (ref, required; reference-picker), `contractType` (enum(CDI/CDD/OTHER), required; select), `startDate` (date, required; date), `endDate` (date, optional; date), `probationEnd` (date, optional; date), `positionId` (ref, required; reference-picker), `compensationPlanId` (ref, required; reference-picker), `signedDocument` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `renew`: `startDate` (date, required; date), `endDate` (date, optional; date), `compensationPlanId` (ref, required; reference-picker), `signedDocument` (attachment, required; secure-file-upload). Online server authority required.
- `approve-renewal`: `reason` (s, required; text), `evidence` (attachment, required; secure-file-upload). Independent reviewer required. Online server authority required.
- `end`: `endDate` (date, required; date), `reason` (s, required; text), `evidence` (attachment, required; secure-file-upload). Online server authority required.

#### Screens and layout
- **M25-F02-L** `/hr/contracts` — UX-LIST-01. Columns: employeeId, contractType, startDate, endDate, status; filters: contractType, status
- **M25-F02-D** `/hr/contracts/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: employeeId, contractType, startDate, status; permitted actions: edit-draft, submit, approve, renew, approve-renewal, end
- **M25-F02-A** `/hr/contracts/:id/actions/:action` — UX-FORM-01. Create: `/hr/contracts/new`; action forms: create, edit-draft, submit, approve, renew, approve-renewal, end

#### API operations
- `GET /api/v1/hr/contracts` — permission `contracts:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/hr/contracts/{id}` — permission `contracts:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/hr/contracts` — permission `contracts:create`. Payload fields: employeeId, contractType, startDate, endDate, probationEnd, positionId, compensationPlanId, signedDocument
- `POST /api/v1/hr/contracts/{id}/actions/edit-draft` — permission `contracts:edit-draft`. Payload fields: employeeId, contractType, startDate, endDate, probationEnd, positionId, compensationPlanId, signedDocument
- `POST /api/v1/hr/contracts/{id}/actions/submit` — permission `contracts:submit`. Payload fields: notes
- `POST /api/v1/hr/contracts/{id}/actions/approve` — permission `contracts:approve`. Payload fields: reason, evidence
- `POST /api/v1/hr/contracts/{id}/actions/renew` — permission `contracts:renew`. Payload fields: startDate, endDate, compensationPlanId, signedDocument
- `POST /api/v1/hr/contracts/{id}/actions/approve-renewal` — permission `contracts:approve-renewal`. Payload fields: reason, evidence
- `POST /api/v1/hr/contracts/{id}/actions/end` — permission `contracts:end`. Payload fields: endDate, reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No overlapping primary contract unless lawful reviewed case; employment law pack verified; restricted salary/document ACL; no unilateral automatic termination on expiry

#### Acceptance cases (not executed)
- **M25-F02-T01 happy_path** — Given Authorized HR Officer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record authorized end and offboarding link; read detail and audit agree, no unrelated state changes.
- **M25-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M25-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No overlapping primary contract unless lawful reviewed case; employment law pack verified; restricted salary/document ACL; no unilateral automatic termination on expiry; reject unsafe request with field/problem details and no partial posting.
- **M25-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M25-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M25-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M25-F02-T-APPROVE-RENEWAL maker_checker** — Given Maker also has reviewer role; when Maker attempts approve-renewal directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M25-F03 — Onboarding promotion employee transfer and offboarding
**Primary actors:** HR Officer, HR Manager, Branch Manager. **Eligible reviewers:** HR Manager, Owner.
**Web:** `/hr/employment-changes`. **Mobile:** `/(app)/hr/employment-changes` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No automatic pay or access grant
- offboarding immediately revokes access when effective and triggers final pay review
- asset clearance cannot unlawfully block pay

**Form and query fields:** `employeeId` (ref, required; reference-picker), `kind` (enum(ONBOARDING/TRANSFER/PROMOTION/COMPENSATION/OFFBOARDING), required; select), `effectiveDate` (date, required; date), `proposedChanges` (json, required; structured-editor), `checklist` (json, required; structured-editor), `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | HR Officer, HR Manager, Branch Manager | Capture effective change and checklist |
| edit-draft | DRAFT → DRAFT | HR Officer, HR Manager, Branch Manager | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | HR Officer, HR Manager, Branch Manager | Check contract HR and affected manager |
| approve | REVIEW → APPROVED | HR Manager, Owner | Authorize effective change |
| apply | APPROVED → APPLIED | HR Officer, HR Manager, Branch Manager | Apply version and trigger access/payroll/assets handoff |

Action payloads:
- `create`: `employeeId` (ref, required; reference-picker), `kind` (enum(ONBOARDING/TRANSFER/PROMOTION/COMPENSATION/OFFBOARDING), required; select), `effectiveDate` (date, required; date), `proposedChanges` (json, required; structured-editor), `checklist` (json, required; structured-editor), `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `edit-draft`: `employeeId` (ref, required; reference-picker), `kind` (enum(ONBOARDING/TRANSFER/PROMOTION/COMPENSATION/OFFBOARDING), required; select), `effectiveDate` (date, required; date), `proposedChanges` (json, required; structured-editor), `checklist` (json, required; structured-editor), `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `apply`: `notes` (s, optional; text). Online server authority required.

#### Screens and layout
- **M25-F03-L** `/hr/employment-changes` — UX-LIST-01. Columns: employeeId, kind, effectiveDate, status; filters: kind, status
- **M25-F03-D** `/hr/employment-changes/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: employeeId, kind, effectiveDate, status; permitted actions: edit-draft, submit, approve, apply
- **M25-F03-A** `/hr/employment-changes/:id/actions/:action` — UX-FORM-01. Create: `/hr/employment-changes/new`; action forms: create, edit-draft, submit, approve, apply

#### API operations
- `GET /api/v1/hr/employment-changes` — permission `employment-changes:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/hr/employment-changes/{id}` — permission `employment-changes:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/hr/employment-changes` — permission `employment-changes:create`. Payload fields: employeeId, kind, effectiveDate, proposedChanges, checklist, reason, evidence
- `POST /api/v1/hr/employment-changes/{id}/actions/edit-draft` — permission `employment-changes:edit-draft`. Payload fields: employeeId, kind, effectiveDate, proposedChanges, checklist, reason, evidence
- `POST /api/v1/hr/employment-changes/{id}/actions/submit` — permission `employment-changes:submit`. Payload fields: notes
- `POST /api/v1/hr/employment-changes/{id}/actions/approve` — permission `employment-changes:approve`. Payload fields: reason, evidence
- `POST /api/v1/hr/employment-changes/{id}/actions/apply` — permission `employment-changes:apply`. Payload fields: notes

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No automatic pay or access grant; offboarding immediately revokes access when effective and triggers final pay review; asset clearance cannot unlawfully block pay

#### Acceptance cases (not executed)
- **M25-F03-T01 happy_path** — Given Authorized HR Officer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Apply version and trigger access/payroll/assets handoff; read detail and audit agree, no unrelated state changes.
- **M25-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M25-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No automatic pay or access grant; offboarding immediately revokes access when effective and triggers final pay review; asset clearance cannot unlawfully block pay; reject unsafe request with field/problem details and no partial posting.
- **M25-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M25-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M25-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M25-F04 — Employee self-service changes and documents
**Primary actors:** Employee Self Service, HR Officer. **Eligible reviewers:** HR Manager.
**Web:** `/hr/personnel-requests`. **Mobile:** `/(app)/hr/personnel-requests` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- Self resource scope
- do not expose other employees
- certificate and source document access audited
- restricted data not cached

**Form and query fields:** `employeeId` (ref, required; reference-picker), `kind` (enum(CONTACT_CHANGE/CERTIFICATE/DOCUMENT_UPDATE), required; select), `details` (json, required; structured-editor), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Employee Self Service, HR Officer | Prepare own request |
| edit-draft | DRAFT → DRAFT | Employee Self Service, HR Officer | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Employee Self Service, HR Officer | Validate requested change or certificate |
| approve | REVIEW → CLOSED | HR Manager | Apply approved field change or issue signed document |

Action payloads:
- `create`: `employeeId` (ref, required; reference-picker), `kind` (enum(CONTACT_CHANGE/CERTIFICATE/DOCUMENT_UPDATE), required; select), `details` (json, required; structured-editor), `evidence` (attachment, optional; secure-file-upload). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `employeeId` (ref, required; reference-picker), `kind` (enum(CONTACT_CHANGE/CERTIFICATE/DOCUMENT_UPDATE), required; select), `details` (json, required; structured-editor), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M25-F04-L** `/hr/personnel-requests` — UX-LIST-01. Columns: employeeId, kind, createdAt, status; filters: kind, status
- **M25-F04-D** `/hr/personnel-requests/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: employeeId, kind, createdAt, status; permitted actions: edit-draft, submit, approve
- **M25-F04-A** `/hr/personnel-requests/:id/actions/:action` — UX-FORM-01. Create: `/hr/personnel-requests/new`; action forms: create, edit-draft, submit, approve

#### API operations
- `GET /api/v1/hr/personnel-requests` — permission `personnel-requests:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/hr/personnel-requests/{id}` — permission `personnel-requests:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/hr/personnel-requests` — permission `personnel-requests:create`. Payload fields: employeeId, kind, details, evidence
- `POST /api/v1/hr/personnel-requests/{id}/actions/edit-draft` — permission `personnel-requests:edit-draft`. Payload fields: employeeId, kind, details, evidence
- `POST /api/v1/hr/personnel-requests/{id}/actions/submit` — permission `personnel-requests:submit`. Payload fields: notes
- `POST /api/v1/hr/personnel-requests/{id}/actions/approve` — permission `personnel-requests:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Self resource scope; do not expose other employees; certificate and source document access audited; restricted data not cached

#### Acceptance cases (not executed)
- **M25-F04-T01 happy_path** — Given Authorized Employee Self Service with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Apply approved field change or issue signed document; read detail and audit agree, no unrelated state changes.
- **M25-F04-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M25-F04-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Self resource scope; do not expose other employees; certificate and source document access audited; restricted data not cached; reject unsafe request with field/problem details and no partial posting.
- **M25-F04-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M25-F04-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M25-F04-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M25-F05 — Disciplinary cases and restricted evidence
**Primary actors:** HR Manager, HR Officer. **Eligible reviewers:** HR Manager, Owner.
**Web:** `/hr/personnel-cases`. **Mobile:** `/(app)/hr/personnel-cases` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No automatic deduction dismissal or adverse decision
- independent authorized reviewer
- retention and access purpose recorded

**Form and query fields:** `employeeId` (ref, required; reference-picker), `caseType` (s, required; text), `incidentDate` (date, required; date), `summary` (s, required; text), `evidence` (attachment, optional; secure-file-upload), `employeeResponse` (s, optional; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → OPEN | HR Manager, HR Officer | Record reported issue with restricted access |
| submit | OPEN → REVIEW | HR Manager, HR Officer | Document response and applicable process |
| approve | REVIEW → CLOSED | HR Manager, Owner | Record human decision and appeal route |

Action payloads:
- `create`: `employeeId` (ref, required; reference-picker), `caseType` (s, required; text), `incidentDate` (date, required; date), `summary` (s, required; text), `evidence` (attachment, optional; secure-file-upload), `employeeResponse` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M25-F05-L** `/hr/personnel-cases` — UX-LIST-01. Columns: caseRef, employeeId, incidentDate, status; filters: status
- **M25-F05-D** `/hr/personnel-cases/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: caseRef, employeeId, incidentDate, status; permitted actions: submit, approve
- **M25-F05-A** `/hr/personnel-cases/:id/actions/:action` — UX-FORM-01. Create: `/hr/personnel-cases/new`; action forms: create, submit, approve

#### API operations
- `GET /api/v1/hr/personnel-cases` — permission `personnel-cases:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/hr/personnel-cases/{id}` — permission `personnel-cases:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/hr/personnel-cases` — permission `personnel-cases:create`. Payload fields: employeeId, caseType, incidentDate, summary, evidence, employeeResponse
- `POST /api/v1/hr/personnel-cases/{id}/actions/submit` — permission `personnel-cases:submit`. Payload fields: notes
- `POST /api/v1/hr/personnel-cases/{id}/actions/approve` — permission `personnel-cases:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No automatic deduction dismissal or adverse decision; independent authorized reviewer; retention and access purpose recorded

#### Acceptance cases (not executed)
- **M25-F05-T01 happy_path** — Given Authorized HR Manager with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record human decision and appeal route; read detail and audit agree, no unrelated state changes.
- **M25-F05-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M25-F05-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No automatic deduction dismissal or adverse decision; independent authorized reviewer; retention and access purpose recorded; reject unsafe request with field/problem details and no partial posting.
- **M25-F05-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M25-F05-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M25-F05-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M26 — Attendance, Leave & Scheduling
**Baseline workflow:** Publish roster → collect attendance → supervisor reviews exceptions and leave → HR verifies and closes timesheet period → payroll consumes approved version; corrections after freeze require adjustment or approved reopening.
**Retained feature requirements:**
- Work calendars, holidays, shift templates, rosters, overtime rules, break periods, clock-in/out, approved timesheets, attendance exceptions
- Native mobile attendance and managed kiosk optional; offline signed check-in event pending verification; device clock skew and duplicate detection; no continuous GPS tracking
- Leave types, accrual, carryover, caps, eligibility and balances by effective-dated employment policy; maternity/sick leave and restricted evidence; pending requests reserve entitlement
- Leave request/approval, substitutions, cancellation, overlapping shifts and cross-branch assignment checks; independent attendance correction; payroll period freeze

### M26-F01 — Work calendars holidays shifts and rosters
**Primary actors:** HR Officer, Branch Manager. **Eligible reviewers:** HR Manager, Branch Manager.
**Web:** `/hr/work-calendars`. **Mobile:** `/(app)/hr/work-calendars` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Check effective branch assignments and approved leave
- legal working time policy version
- no silent change to completed attendance

**Form and query fields:** `branchId` (ref, required; reference-picker), `name` (s, required; text), `startsOn` (date, required; date), `endsOn` (date, required; date), `shiftDefinitions` (json, required; structured-editor), `holidays` (json, optional; structured-editor), `assignments` (lines(employeeId:ref!,shiftCode:s!,workDate:date!), optional; line-editor)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | HR Officer, Branch Manager | Create schedule and holidays |
| edit-draft | DRAFT → DRAFT | HR Officer, Branch Manager | Update only draft fields with optimistic version; record change history; no posting. |
| validate | DRAFT → VALIDATED | HR Officer, Branch Manager | Detect overlapping shifts rest and assignment conflicts |
| submit | VALIDATED → REVIEW | HR Officer, Branch Manager | Route to supervisor |
| approve | REVIEW → ACTIVE | HR Manager, Branch Manager | Publish roster and notify employees |

Action payloads:
- `create`: `branchId` (ref, required; reference-picker), `name` (s, required; text), `startsOn` (date, required; date), `endsOn` (date, required; date), `shiftDefinitions` (json, required; structured-editor), `holidays` (json, optional; structured-editor), `assignments` (lines(employeeId:ref!,shiftCode:s!,workDate:date!), optional; line-editor). Online server authority required.
- `edit-draft`: `branchId` (ref, required; reference-picker), `name` (s, required; text), `startsOn` (date, required; date), `endsOn` (date, required; date), `shiftDefinitions` (json, required; structured-editor), `holidays` (json, optional; structured-editor), `assignments` (lines(employeeId:ref!,shiftCode:s!,workDate:date!), optional; line-editor). Online server authority required.
- `validate`: `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M26-F01-L** `/hr/work-calendars` — UX-LIST-01. Columns: name, branchId, startsOn, endsOn, status; filters: branchId, status
- **M26-F01-D** `/hr/work-calendars/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: name, branchId, startsOn, status; permitted actions: edit-draft, validate, submit, approve
- **M26-F01-A** `/hr/work-calendars/:id/actions/:action` — UX-FORM-01. Create: `/hr/work-calendars/new`; action forms: create, edit-draft, validate, submit, approve

#### API operations
- `GET /api/v1/hr/work-calendars` — permission `work-calendars:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/hr/work-calendars/{id}` — permission `work-calendars:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/hr/work-calendars` — permission `work-calendars:create`. Payload fields: branchId, name, startsOn, endsOn, shiftDefinitions, holidays, assignments
- `POST /api/v1/hr/work-calendars/{id}/actions/edit-draft` — permission `work-calendars:edit-draft`. Payload fields: branchId, name, startsOn, endsOn, shiftDefinitions, holidays, assignments
- `POST /api/v1/hr/work-calendars/{id}/actions/validate` — permission `work-calendars:validate`. Payload fields: notes
- `POST /api/v1/hr/work-calendars/{id}/actions/submit` — permission `work-calendars:submit`. Payload fields: notes
- `POST /api/v1/hr/work-calendars/{id}/actions/approve` — permission `work-calendars:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Check effective branch assignments and approved leave; legal working time policy version; no silent change to completed attendance

#### Acceptance cases (not executed)
- **M26-F01-T01 happy_path** — Given Authorized HR Officer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Publish roster and notify employees; read detail and audit agree, no unrelated state changes.
- **M26-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M26-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Check effective branch assignments and approved leave; legal working time policy version; no silent change to completed attendance; reject unsafe request with field/problem details and no partial posting.
- **M26-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M26-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M26-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M26-F02 — Clock-in/out and offline attendance evidence
**Primary actors:** Employee Self Service, HR Officer, Branch Manager. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/hr/attendance-events`. **Mobile:** `/(app)/hr/attendance-events` (queue). Capture append-only evidence locally; server validates; no posted balance until acknowledgement.
**Business rules:**
- Own employee or authorized kiosk
- no continuous GPS
- no fabricated time
- offline timestamp untrusted
- server recorded time preserved
- corrections separately approved

**Form and query fields:** `employeeId` (ref, required; reference-picker), `kind` (enum(CLOCK_IN/CLOCK_OUT/BREAK_START/BREAK_END), required; select), `deviceTime` (dt, required; datetime), `locationId` (ref, optional; reference-picker), `deviceId` (ref, required; reference-picker), `eventId` (uuid, required; hidden-generated)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| record | NEW → PENDING_VERIFICATION | Employee Self Service, HR Officer, Branch Manager | Capture signed event |
| verify | PENDING_VERIFICATION → VERIFIED | Employee Self Service, HR Officer, Branch Manager | Server validates enrolled device sequence and policy |
| flag | PENDING_VERIFICATION → EXCEPTION | Employee Self Service, HR Officer, Branch Manager | Record skew duplicate or schedule issue |

Action payloads:
- `record`: `employeeId` (ref, required; reference-picker), `kind` (enum(CLOCK_IN/CLOCK_OUT/BREAK_START/BREAK_END), required; select), `deviceTime` (dt, required; datetime), `locationId` (ref, optional; reference-picker), `deviceId` (ref, required; reference-picker), `eventId` (uuid, required; hidden-generated). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `verify`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `flag`: `notes` (s, optional; text). Online server authority required.

#### Screens and layout
- **M26-F02-L** `/hr/attendance-events` — UX-LIST-01. Columns: employeeId, kind, deviceTime, receivedAt, status; filters: branchId, status
- **M26-F02-D** `/hr/attendance-events/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: employeeId, kind, deviceTime, status; permitted actions: verify, flag
- **M26-F02-A** `/hr/attendance-events/:id/actions/:action` — UX-FORM-01. Create: `/hr/attendance-events/new`; action forms: record

#### API operations
- `GET /api/v1/hr/attendance-events` — permission `attendance-events:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/hr/attendance-events/{id}` — permission `attendance-events:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/hr/attendance-events` — permission `attendance-events:record`. Payload fields: employeeId, kind, deviceTime, locationId, deviceId, eventId

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Own employee or authorized kiosk; no continuous GPS; no fabricated time; offline timestamp untrusted; server recorded time preserved; corrections separately approved

#### Acceptance cases (not executed)
- **M26-F02-T01 happy_path** — Given Authorized Employee Self Service with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record skew duplicate or schedule issue; read detail and audit agree, no unrelated state changes.
- **M26-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M26-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Own employee or authorized kiosk; no continuous GPS; no fabricated time; offline timestamp untrusted; server recorded time preserved; corrections separately approved; reject unsafe request with field/problem details and no partial posting.
- **M26-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M26-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.

### M26-F03 — Attendance corrections overtime and payroll freeze
**Primary actors:** Employee Self Service, HR Officer, Branch Manager. **Eligible reviewers:** HR Manager, Branch Manager.
**Web:** `/hr/timesheets`. **Mobile:** `/(app)/hr/timesheets` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- No self-approval
- overtime bounded by verified policy
- corrections reference original events
- frozen timesheet changed only by reviewed adjustment

**Form and query fields:** `employeeId` (ref, required; reference-picker), `periodStart` (date, required; date), `periodEnd` (date, required; date), `lines` (lines(workDate:date!,regularHours:decimal!,overtimeHours:decimal,reason:s), required; line-editor), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Employee Self Service, HR Officer, Branch Manager | Compile verified attendance and corrections |
| edit-draft | DRAFT → DRAFT | Employee Self Service, HR Officer, Branch Manager | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Employee Self Service, HR Officer, Branch Manager | Check schedule overtime and absence |
| approve | REVIEW → APPROVED | HR Manager, Branch Manager | Approve payable hours |
| freeze | APPROVED → FROZEN | HR Manager, Payroll Officer | Lock for payroll snapshot |

Action payloads:
- `create`: `employeeId` (ref, required; reference-picker), `periodStart` (date, required; date), `periodEnd` (date, required; date), `lines` (lines(workDate:date!,regularHours:decimal!,overtimeHours:decimal,reason:s), required; line-editor), `evidence` (attachment, optional; secure-file-upload). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `employeeId` (ref, required; reference-picker), `periodStart` (date, required; date), `periodEnd` (date, required; date), `lines` (lines(workDate:date!,regularHours:decimal!,overtimeHours:decimal,reason:s), required; line-editor), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `freeze`: `notes` (s, optional; text). Online server authority required.

#### Screens and layout
- **M26-F03-L** `/hr/timesheets` — UX-LIST-01. Columns: employeeId, periodStart, periodEnd, totalHours, status; filters: branchId, status
- **M26-F03-D** `/hr/timesheets/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: employeeId, periodStart, periodEnd, status; permitted actions: edit-draft, submit, approve, freeze
- **M26-F03-A** `/hr/timesheets/:id/actions/:action` — UX-FORM-01. Create: `/hr/timesheets/new`; action forms: create, edit-draft, submit, approve, freeze

#### API operations
- `GET /api/v1/hr/timesheets` — permission `timesheets:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/hr/timesheets/{id}` — permission `timesheets:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/hr/timesheets` — permission `timesheets:create`. Payload fields: employeeId, periodStart, periodEnd, lines, evidence
- `POST /api/v1/hr/timesheets/{id}/actions/edit-draft` — permission `timesheets:edit-draft`. Payload fields: employeeId, periodStart, periodEnd, lines, evidence
- `POST /api/v1/hr/timesheets/{id}/actions/submit` — permission `timesheets:submit`. Payload fields: notes
- `POST /api/v1/hr/timesheets/{id}/actions/approve` — permission `timesheets:approve`. Payload fields: reason, evidence
- `POST /api/v1/hr/timesheets/{id}/actions/freeze` — permission `timesheets:freeze`. Payload fields: notes

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No self-approval; overtime bounded by verified policy; corrections reference original events; frozen timesheet changed only by reviewed adjustment

#### Acceptance cases (not executed)
- **M26-F03-T01 happy_path** — Given Authorized Employee Self Service with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Lock for payroll snapshot; read detail and audit agree, no unrelated state changes.
- **M26-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M26-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No self-approval; overtime bounded by verified policy; corrections reference original events; frozen timesheet changed only by reviewed adjustment; reject unsafe request with field/problem details and no partial posting.
- **M26-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M26-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M26-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M26-F04 — Leave entitlement accrual and carryover
**Primary actors:** HR Manager. **Eligible reviewers:** Owner.
**Web:** `/hr/leave-policies`. **Mobile:** `/(app)/hr/leave-policies` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No invented statutory minimums
- accrual journal idempotent
- past approved leave retains rule version
- medical evidence restricted

**Form and query fields:** `leaveType` (s, required; text), `effectiveDate` (date, required; date), `eligibility` (json, required; structured-editor), `accrualRule` (json, required; structured-editor), `carryoverRule` (json, optional; structured-editor), `cap` (decimal, optional; decimal), `evidence` (attachment, required; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | HR Manager | Configure employment-policy entitlement |
| edit-draft | DRAFT → DRAFT | HR Manager | Update only draft fields with optimistic version; record change history; no posting. |
| validate | DRAFT → VALIDATED | HR Manager | Test accrual and rounding |
| submit | VALIDATED → REVIEW | HR Manager | Validate legal basis |
| approve | REVIEW → ACTIVE | Owner | Activate effective policy |

Action payloads:
- `create`: `leaveType` (s, required; text), `effectiveDate` (date, required; date), `eligibility` (json, required; structured-editor), `accrualRule` (json, required; structured-editor), `carryoverRule` (json, optional; structured-editor), `cap` (decimal, optional; decimal), `evidence` (attachment, required; secure-file-upload). Online server authority required.
- `edit-draft`: `leaveType` (s, required; text), `effectiveDate` (date, required; date), `eligibility` (json, required; structured-editor), `accrualRule` (json, required; structured-editor), `carryoverRule` (json, optional; structured-editor), `cap` (decimal, optional; decimal), `evidence` (attachment, required; secure-file-upload). Online server authority required.
- `validate`: `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M26-F04-L** `/hr/leave-policies` — UX-LIST-01. Columns: leaveType, effectiveDate, status; filters: status
- **M26-F04-D** `/hr/leave-policies/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: leaveType, effectiveDate, status, status; permitted actions: edit-draft, validate, submit, approve
- **M26-F04-A** `/hr/leave-policies/:id/actions/:action` — UX-FORM-01. Create: `/hr/leave-policies/new`; action forms: create, edit-draft, validate, submit, approve

#### API operations
- `GET /api/v1/hr/leave-policies` — permission `leave-policies:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/hr/leave-policies/{id}` — permission `leave-policies:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/hr/leave-policies` — permission `leave-policies:create`. Payload fields: leaveType, effectiveDate, eligibility, accrualRule, carryoverRule, cap, evidence
- `POST /api/v1/hr/leave-policies/{id}/actions/edit-draft` — permission `leave-policies:edit-draft`. Payload fields: leaveType, effectiveDate, eligibility, accrualRule, carryoverRule, cap, evidence
- `POST /api/v1/hr/leave-policies/{id}/actions/validate` — permission `leave-policies:validate`. Payload fields: notes
- `POST /api/v1/hr/leave-policies/{id}/actions/submit` — permission `leave-policies:submit`. Payload fields: notes
- `POST /api/v1/hr/leave-policies/{id}/actions/approve` — permission `leave-policies:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No invented statutory minimums; accrual journal idempotent; past approved leave retains rule version; medical evidence restricted

#### Acceptance cases (not executed)
- **M26-F04-T01 happy_path** — Given Authorized HR Manager with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Activate effective policy; read detail and audit agree, no unrelated state changes.
- **M26-F04-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M26-F04-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No invented statutory minimums; accrual journal idempotent; past approved leave retains rule version; medical evidence restricted; reject unsafe request with field/problem details and no partial posting.
- **M26-F04-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M26-F04-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M26-F04-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M26-F05 — Leave request approval cancellation
**Primary actors:** Employee Self Service, HR Officer. **Eligible reviewers:** Branch Manager, HR Manager.
**Web:** `/hr/leave-requests`. **Mobile:** `/(app)/hr/leave-requests` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- Own request unless HR authorized
- no overlapping leave
- no negative entitlement unless reviewed policy
- medical detail not visible to supervisor by default

**Form and query fields:** `employeeId` (ref, required; reference-picker), `leaveTypeId` (ref, required; reference-picker), `startDate` (date, required; date), `endDate` (date, required; date), `partialDay` (enum(NONE/AM/PM), optional; select), `reason` (s, optional; text), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Employee Self Service, HR Officer | Check projected entitlement and schedule |
| edit-draft | DRAFT → DRAFT | Employee Self Service, HR Officer | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Employee Self Service, HR Officer | Reserve eligible entitlement |
| approve | REVIEW → APPROVED | Branch Manager, HR Manager | Deduct entitlement and update roster |
| reject | REVIEW → REJECTED | Branch Manager, HR Manager | Release reservation |
| cancel | DRAFT, REVIEW → CANCELLED | Employee Self Service, HR Officer | Release pending entitlement |
| request-cancel | APPROVED → CANCELLATION_REVIEW | Employee Self Service, HR Officer | Request cancellation of approved leave |
| cancel-approved | CANCELLATION_REVIEW → CANCELLED | HR Manager, Branch Manager | Restore approved entitlement under reviewed policy |

Action payloads:
- `create`: `employeeId` (ref, required; reference-picker), `leaveTypeId` (ref, required; reference-picker), `startDate` (date, required; date), `endDate` (date, required; date), `partialDay` (enum(NONE/AM/PM), optional; select), `reason` (s, optional; text), `evidence` (attachment, optional; secure-file-upload). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `employeeId` (ref, required; reference-picker), `leaveTypeId` (ref, required; reference-picker), `startDate` (date, required; date), `endDate` (date, required; date), `partialDay` (enum(NONE/AM/PM), optional; select), `reason` (s, optional; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `reject`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `cancel`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `request-cancel`: `reason` (s, required; text). Online server authority required.
- `cancel-approved`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M26-F05-L** `/hr/leave-requests` — UX-LIST-01. Columns: employeeId, leaveTypeId, startDate, endDate, status; filters: branchId, status
- **M26-F05-D** `/hr/leave-requests/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: employeeId, leaveTypeId, startDate, status; permitted actions: edit-draft, submit, approve, reject, cancel, request-cancel, cancel-approved
- **M26-F05-A** `/hr/leave-requests/:id/actions/:action` — UX-FORM-01. Create: `/hr/leave-requests/new`; action forms: create, edit-draft, submit, approve, reject, cancel, request-cancel, cancel-approved

#### API operations
- `GET /api/v1/hr/leave-requests` — permission `leave-requests:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/hr/leave-requests/{id}` — permission `leave-requests:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/hr/leave-requests` — permission `leave-requests:create`. Payload fields: employeeId, leaveTypeId, startDate, endDate, partialDay, reason, evidence
- `POST /api/v1/hr/leave-requests/{id}/actions/edit-draft` — permission `leave-requests:edit-draft`. Payload fields: employeeId, leaveTypeId, startDate, endDate, partialDay, reason, evidence
- `POST /api/v1/hr/leave-requests/{id}/actions/submit` — permission `leave-requests:submit`. Payload fields: notes
- `POST /api/v1/hr/leave-requests/{id}/actions/approve` — permission `leave-requests:approve`. Payload fields: reason, evidence
- `POST /api/v1/hr/leave-requests/{id}/actions/reject` — permission `leave-requests:reject`. Payload fields: reason, evidence
- `POST /api/v1/hr/leave-requests/{id}/actions/cancel` — permission `leave-requests:cancel`. Payload fields: reason, evidence
- `POST /api/v1/hr/leave-requests/{id}/actions/request-cancel` — permission `leave-requests:request-cancel`. Payload fields: reason
- `POST /api/v1/hr/leave-requests/{id}/actions/cancel-approved` — permission `leave-requests:cancel-approved`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Own request unless HR authorized; no overlapping leave; no negative entitlement unless reviewed policy; medical detail not visible to supervisor by default

#### Acceptance cases (not executed)
- **M26-F05-T01 happy_path** — Given Authorized Employee Self Service with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Restore approved entitlement under reviewed policy; read detail and audit agree, no unrelated state changes.
- **M26-F05-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M26-F05-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Own request unless HR authorized; no overlapping leave; no negative entitlement unless reviewed policy; medical detail not visible to supervisor by default; reject unsafe request with field/problem details and no partial posting.
- **M26-F05-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M26-F05-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M26-F05-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M26-F05-T-REJECT maker_checker** — Given Maker also has reviewer role; when Maker attempts reject directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M26-F05-T-CANCEL-APPROVED maker_checker** — Given Maker also has reviewer role; when Maker attempts cancel-approved directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M27 — Payroll & Statutory Contributions
**Baseline workflow:** Freeze approved attendance and pay inputs → calculate draft → verify rules and exceptions → HR/payroll maker submits → independent Finance reviewer → independent authorized approver → finalize/post GL once → separately authorize payout → reconcile provider/bank → issue restricted payslips → remit and reconcile statutory liabilities.
**Retained feature requirements:**
- Effective-dated pay components, salaries, allowances, benefits, overtime, bonuses, commission on eligible approved net sales, arrears, pro-rata, deductions, advances/loans, final pay
- Cameroon CNPS employer/employee contribution bases, ceilings, risk classes and category rules, IRPP withholding, CAC and other applicable statutory levies; versioned official-source rule packs with precision, rounding and effective dates
- Payroll preview, exception queue, independent review and approval, immutable finalized batch, approved correction/arrears batch, payroll journal and branch/cost-centre allocation
- Individual payslips, employee payment status, bank or mobile money batch export with beneficiary verification and independent authorization, partial/failed payment handling
- Statutory declarations, remittance obligations, payment reconciliation, CNPS/IRPP schedules and accountant-approved export; no claimed live authority integration without approved access

### M27-F01 — Salary components commissions advances and loans
**Primary actors:** Payroll Officer, HR Manager. **Eligible reviewers:** HR Manager, Owner, Finance.
**Web:** `/payroll/compensation-plans`. **Mobile:** `/(app)/payroll/compensation-plans` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No arbitrary code formula
- no retroactive overwrite
- employee advance disbursement through treasury
- lawful deductions only
- compensation restricted

**Form and query fields:** `employeeId` (ref, required; reference-picker), `effectiveDate` (date, required; date), `components` (lines(componentCode:s!,kind:enum(EARNING/DEDUCTION/EMPLOYER_COST)!,amount:money,formulaRef:s), required; line-editor), `repaymentSchedule` (json, optional; structured-editor), `evidence` (attachment, required; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Payroll Officer, HR Manager | Define effective compensation and deductions |
| edit-draft | DRAFT → DRAFT | Payroll Officer, HR Manager | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Payroll Officer, HR Manager | Check contract commission eligibility and lawful limits |
| approve | REVIEW → ACTIVE | HR Manager, Owner, Finance | Activate version for payroll |

Action payloads:
- `create`: `employeeId` (ref, required; reference-picker), `effectiveDate` (date, required; date), `components` (lines(componentCode:s!,kind:enum(EARNING/DEDUCTION/EMPLOYER_COST)!,amount:money,formulaRef:s), required; line-editor), `repaymentSchedule` (json, optional; structured-editor), `evidence` (attachment, required; secure-file-upload). Online server authority required.
- `edit-draft`: `employeeId` (ref, required; reference-picker), `effectiveDate` (date, required; date), `components` (lines(componentCode:s!,kind:enum(EARNING/DEDUCTION/EMPLOYER_COST)!,amount:money,formulaRef:s), required; line-editor), `repaymentSchedule` (json, optional; structured-editor), `evidence` (attachment, required; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M27-F01-L** `/payroll/compensation-plans` — UX-LIST-01. Columns: employeeId, effectiveDate, status; filters: branchId, status
- **M27-F01-D** `/payroll/compensation-plans/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: employeeId, effectiveDate, status, status; permitted actions: edit-draft, submit, approve
- **M27-F01-A** `/payroll/compensation-plans/:id/actions/:action` — UX-FORM-01. Create: `/payroll/compensation-plans/new`; action forms: create, edit-draft, submit, approve

#### API operations
- `GET /api/v1/payroll/compensation-plans` — permission `compensation-plans:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/payroll/compensation-plans/{id}` — permission `compensation-plans:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/payroll/compensation-plans` — permission `compensation-plans:create`. Payload fields: employeeId, effectiveDate, components, repaymentSchedule, evidence
- `POST /api/v1/payroll/compensation-plans/{id}/actions/edit-draft` — permission `compensation-plans:edit-draft`. Payload fields: employeeId, effectiveDate, components, repaymentSchedule, evidence
- `POST /api/v1/payroll/compensation-plans/{id}/actions/submit` — permission `compensation-plans:submit`. Payload fields: notes
- `POST /api/v1/payroll/compensation-plans/{id}/actions/approve` — permission `compensation-plans:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No arbitrary code formula; no retroactive overwrite; employee advance disbursement through treasury; lawful deductions only; compensation restricted

#### Acceptance cases (not executed)
- **M27-F01-T01 happy_path** — Given Authorized Payroll Officer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Activate version for payroll; read detail and audit agree, no unrelated state changes.
- **M27-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M27-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No arbitrary code formula; no retroactive overwrite; employee advance disbursement through treasury; lawful deductions only; compensation restricted; reject unsafe request with field/problem details and no partial posting.
- **M27-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M27-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M27-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M27-F02 — Cameroon statutory payroll rules
**Primary actors:** Payroll Officer, HR Manager, Accountant. **Eligible reviewers:** Accountant, Owner.
**Web:** `/payroll/payroll-rule-packs`. **Mobile:** `/(app)/payroll/payroll-rule-packs` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No hardcoded or invented rates
- ceilings risk classes and bases effective-dated
- missing verified pack blocks live payroll
- demo pack explicitly nonproduction

**Form and query fields:** `jurisdiction` (enum(CM), required; select), `versionLabel` (s, required; text), `effectiveFrom` (date, required; date), `effectiveTo` (date, optional; date), `rules` (json, required; structured-editor), `officialSources` (attachment, required; secure-file-upload), `testCases` (attachment, required; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Payroll Officer, HR Manager, Accountant | Capture CNPS IRPP CAC and other applicable rules |
| edit-draft | DRAFT → DRAFT | Payroll Officer, HR Manager, Accountant | Update only draft fields with optimistic version; record change history; no posting. |
| validate | DRAFT → VALIDATED | Payroll Officer, HR Manager, Accountant | Run independent reference calculations |
| submit | VALIDATED → REVIEW | Payroll Officer, HR Manager, Accountant | Review official sources and applicability |
| approve | REVIEW → ACTIVE | Accountant, Owner | Activate signed rule version |

Action payloads:
- `create`: `jurisdiction` (enum(CM), required; select), `versionLabel` (s, required; text), `effectiveFrom` (date, required; date), `effectiveTo` (date, optional; date), `rules` (json, required; structured-editor), `officialSources` (attachment, required; secure-file-upload), `testCases` (attachment, required; secure-file-upload). Online server authority required.
- `edit-draft`: `jurisdiction` (enum(CM), required; select), `versionLabel` (s, required; text), `effectiveFrom` (date, required; date), `effectiveTo` (date, optional; date), `rules` (json, required; structured-editor), `officialSources` (attachment, required; secure-file-upload), `testCases` (attachment, required; secure-file-upload). Online server authority required.
- `validate`: `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M27-F02-L** `/payroll/payroll-rule-packs` — UX-LIST-01. Columns: versionLabel, effectiveFrom, effectiveTo, status; filters: status
- **M27-F02-D** `/payroll/payroll-rule-packs/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: versionLabel, effectiveFrom, effectiveTo, status; permitted actions: edit-draft, validate, submit, approve
- **M27-F02-A** `/payroll/payroll-rule-packs/:id/actions/:action` — UX-FORM-01. Create: `/payroll/payroll-rule-packs/new`; action forms: create, edit-draft, validate, submit, approve

#### API operations
- `GET /api/v1/payroll/payroll-rule-packs` — permission `payroll-rule-packs:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/payroll/payroll-rule-packs/{id}` — permission `payroll-rule-packs:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/payroll/payroll-rule-packs` — permission `payroll-rule-packs:create`. Payload fields: jurisdiction, versionLabel, effectiveFrom, effectiveTo, rules, officialSources, testCases
- `POST /api/v1/payroll/payroll-rule-packs/{id}/actions/edit-draft` — permission `payroll-rule-packs:edit-draft`. Payload fields: jurisdiction, versionLabel, effectiveFrom, effectiveTo, rules, officialSources, testCases
- `POST /api/v1/payroll/payroll-rule-packs/{id}/actions/validate` — permission `payroll-rule-packs:validate`. Payload fields: notes
- `POST /api/v1/payroll/payroll-rule-packs/{id}/actions/submit` — permission `payroll-rule-packs:submit`. Payload fields: notes
- `POST /api/v1/payroll/payroll-rule-packs/{id}/actions/approve` — permission `payroll-rule-packs:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No hardcoded or invented rates; ceilings risk classes and bases effective-dated; missing verified pack blocks live payroll; demo pack explicitly nonproduction

#### Acceptance cases (not executed)
- **M27-F02-T01 happy_path** — Given Authorized Payroll Officer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Activate signed rule version; read detail and audit agree, no unrelated state changes.
- **M27-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M27-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No hardcoded or invented rates; ceilings risk classes and bases effective-dated; missing verified pack blocks live payroll; demo pack explicitly nonproduction; reject unsafe request with field/problem details and no partial posting.
- **M27-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M27-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M27-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M27-F03 — Payroll calculation verification approval posting
**Primary actors:** Payroll Officer. **Eligible reviewers:** HR Manager, Accountant, Owner.
**Web:** `/payroll/payroll-runs`. **Mobile:** `/(app)/payroll/payroll-runs` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Separate preparer HR finance and final authorizer
- no unverified pack
- no duplicate regular run for employee period
- totals exact
- correction linked and period lock honored

**Form and query fields:** `periodId` (ref, required; reference-picker), `branchIds` (ref[], required; multi-reference-picker), `payDate` (date, required; date), `rulePackId` (ref, required; reference-picker), `runType` (enum(REGULAR/CORRECTION/FINAL), required; select), `correctionOfId` (ref, optional; reference-picker)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Payroll Officer | Snapshot eligible contracts attendance compensation and rule versions |
| edit-draft | DRAFT → DRAFT | Payroll Officer | Update only draft fields with optimistic version; record change history; no posting. |
| calculate | DRAFT → CALCULATED | Payroll Officer | Calculate gross net employer cost and exceptions |
| submit | CALCULATED → HR_REVIEW | Payroll Officer | Review employees and changes |
| hr-review | HR_REVIEW → HR_VERIFIED | HR Manager | HR manager independently verifies frozen employee changes |
| verify | HR_VERIFIED → FINANCE_REVIEW | Accountant, Finance | Independently reconcile payroll and liabilities |
| approve | FINANCE_REVIEW → APPROVED | Owner | Management freezes approved batch |
| post | APPROVED → POSTED | Accountant | Post salary journal once and issue payslips |

Action payloads:
- `create`: `periodId` (ref, required; reference-picker), `branchIds` (ref[], required; multi-reference-picker), `payDate` (date, required; date), `rulePackId` (ref, required; reference-picker), `runType` (enum(REGULAR/CORRECTION/FINAL), required; select), `correctionOfId` (ref, optional; reference-picker). Online server authority required.
- `edit-draft`: `periodId` (ref, required; reference-picker), `branchIds` (ref[], required; multi-reference-picker), `payDate` (date, required; date), `rulePackId` (ref, required; reference-picker), `runType` (enum(REGULAR/CORRECTION/FINAL), required; select), `correctionOfId` (ref, optional; reference-picker). Online server authority required.
- `calculate`: `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `hr-review`: `reviewEvidence` (attachment, required; secure-file-upload), `notes` (s, optional; text). Independent reviewer required. Online server authority required.
- `verify`: `reconciliationEvidence` (attachment, required; secure-file-upload), `notes` (s, optional; text). Independent reviewer required. Online server authority required.
- `approve`: `hrReviewId` (ref, required; reference-picker), `financeReviewId` (ref, required; reference-picker), `reason` (s, optional; text). Independent reviewer required. Online server authority required.
- `post`: `notes` (s, optional; text). Online server authority required.

#### Screens and layout
- **M27-F03-L** `/payroll/payroll-runs` — UX-LIST-01. Columns: periodId, runType, employeeCount, grossTotal, netTotal, status; filters: periodId, status
- **M27-F03-D** `/payroll/payroll-runs/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: periodId, runType, employeeCount, status; permitted actions: edit-draft, calculate, submit, hr-review, verify, approve, post
- **M27-F03-A** `/payroll/payroll-runs/:id/actions/:action` — UX-FORM-01. Create: `/payroll/payroll-runs/new`; action forms: create, edit-draft, calculate, submit, hr-review, verify, approve

#### API operations
- `GET /api/v1/payroll/payroll-runs` — permission `payroll-runs:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/payroll/payroll-runs/{id}` — permission `payroll-runs:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/payroll/payroll-runs` — permission `payroll-runs:create`. Payload fields: periodId, branchIds, payDate, rulePackId, runType, correctionOfId
- `POST /api/v1/payroll/payroll-runs/{id}/actions/edit-draft` — permission `payroll-runs:edit-draft`. Payload fields: periodId, branchIds, payDate, rulePackId, runType, correctionOfId
- `POST /api/v1/payroll/payroll-runs/{id}/actions/calculate` — permission `payroll-runs:calculate`. Payload fields: notes
- `POST /api/v1/payroll/payroll-runs/{id}/actions/submit` — permission `payroll-runs:submit`. Payload fields: notes
- `POST /api/v1/payroll/payroll-runs/{id}/actions/hr-review` — permission `payroll-runs:hr-review`. Payload fields: reviewEvidence, notes
- `POST /api/v1/payroll/payroll-runs/{id}/actions/verify` — permission `payroll-runs:verify`. Payload fields: reconciliationEvidence, notes
- `POST /api/v1/payroll/payroll-runs/{id}/actions/approve` — permission `payroll-runs:approve`. Payload fields: hrReviewId, financeReviewId, reason

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Separate preparer HR finance and final authorizer; no unverified pack; no duplicate regular run for employee period; totals exact; correction linked and period lock honored

#### Acceptance cases (not executed)
- **M27-F03-T01 happy_path** — Given Authorized Payroll Officer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Post salary journal once and issue payslips; read detail and audit agree, no unrelated state changes.
- **M27-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M27-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Separate preparer HR finance and final authorizer; no unverified pack; no duplicate regular run for employee period; totals exact; correction linked and period lock honored; reject unsafe request with field/problem details and no partial posting.
- **M27-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M27-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M27-F03-T-HR-REVIEW maker_checker** — Given Maker also has reviewer role; when Maker attempts hr-review directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M27-F03-T-VERIFY maker_checker** — Given Maker also has reviewer role; when Maker attempts verify directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M27-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M27-F04 — Individual payslips and payment status
**Primary actors:** Employee Self Service, Payroll Officer, HR Manager, Finance. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/payroll/payslips`. **Mobile:** `/(app)/payroll/payslips` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Employee own payslip only
- no payroll aggregate to ESS
- finance sees necessary fields only
- download auth and no shared offline cache

**Form and query fields:** `employeeId` (ref, optional; reference-picker), `periodId` (ref, optional; reference-picker), `runId` (ref, optional; reference-picker)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| query | ANY_AUTHORIZED → VIEW | Employee Self Service, Payroll Officer, HR Manager, Finance | Read approved payslip and actual payment status |

Action payloads:
- `query`: `employeeId` (ref, optional; reference-picker), `periodId` (ref, optional; reference-picker), `runId` (ref, optional; reference-picker). Online server authority required.

#### Screens and layout
- **M27-F04-L** `/payroll/payslips` — UX-LIST-01. Columns: periodId, grossPay, deductions, netPay, paymentStatus; filters: periodId
- **M27-F04-D** `/payroll/payslips/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: periodId, grossPay, deductions; permitted actions: 

#### API operations
- `GET /api/v1/payroll/payslips` — permission `payslips:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/payroll/payslips/{id}` — permission `payslips:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness

#### Data ownership and validation
Read projection from owning domain; no independent balance or transaction table
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Employee own payslip only; no payroll aggregate to ESS; finance sees necessary fields only; download auth and no shared offline cache

#### Acceptance cases (not executed)
- **M27-F04-T01 happy_path** — Given Authorized Employee Self Service with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Read approved payslip and actual payment status; read detail and audit agree, no unrelated state changes.
- **M27-F04-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M27-F04-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Employee own payslip only; no payroll aggregate to ESS; finance sees necessary fields only; download auth and no shared offline cache; reject unsafe request with field/problem details and no partial posting.
- **M27-F04-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.

### M27-F05 — Payroll statutory schedules and payment obligations
**Primary actors:** Payroll Officer, Finance, Accountant. **Eligible reviewers:** Accountant, Owner.
**Web:** `/payroll/payroll-remittances`. **Mobile:** `/(app)/payroll/payroll-remittances` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No payment marked settled until treasury evidence
- no fake authority connection
- access restricted
- correction version retained

**Form and query fields:** `runId` (ref, required; reference-picker), `authorityType` (enum(CNPS/DGI/OTHER), required; select), `periodId` (ref, required; reference-picker), `dueDate` (date, required; date), `scheduleEdition` (s, required; text), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Payroll Officer, Finance, Accountant | Generate contribution and tax schedule from posted payroll |
| edit-draft | DRAFT → DRAFT | Payroll Officer, Finance, Accountant | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Payroll Officer, Finance, Accountant | Reconcile amounts to liabilities |
| approve | REVIEW → APPROVED | Accountant, Owner | Freeze declaration and treasury payment proposal |
| record-filing | APPROVED → FILED | Accountant, Owner | Record real authority acknowledgement |
| reconcile | FILED → CLOSED | Payroll Officer, Finance, Accountant | Reconcile confirmed remittance |

Action payloads:
- `create`: `runId` (ref, required; reference-picker), `authorityType` (enum(CNPS/DGI/OTHER), required; select), `periodId` (ref, required; reference-picker), `dueDate` (date, required; date), `scheduleEdition` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `edit-draft`: `runId` (ref, required; reference-picker), `authorityType` (enum(CNPS/DGI/OTHER), required; select), `periodId` (ref, required; reference-picker), `dueDate` (date, required; date), `scheduleEdition` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `record-filing`: `authorityReference` (s, required; text), `filedAt` (dt, required; datetime), `evidence` (attachment, required; secure-file-upload). Independent reviewer required. Online server authority required.
- `reconcile`: `settlementIds` (ref[], required; multi-reference-picker), `evidence` (attachment, required; secure-file-upload). Online server authority required.

#### Screens and layout
- **M27-F05-L** `/payroll/payroll-remittances` — UX-LIST-01. Columns: runId, authorityType, dueDate, amount, status; filters: authorityType, status
- **M27-F05-D** `/payroll/payroll-remittances/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: runId, authorityType, dueDate, status; permitted actions: edit-draft, submit, approve, record-filing, reconcile
- **M27-F05-A** `/payroll/payroll-remittances/:id/actions/:action` — UX-FORM-01. Create: `/payroll/payroll-remittances/new`; action forms: create, edit-draft, submit, approve, record-filing, reconcile

#### API operations
- `GET /api/v1/payroll/payroll-remittances` — permission `payroll-remittances:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/payroll/payroll-remittances/{id}` — permission `payroll-remittances:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/payroll/payroll-remittances` — permission `payroll-remittances:create`. Payload fields: runId, authorityType, periodId, dueDate, scheduleEdition, evidence
- `POST /api/v1/payroll/payroll-remittances/{id}/actions/edit-draft` — permission `payroll-remittances:edit-draft`. Payload fields: runId, authorityType, periodId, dueDate, scheduleEdition, evidence
- `POST /api/v1/payroll/payroll-remittances/{id}/actions/submit` — permission `payroll-remittances:submit`. Payload fields: notes
- `POST /api/v1/payroll/payroll-remittances/{id}/actions/approve` — permission `payroll-remittances:approve`. Payload fields: reason, evidence
- `POST /api/v1/payroll/payroll-remittances/{id}/actions/record-filing` — permission `payroll-remittances:record-filing`. Payload fields: authorityReference, filedAt, evidence
- `POST /api/v1/payroll/payroll-remittances/{id}/actions/reconcile` — permission `payroll-remittances:reconcile`. Payload fields: settlementIds, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No payment marked settled until treasury evidence; no fake authority connection; access restricted; correction version retained

#### Acceptance cases (not executed)
- **M27-F05-T01 happy_path** — Given Authorized Payroll Officer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Reconcile confirmed remittance; read detail and audit agree, no unrelated state changes.
- **M27-F05-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M27-F05-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No payment marked settled until treasury evidence; no fake authority connection; access restricted; correction version retained; reject unsafe request with field/problem details and no partial posting.
- **M27-F05-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M27-F05-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M27-F05-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M27-F05-T-RECORD-FILING maker_checker** — Given Maker also has reviewer role; when Maker attempts record-filing directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M28 — Recruitment, Performance & Employee Development
**Baseline workflow:** Approve vacancy → manage applicants → review and approve offer → convert hired candidate to personnel record → agree objectives → review performance → approve training/development plan.
**Retained feature requirements:**
- Position requisitions and headcount budget approval, vacancy, candidate pipeline, interviews, offers and consent/retention
- Onboarding handoff to HR; no automatic recruitment discrimination scoring; restricted notes and candidate data
- Individual goals and KPIs, review cycles, appraisal, acknowledgement and appeals, training plans, attendance, certification expiry and approved training expense
- Disciplinary case references and performance improvement plans with restricted visibility; no automatic pay deductions or termination

### M28-F01 — Headcount requisition vacancy and approval
**Primary actors:** HR Officer, Branch Manager. **Eligible reviewers:** HR Manager, Owner.
**Web:** `/hr/vacancies`. **Mobile:** `/(app)/hr/vacancies` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Positive headcount
- no recruitment without approval
- candidate privacy notice and retention

**Form and query fields:** `branchId` (ref, required; reference-picker), `positionId` (ref, required; reference-picker), `headcount` (int, required; integer), `budgetId` (ref, required; reference-picker), `description` (s, required; text), `closingDate` (date, required; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | HR Officer, Branch Manager | Request position and budget |
| edit-draft | DRAFT → DRAFT | HR Officer, Branch Manager | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | HR Officer, Branch Manager | Check headcount and role |
| approve | REVIEW → OPEN | HR Manager, Owner | Publish approved vacancy |
| close | OPEN → CLOSED | HR Manager, Owner | Close posting and retain decision |

Action payloads:
- `create`: `branchId` (ref, required; reference-picker), `positionId` (ref, required; reference-picker), `headcount` (int, required; integer), `budgetId` (ref, required; reference-picker), `description` (s, required; text), `closingDate` (date, required; date). Online server authority required.
- `edit-draft`: `branchId` (ref, required; reference-picker), `positionId` (ref, required; reference-picker), `headcount` (int, required; integer), `budgetId` (ref, required; reference-picker), `description` (s, required; text), `closingDate` (date, required; date). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `close`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M28-F01-L** `/hr/vacancies` — UX-LIST-01. Columns: positionId, branchId, headcount, closingDate, status; filters: branchId, status
- **M28-F01-D** `/hr/vacancies/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: positionId, branchId, headcount, status; permitted actions: edit-draft, submit, approve, close
- **M28-F01-A** `/hr/vacancies/:id/actions/:action` — UX-FORM-01. Create: `/hr/vacancies/new`; action forms: create, edit-draft, submit, approve, close

#### API operations
- `GET /api/v1/hr/vacancies` — permission `vacancies:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/hr/vacancies/{id}` — permission `vacancies:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/hr/vacancies` — permission `vacancies:create`. Payload fields: branchId, positionId, headcount, budgetId, description, closingDate
- `POST /api/v1/hr/vacancies/{id}/actions/edit-draft` — permission `vacancies:edit-draft`. Payload fields: branchId, positionId, headcount, budgetId, description, closingDate
- `POST /api/v1/hr/vacancies/{id}/actions/submit` — permission `vacancies:submit`. Payload fields: notes
- `POST /api/v1/hr/vacancies/{id}/actions/approve` — permission `vacancies:approve`. Payload fields: reason, evidence
- `POST /api/v1/hr/vacancies/{id}/actions/close` — permission `vacancies:close`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Positive headcount; no recruitment without approval; candidate privacy notice and retention

#### Acceptance cases (not executed)
- **M28-F01-T01 happy_path** — Given Authorized HR Officer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Close posting and retain decision; read detail and audit agree, no unrelated state changes.
- **M28-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M28-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Positive headcount; no recruitment without approval; candidate privacy notice and retention; reject unsafe request with field/problem details and no partial posting.
- **M28-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M28-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M28-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M28-F01-T-CLOSE maker_checker** — Given Maker also has reviewer role; when Maker attempts close directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M28-F02 — Candidate pipeline interviews and offers
**Primary actors:** HR Officer, HR Manager. **Eligible reviewers:** HR Manager, Branch Manager.
**Web:** `/hr/candidates`. **Mobile:** `/(app)/hr/candidates` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Human decision
- no discriminatory automation
- restricted notes and retention
- only accepted offer creates onboarding draft

**Form and query fields:** `vacancyId` (ref, required; reference-picker), `candidateName` (s, required; text), `contact` (s, required; text), `resume` (attachment, optional; secure-file-upload), `consentOrBasis` (s, required; text), `retentionUntil` (date, required; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → APPLIED | HR Officer, HR Manager | Record candidate |
| screen | APPLIED → SCREENED | HR Officer, HR Manager | Review documented job criteria |
| interview | SCREENED → INTERVIEWED | HR Officer, HR Manager | Record interview evidence |
| submit | INTERVIEWED → OFFER_REVIEW | HR Officer, HR Manager | Propose offer or rejection |
| approve | OFFER_REVIEW → OFFERED | HR Manager, Branch Manager | Issue approved offer |
| accept | OFFERED → HIRED | HR Officer, HR Manager | Hand off to M25 onboarding |
| reject | APPLIED, SCREENED, INTERVIEWED, OFFER_REVIEW, OFFERED → REJECTED | HR Manager, Branch Manager | Record decision |

Action payloads:
- `create`: `vacancyId` (ref, required; reference-picker), `candidateName` (s, required; text), `contact` (s, required; text), `resume` (attachment, optional; secure-file-upload), `consentOrBasis` (s, required; text), `retentionUntil` (date, required; date). Online server authority required.
- `screen`: `notes` (s, optional; text). Online server authority required.
- `interview`: `interviewDate` (date, required; date), `reviewNotes` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `offerDocument` (attachment, required; secure-file-upload), `proposedStartDate` (date, required; date). Independent reviewer required. Online server authority required.
- `accept`: `notes` (s, optional; text). Online server authority required.
- `reject`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M28-F02-L** `/hr/candidates` — UX-LIST-01. Columns: candidateName, vacancyId, createdAt, status; filters: vacancyId, status
- **M28-F02-D** `/hr/candidates/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: candidateName, vacancyId, createdAt, status; permitted actions: screen, interview, submit, approve, accept, reject
- **M28-F02-A** `/hr/candidates/:id/actions/:action` — UX-FORM-01. Create: `/hr/candidates/new`; action forms: create, screen, interview, submit, approve, accept, reject

#### API operations
- `GET /api/v1/hr/candidates` — permission `candidates:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/hr/candidates/{id}` — permission `candidates:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/hr/candidates` — permission `candidates:create`. Payload fields: vacancyId, candidateName, contact, resume, consentOrBasis, retentionUntil
- `POST /api/v1/hr/candidates/{id}/actions/screen` — permission `candidates:screen`. Payload fields: notes
- `POST /api/v1/hr/candidates/{id}/actions/interview` — permission `candidates:interview`. Payload fields: interviewDate, reviewNotes, evidence
- `POST /api/v1/hr/candidates/{id}/actions/submit` — permission `candidates:submit`. Payload fields: notes
- `POST /api/v1/hr/candidates/{id}/actions/approve` — permission `candidates:approve`. Payload fields: offerDocument, proposedStartDate
- `POST /api/v1/hr/candidates/{id}/actions/accept` — permission `candidates:accept`. Payload fields: notes
- `POST /api/v1/hr/candidates/{id}/actions/reject` — permission `candidates:reject`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Human decision; no discriminatory automation; restricted notes and retention; only accepted offer creates onboarding draft

#### Acceptance cases (not executed)
- **M28-F02-T01 happy_path** — Given Authorized HR Officer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record decision; read detail and audit agree, no unrelated state changes.
- **M28-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M28-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Human decision; no discriminatory automation; restricted notes and retention; only accepted offer creates onboarding draft; reject unsafe request with field/problem details and no partial posting.
- **M28-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M28-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M28-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M28-F02-T-REJECT maker_checker** — Given Maker also has reviewer role; when Maker attempts reject directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M28-F03 — Goals performance review and appeals
**Primary actors:** Employee Self Service, Branch Manager, HR Officer. **Eligible reviewers:** HR Manager, Branch Manager.
**Web:** `/hr/appraisals`. **Mobile:** `/(app)/hr/appraisals` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- Weights sum to configured total
- acknowledgement not forced agreement
- no automated compensation or termination
- HR privacy scope

**Form and query fields:** `employeeId` (ref, required; reference-picker), `periodId` (ref, required; reference-picker), `goals` (lines(goal:s!,target:s!,weight:decimal!), required; line-editor), `reviewNotes` (s, optional; text), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Employee Self Service, Branch Manager, HR Officer | Agree objectives and criteria |
| edit-draft | DRAFT → DRAFT | Employee Self Service, Branch Manager, HR Officer | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Employee Self Service, Branch Manager, HR Officer | Capture self and supervisor assessments |
| approve | REVIEW → APPROVED | HR Manager, Branch Manager | Finalize reviewed appraisal |
| acknowledge | APPROVED → CLOSED | Employee Self Service, Branch Manager, HR Officer | Record employee acknowledgement or appeal link |

Action payloads:
- `create`: `employeeId` (ref, required; reference-picker), `periodId` (ref, required; reference-picker), `goals` (lines(goal:s!,target:s!,weight:decimal!), required; line-editor), `reviewNotes` (s, optional; text), `evidence` (attachment, optional; secure-file-upload). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `employeeId` (ref, required; reference-picker), `periodId` (ref, required; reference-picker), `goals` (lines(goal:s!,target:s!,weight:decimal!), required; line-editor), `reviewNotes` (s, optional; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `acknowledge`: `employeeResponse` (s, required; text), `appealRequested` (bool, required; checkbox). Online server authority required.

#### Screens and layout
- **M28-F03-L** `/hr/appraisals` — UX-LIST-01. Columns: employeeId, periodId, status; filters: branchId, periodId, status
- **M28-F03-D** `/hr/appraisals/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: employeeId, periodId, status, status; permitted actions: edit-draft, submit, approve, acknowledge
- **M28-F03-A** `/hr/appraisals/:id/actions/:action` — UX-FORM-01. Create: `/hr/appraisals/new`; action forms: create, edit-draft, submit, approve, acknowledge

#### API operations
- `GET /api/v1/hr/appraisals` — permission `appraisals:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/hr/appraisals/{id}` — permission `appraisals:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/hr/appraisals` — permission `appraisals:create`. Payload fields: employeeId, periodId, goals, reviewNotes, evidence
- `POST /api/v1/hr/appraisals/{id}/actions/edit-draft` — permission `appraisals:edit-draft`. Payload fields: employeeId, periodId, goals, reviewNotes, evidence
- `POST /api/v1/hr/appraisals/{id}/actions/submit` — permission `appraisals:submit`. Payload fields: notes
- `POST /api/v1/hr/appraisals/{id}/actions/approve` — permission `appraisals:approve`. Payload fields: reason, evidence
- `POST /api/v1/hr/appraisals/{id}/actions/acknowledge` — permission `appraisals:acknowledge`. Payload fields: employeeResponse, appealRequested

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Weights sum to configured total; acknowledgement not forced agreement; no automated compensation or termination; HR privacy scope

#### Acceptance cases (not executed)
- **M28-F03-T01 happy_path** — Given Authorized Employee Self Service with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record employee acknowledgement or appeal link; read detail and audit agree, no unrelated state changes.
- **M28-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M28-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Weights sum to configured total; acknowledgement not forced agreement; no automated compensation or termination; HR privacy scope; reject unsafe request with field/problem details and no partial posting.
- **M28-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M28-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M28-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M28-F04 — Training certification and development
**Primary actors:** HR Officer, Branch Manager, Employee Self Service. **Eligible reviewers:** HR Manager, Branch Manager.
**Web:** `/hr/training`. **Mobile:** `/(app)/hr/training` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- Training expense separately posted M17
- no unverified certification
- expiry alerts
- personal certificate access controlled

**Form and query fields:** `employeeId` (ref, required; reference-picker), `courseName` (s, required; text), `provider` (s, optional; text), `startDate` (date, required; date), `endDate` (date, required; date), `cost` (money, optional; money), `certificate` (attachment, optional; secure-file-upload), `expiresOn` (date, optional; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | HR Officer, Branch Manager, Employee Self Service | Request development plan or course |
| edit-draft | DRAFT → DRAFT | HR Officer, Branch Manager, Employee Self Service | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | HR Officer, Branch Manager, Employee Self Service | Check eligibility budget and schedule |
| approve | REVIEW → APPROVED | HR Manager, Branch Manager | Authorize attendance |
| complete | APPROVED → COMPLETED | HR Officer, Branch Manager, Employee Self Service | Record outcome and certificate |

Action payloads:
- `create`: `employeeId` (ref, required; reference-picker), `courseName` (s, required; text), `provider` (s, optional; text), `startDate` (date, required; date), `endDate` (date, required; date), `cost` (money, optional; money), `certificate` (attachment, optional; secure-file-upload), `expiresOn` (date, optional; date). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `employeeId` (ref, required; reference-picker), `courseName` (s, required; text), `provider` (s, optional; text), `startDate` (date, required; date), `endDate` (date, required; date), `cost` (money, optional; money), `certificate` (attachment, optional; secure-file-upload), `expiresOn` (date, optional; date). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `complete`: `certificate` (attachment, optional; secure-file-upload), `completedOn` (date, required; date), `outcome` (s, required; text). Online server authority required.

#### Screens and layout
- **M28-F04-L** `/hr/training` — UX-LIST-01. Columns: employeeId, courseName, startDate, expiresOn, status; filters: branchId, status
- **M28-F04-D** `/hr/training/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: employeeId, courseName, startDate, status; permitted actions: edit-draft, submit, approve, complete
- **M28-F04-A** `/hr/training/:id/actions/:action` — UX-FORM-01. Create: `/hr/training/new`; action forms: create, edit-draft, submit, approve, complete

#### API operations
- `GET /api/v1/hr/training` — permission `training:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/hr/training/{id}` — permission `training:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/hr/training` — permission `training:create`. Payload fields: employeeId, courseName, provider, startDate, endDate, cost, certificate, expiresOn
- `POST /api/v1/hr/training/{id}/actions/edit-draft` — permission `training:edit-draft`. Payload fields: employeeId, courseName, provider, startDate, endDate, cost, certificate, expiresOn
- `POST /api/v1/hr/training/{id}/actions/submit` — permission `training:submit`. Payload fields: notes
- `POST /api/v1/hr/training/{id}/actions/approve` — permission `training:approve`. Payload fields: reason, evidence
- `POST /api/v1/hr/training/{id}/actions/complete` — permission `training:complete`. Payload fields: certificate, completedOn, outcome

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Training expense separately posted M17; no unverified certification; expiry alerts; personal certificate access controlled

#### Acceptance cases (not executed)
- **M28-F04-T01 happy_path** — Given Authorized HR Officer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record outcome and certificate; read detail and audit agree, no unrelated state changes.
- **M28-F04-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M28-F04-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Training expense separately posted M17; no unverified certification; expiry alerts; personal certificate access controlled; reject unsafe request with field/problem details and no partial posting.
- **M28-F04-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M28-F04-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M28-F04-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M29 — Fixed Assets Management
**Baseline workflow:** Approve acquisition → register asset and capitalization basis → assign custodian/branch → review depreciation proposal → post approved schedule → verify or transfer → approve disposal and post gain/loss.
**Retained feature requirements:**
- Asset registry, tagging, acquisition, capitalization, class, custodian, branch, component, useful life, residual value, depreciation methods and schedules
- Asset transfers, assignment to employee, maintenance/condition, physical verification, impairment, revaluation only where applicable, disposal/sale and gain/loss
- Accounting link to supplier invoice, capital expenditure, assets under construction, depreciation and accumulated depreciation; maker/checker and period lock

### M29-F01 — Asset acquisition register and capitalization
**Primary actors:** Finance, Accountant. **Eligible reviewers:** Accountant, Owner.
**Web:** `/assets/assets`. **Mobile:** `/(app)/assets/assets` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Asset code unique
- residual <= cost
- assets under construction not depreciated until available
- no duplicate supplier posting

**Form and query fields:** `assetCode` (s, required; text), `description` (s, required; text), `assetClassId` (ref, required; reference-picker), `branchId` (ref, required; reference-picker), `costCentreId` (ref, required; reference-picker), `custodianId` (ref, optional; reference-picker), `acquiredOn` (date, required; date), `cost` (money, required; money), `residualValue` (money, required; money), `usefulLifeMonths` (int, required; integer), `method` (enum(STRAIGHT_LINE/OTHER_APPROVED), required; select), `supplierInvoiceId` (ref, optional; reference-picker)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Finance, Accountant | Register tagged asset and source |
| edit-draft | DRAFT → DRAFT | Finance, Accountant | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Finance, Accountant | Validate capitalizable cost policy and useful life |
| approve | REVIEW → ACTIVE | Accountant, Owner | Capitalize with linked GL mapping |
| assign | ACTIVE → ACTIVE | Finance, Accountant | Record effective custodian assignment |

Action payloads:
- `create`: `assetCode` (s, required; text), `description` (s, required; text), `assetClassId` (ref, required; reference-picker), `branchId` (ref, required; reference-picker), `costCentreId` (ref, required; reference-picker), `custodianId` (ref, optional; reference-picker), `acquiredOn` (date, required; date), `cost` (money, required; money), `residualValue` (money, required; money), `usefulLifeMonths` (int, required; integer), `method` (enum(STRAIGHT_LINE/OTHER_APPROVED), required; select), `supplierInvoiceId` (ref, optional; reference-picker). Online server authority required.
- `edit-draft`: `assetCode` (s, required; text), `description` (s, required; text), `assetClassId` (ref, required; reference-picker), `branchId` (ref, required; reference-picker), `costCentreId` (ref, required; reference-picker), `custodianId` (ref, optional; reference-picker), `acquiredOn` (date, required; date), `cost` (money, required; money), `residualValue` (money, required; money), `usefulLifeMonths` (int, required; integer), `method` (enum(STRAIGHT_LINE/OTHER_APPROVED), required; select), `supplierInvoiceId` (ref, optional; reference-picker). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `assign`: `custodianId` (ref, required; reference-picker), `effectiveDate` (date, required; date), `reason` (s, required; text). Online server authority required.

#### Screens and layout
- **M29-F01-L** `/assets/assets` — UX-LIST-01. Columns: assetCode, description, branchId, cost, netBookValue, status; filters: branchId, assetClassId, status
- **M29-F01-D** `/assets/assets/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: assetCode, description, branchId, status; permitted actions: edit-draft, submit, approve, assign
- **M29-F01-A** `/assets/assets/:id/actions/:action` — UX-FORM-01. Create: `/assets/assets/new`; action forms: create, edit-draft, submit, approve, assign

#### API operations
- `GET /api/v1/assets/assets` — permission `assets:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/assets/assets/{id}` — permission `assets:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/assets/assets` — permission `assets:create`. Payload fields: assetCode, description, assetClassId, branchId, costCentreId, custodianId, acquiredOn, cost, residualValue, usefulLifeMonths, method, supplierInvoiceId
- `POST /api/v1/assets/assets/{id}/actions/edit-draft` — permission `assets:edit-draft`. Payload fields: assetCode, description, assetClassId, branchId, costCentreId, custodianId, acquiredOn, cost, residualValue, usefulLifeMonths, method, supplierInvoiceId
- `POST /api/v1/assets/assets/{id}/actions/submit` — permission `assets:submit`. Payload fields: notes
- `POST /api/v1/assets/assets/{id}/actions/approve` — permission `assets:approve`. Payload fields: reason, evidence
- `POST /api/v1/assets/assets/{id}/actions/assign` — permission `assets:assign`. Payload fields: custodianId, effectiveDate, reason

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Asset code unique; residual <= cost; assets under construction not depreciated until available; no duplicate supplier posting

#### Acceptance cases (not executed)
- **M29-F01-T01 happy_path** — Given Authorized Finance with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record effective custodian assignment; read detail and audit agree, no unrelated state changes.
- **M29-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M29-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Asset code unique; residual <= cost; assets under construction not depreciated until available; no duplicate supplier posting; reject unsafe request with field/problem details and no partial posting.
- **M29-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M29-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M29-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M29-F02 — Depreciation calculation review and posting
**Primary actors:** Accountant. **Eligible reviewers:** Accountant, Owner.
**Web:** `/assets/depreciation-runs`. **Mobile:** `/(app)/assets/depreciation-runs` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Unique asset/period/valuation version
- no below residual value unless approved impairment
- no closed period
- corrections linked

**Form and query fields:** `periodId` (ref, required; reference-picker), `branchIds` (ref[], optional; multi-reference-picker), `methodVersionId` (ref, required; reference-picker), `reason` (s, optional; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Accountant | Select eligible available assets |
| edit-draft | DRAFT → DRAFT | Accountant | Update only draft fields with optimistic version; record change history; no posting. |
| calculate | DRAFT → CALCULATED | Accountant | Compute period depreciation and residual bounds |
| submit | CALCULATED → REVIEW | Accountant | Reconcile register and GL |
| approve | REVIEW → POSTED | Accountant, Owner | Post balanced depreciation once |

Action payloads:
- `create`: `periodId` (ref, required; reference-picker), `branchIds` (ref[], optional; multi-reference-picker), `methodVersionId` (ref, required; reference-picker), `reason` (s, optional; text). Online server authority required.
- `edit-draft`: `periodId` (ref, required; reference-picker), `branchIds` (ref[], optional; multi-reference-picker), `methodVersionId` (ref, required; reference-picker), `reason` (s, optional; text). Online server authority required.
- `calculate`: `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M29-F02-L** `/assets/depreciation-runs` — UX-LIST-01. Columns: periodId, assetCount, depreciationTotal, status; filters: periodId, status
- **M29-F02-D** `/assets/depreciation-runs/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: periodId, assetCount, depreciationTotal, status; permitted actions: edit-draft, calculate, submit, approve
- **M29-F02-A** `/assets/depreciation-runs/:id/actions/:action` — UX-FORM-01. Create: `/assets/depreciation-runs/new`; action forms: create, edit-draft, calculate, submit, approve

#### API operations
- `GET /api/v1/assets/depreciation-runs` — permission `depreciation-runs:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/assets/depreciation-runs/{id}` — permission `depreciation-runs:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/assets/depreciation-runs` — permission `depreciation-runs:create`. Payload fields: periodId, branchIds, methodVersionId, reason
- `POST /api/v1/assets/depreciation-runs/{id}/actions/edit-draft` — permission `depreciation-runs:edit-draft`. Payload fields: periodId, branchIds, methodVersionId, reason
- `POST /api/v1/assets/depreciation-runs/{id}/actions/calculate` — permission `depreciation-runs:calculate`. Payload fields: notes
- `POST /api/v1/assets/depreciation-runs/{id}/actions/submit` — permission `depreciation-runs:submit`. Payload fields: notes
- `POST /api/v1/assets/depreciation-runs/{id}/actions/approve` — permission `depreciation-runs:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Unique asset/period/valuation version; no below residual value unless approved impairment; no closed period; corrections linked

#### Acceptance cases (not executed)
- **M29-F02-T01 happy_path** — Given Authorized Accountant with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Post balanced depreciation once; read detail and audit agree, no unrelated state changes.
- **M29-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M29-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Unique asset/period/valuation version; no below residual value unless approved impairment; no closed period; corrections linked; reject unsafe request with field/problem details and no partial posting.
- **M29-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M29-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M29-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M29-F03 — Asset transfers inspections impairment and disposal
**Primary actors:** Finance, Branch Manager, Accountant. **Eligible reviewers:** Accountant, Owner.
**Web:** `/assets/asset-events`. **Mobile:** `/(app)/assets/asset-events` (draft). Encrypted local draft where permitted; server rechecks current policy on submit; never posted offline.
**Business rules:**
- Revaluation only where verified policy allows
- disposal gain/loss and proceeds separate
- no negative book value
- employee assignment history preserved

**Form and query fields:** `assetId` (ref, required; reference-picker), `kind` (enum(TRANSFER/INSPECTION/IMPAIRMENT/REVALUATION/DISPOSAL/MAINTENANCE), required; select), `effectiveDate` (date, required; date), `destinationBranchId` (ref, optional; reference-picker), `amount` (money, optional; money), `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Finance, Branch Manager, Accountant | Capture asset event |
| edit-draft | DRAFT → DRAFT | Finance, Branch Manager, Accountant | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Finance, Branch Manager, Accountant | Validate custody valuation and accounting policy |
| approve | REVIEW → POSTED | Accountant, Owner | Record authorized event and GL effects where applicable |

Action payloads:
- `create`: `assetId` (ref, required; reference-picker), `kind` (enum(TRANSFER/INSPECTION/IMPAIRMENT/REVALUATION/DISPOSAL/MAINTENANCE), required; select), `effectiveDate` (date, required; date), `destinationBranchId` (ref, optional; reference-picker), `amount` (money, optional; money), `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Encrypted local draft/evidence only; no authoritative state or stock effect before sync, except separately signed grant commands under activated bounded policy.
- `edit-draft`: `assetId` (ref, required; reference-picker), `kind` (enum(TRANSFER/INSPECTION/IMPAIRMENT/REVALUATION/DISPOSAL/MAINTENANCE), required; select), `effectiveDate` (date, required; date), `destinationBranchId` (ref, optional; reference-picker), `amount` (money, optional; money), `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M29-F03-L** `/assets/asset-events` — UX-LIST-01. Columns: assetId, kind, effectiveDate, status; filters: kind, status
- **M29-F03-D** `/assets/asset-events/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: assetId, kind, effectiveDate, status; permitted actions: edit-draft, submit, approve
- **M29-F03-A** `/assets/asset-events/:id/actions/:action` — UX-FORM-01. Create: `/assets/asset-events/new`; action forms: create, edit-draft, submit, approve

#### API operations
- `GET /api/v1/assets/asset-events` — permission `asset-events:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/assets/asset-events/{id}` — permission `asset-events:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/assets/asset-events` — permission `asset-events:create`. Payload fields: assetId, kind, effectiveDate, destinationBranchId, amount, reason, evidence
- `POST /api/v1/assets/asset-events/{id}/actions/edit-draft` — permission `asset-events:edit-draft`. Payload fields: assetId, kind, effectiveDate, destinationBranchId, amount, reason, evidence
- `POST /api/v1/assets/asset-events/{id}/actions/submit` — permission `asset-events:submit`. Payload fields: notes
- `POST /api/v1/assets/asset-events/{id}/actions/approve` — permission `asset-events:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Revaluation only where verified policy allows; disposal gain/loss and proceeds separate; no negative book value; employee assignment history preserved

#### Acceptance cases (not executed)
- **M29-F03-T01 happy_path** — Given Authorized Finance with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Record authorized event and GL effects where applicable; read detail and audit agree, no unrelated state changes.
- **M29-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M29-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Revaluation only where verified policy allows; disposal gain/loss and proceeds separate; no negative book value; employee assignment history preserved; reject unsafe request with field/problem details and no partial posting.
- **M29-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M29-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M29-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

## M30 — Budgeting, Cost Centres & Management Accounting
**Baseline workflow:** Prepare branch budget → consolidate review → authorize version → reserve commitments → convert to actuals → compare and explain variance → approve amendments.
**Retained feature requirements:**
- Branch/department/cost/profit centre hierarchy, fiscal year budgets by account/month, versions and approval, commitments, forecast, actual versus budget
- Configurable soft/hard budget checks for procurement and expenditure; approved override reason; no double counting commitments after invoice
- Cost allocation driver rules with balanced allocation journals, branch P&L, sales margin, payroll and operating expense attribution, allocation history
- Consolidated internal report with no duplicate branch clearing, direct/allocated cost drill-down and elimination/reconciliation

### M30-F01 — Cost profit centre hierarchy and dimensions
**Primary actors:** Accountant, Finance. **Eligible reviewers:** Owner.
**Web:** `/budget/cost-centres`. **Mobile:** `/(app)/budget/cost-centres` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- No hierarchy cycles
- historical journal dimensions immutable
- branch and GL mapping consistent

**Form and query fields:** `code` (s, required; text), `name` (s, required; text), `kind` (enum(COST/PROFIT), required; select), `parentId` (ref, optional; reference-picker), `branchId` (ref, optional; reference-picker), `effectiveDate` (date, required; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Accountant, Finance | Define dimension |
| edit-draft | DRAFT → DRAFT | Accountant, Finance | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Accountant, Finance | Validate hierarchy and ownership |
| approve | REVIEW → ACTIVE | Owner | Activate effective centre |
| retire | ACTIVE → RETIRED | Accountant, Finance | Stop new use |

Action payloads:
- `create`: `code` (s, required; text), `name` (s, required; text), `kind` (enum(COST/PROFIT), required; select), `parentId` (ref, optional; reference-picker), `branchId` (ref, optional; reference-picker), `effectiveDate` (date, required; date). Online server authority required.
- `edit-draft`: `code` (s, required; text), `name` (s, required; text), `kind` (enum(COST/PROFIT), required; select), `parentId` (ref, optional; reference-picker), `branchId` (ref, optional; reference-picker), `effectiveDate` (date, required; date). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `retire`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M30-F01-L** `/budget/cost-centres` — UX-LIST-01. Columns: code, name, kind, branchId, status; filters: branchId, kind, status
- **M30-F01-D** `/budget/cost-centres/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: code, name, kind, status; permitted actions: edit-draft, submit, approve, retire
- **M30-F01-A** `/budget/cost-centres/:id/actions/:action` — UX-FORM-01. Create: `/budget/cost-centres/new`; action forms: create, edit-draft, submit, approve, retire

#### API operations
- `GET /api/v1/budget/cost-centres` — permission `cost-centres:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/budget/cost-centres/{id}` — permission `cost-centres:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/budget/cost-centres` — permission `cost-centres:create`. Payload fields: code, name, kind, parentId, branchId, effectiveDate
- `POST /api/v1/budget/cost-centres/{id}/actions/edit-draft` — permission `cost-centres:edit-draft`. Payload fields: code, name, kind, parentId, branchId, effectiveDate
- `POST /api/v1/budget/cost-centres/{id}/actions/submit` — permission `cost-centres:submit`. Payload fields: notes
- `POST /api/v1/budget/cost-centres/{id}/actions/approve` — permission `cost-centres:approve`. Payload fields: reason, evidence
- `POST /api/v1/budget/cost-centres/{id}/actions/retire` — permission `cost-centres:retire`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- No hierarchy cycles; historical journal dimensions immutable; branch and GL mapping consistent

#### Acceptance cases (not executed)
- **M30-F01-T01 happy_path** — Given Authorized Accountant with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Stop new use; read detail and audit agree, no unrelated state changes.
- **M30-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M30-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then No hierarchy cycles; historical journal dimensions immutable; branch and GL mapping consistent; reject unsafe request with field/problem details and no partial posting.
- **M30-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M30-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M30-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M30-F02 — Annual budgets forecasts and commitment control
**Primary actors:** Branch Manager, Finance, Accountant. **Eligible reviewers:** Owner, Finance.
**Web:** `/budget/budgets`. **Mobile:** `/(app)/budget/budgets` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Hard limit locked during commitment
- override independent approval and reason
- commitments converted to actual without double count
- approved version immutable

**Form and query fields:** `fiscalYear` (int, required; integer), `branchId` (ref, required; reference-picker), `costCentreId` (ref, required; reference-picker), `versionName` (s, required; text), `lines` (lines(accountId:ref!,month:int!,amount:money!), required; line-editor), `controlMode` (enum(SOFT/HARD), required; select)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Branch Manager, Finance, Accountant | Prepare budget by month account and centre |
| edit-draft | DRAFT → DRAFT | Branch Manager, Finance, Accountant | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Branch Manager, Finance, Accountant | Check totals and constraints |
| approve | REVIEW → ACTIVE | Owner, Finance | Publish version and commitment limits |
| revise | ACTIVE → DRAFT | Branch Manager, Finance, Accountant | Create new version without changing original |

Action payloads:
- `create`: `fiscalYear` (int, required; integer), `branchId` (ref, required; reference-picker), `costCentreId` (ref, required; reference-picker), `versionName` (s, required; text), `lines` (lines(accountId:ref!,month:int!,amount:money!), required; line-editor), `controlMode` (enum(SOFT/HARD), required; select). Online server authority required.
- `edit-draft`: `fiscalYear` (int, required; integer), `branchId` (ref, required; reference-picker), `costCentreId` (ref, required; reference-picker), `versionName` (s, required; text), `lines` (lines(accountId:ref!,month:int!,amount:money!), required; line-editor), `controlMode` (enum(SOFT/HARD), required; select). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `revise`: `notes` (s, optional; text). Online server authority required.

#### Screens and layout
- **M30-F02-L** `/budget/budgets` — UX-LIST-01. Columns: fiscalYear, branchId, versionName, total, status; filters: fiscalYear, branchId, status
- **M30-F02-D** `/budget/budgets/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: fiscalYear, branchId, versionName, status; permitted actions: edit-draft, submit, approve, revise
- **M30-F02-A** `/budget/budgets/:id/actions/:action` — UX-FORM-01. Create: `/budget/budgets/new`; action forms: create, edit-draft, submit, approve, revise

#### API operations
- `GET /api/v1/budget/budgets` — permission `budgets:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/budget/budgets/{id}` — permission `budgets:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/budget/budgets` — permission `budgets:create`. Payload fields: fiscalYear, branchId, costCentreId, versionName, lines, controlMode
- `POST /api/v1/budget/budgets/{id}/actions/edit-draft` — permission `budgets:edit-draft`. Payload fields: fiscalYear, branchId, costCentreId, versionName, lines, controlMode
- `POST /api/v1/budget/budgets/{id}/actions/submit` — permission `budgets:submit`. Payload fields: notes
- `POST /api/v1/budget/budgets/{id}/actions/approve` — permission `budgets:approve`. Payload fields: reason, evidence
- `POST /api/v1/budget/budgets/{id}/actions/revise` — permission `budgets:revise`. Payload fields: notes

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Hard limit locked during commitment; override independent approval and reason; commitments converted to actual without double count; approved version immutable

#### Acceptance cases (not executed)
- **M30-F02-T01 happy_path** — Given Authorized Branch Manager with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Create new version without changing original; read detail and audit agree, no unrelated state changes.
- **M30-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M30-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Hard limit locked during commitment; override independent approval and reason; commitments converted to actual without double count; approved version immutable; reject unsafe request with field/problem details and no partial posting.
- **M30-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M30-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M30-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M30-F03 — Shared-cost allocation and branch profitability
**Primary actors:** Accountant, Finance. **Eligible reviewers:** Owner, Accountant.
**Web:** `/budget/cost-allocations`. **Mobile:** `/(app)/budget/cost-allocations` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Allocation net zero entity-wide
- driver version immutable
- no repeated source allocation
- no closed period
- original cost drill-through

**Form and query fields:** `periodId` (ref, required; reference-picker), `sourceCostCentreId` (ref, required; reference-picker), `accountId` (ref, required; reference-picker), `driverType` (enum(HEADCOUNT/SALES/AREA/FIXED), required; select), `driverValues` (lines(costCentreId:ref!,weight:decimal!), required; line-editor), `evidence` (attachment, optional; secure-file-upload)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Accountant, Finance | Select posted shared costs and driver |
| edit-draft | DRAFT → DRAFT | Accountant, Finance | Update only draft fields with optimistic version; record change history; no posting. |
| calculate | DRAFT → CALCULATED | Accountant, Finance | Compute allocation and rounding residual |
| submit | CALCULATED → REVIEW | Accountant, Finance | Compare direct and allocated expense |
| approve | REVIEW → POSTED | Owner, Accountant | Post balanced allocation with trace |

Action payloads:
- `create`: `periodId` (ref, required; reference-picker), `sourceCostCentreId` (ref, required; reference-picker), `accountId` (ref, required; reference-picker), `driverType` (enum(HEADCOUNT/SALES/AREA/FIXED), required; select), `driverValues` (lines(costCentreId:ref!,weight:decimal!), required; line-editor), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `edit-draft`: `periodId` (ref, required; reference-picker), `sourceCostCentreId` (ref, required; reference-picker), `accountId` (ref, required; reference-picker), `driverType` (enum(HEADCOUNT/SALES/AREA/FIXED), required; select), `driverValues` (lines(costCentreId:ref!,weight:decimal!), required; line-editor), `evidence` (attachment, optional; secure-file-upload). Online server authority required.
- `calculate`: `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M30-F03-L** `/budget/cost-allocations` — UX-LIST-01. Columns: periodId, sourceCostCentreId, driverType, total, status; filters: periodId, status
- **M30-F03-D** `/budget/cost-allocations/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: periodId, sourceCostCentreId, driverType, status; permitted actions: edit-draft, calculate, submit, approve
- **M30-F03-A** `/budget/cost-allocations/:id/actions/:action` — UX-FORM-01. Create: `/budget/cost-allocations/new`; action forms: create, edit-draft, calculate, submit, approve

#### API operations
- `GET /api/v1/budget/cost-allocations` — permission `cost-allocations:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/budget/cost-allocations/{id}` — permission `cost-allocations:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/budget/cost-allocations` — permission `cost-allocations:create`. Payload fields: periodId, sourceCostCentreId, accountId, driverType, driverValues, evidence
- `POST /api/v1/budget/cost-allocations/{id}/actions/edit-draft` — permission `cost-allocations:edit-draft`. Payload fields: periodId, sourceCostCentreId, accountId, driverType, driverValues, evidence
- `POST /api/v1/budget/cost-allocations/{id}/actions/calculate` — permission `cost-allocations:calculate`. Payload fields: notes
- `POST /api/v1/budget/cost-allocations/{id}/actions/submit` — permission `cost-allocations:submit`. Payload fields: notes
- `POST /api/v1/budget/cost-allocations/{id}/actions/approve` — permission `cost-allocations:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Allocation net zero entity-wide; driver version immutable; no repeated source allocation; no closed period; original cost drill-through

#### Acceptance cases (not executed)
- **M30-F03-T01 happy_path** — Given Authorized Accountant with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Post balanced allocation with trace; read detail and audit agree, no unrelated state changes.
- **M30-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M30-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Allocation net zero entity-wide; driver version immutable; no repeated source allocation; no closed period; original cost drill-through; reject unsafe request with field/problem details and no partial posting.
- **M30-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M30-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M30-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M30-F04 — Actual versus budget and branch internal reporting
**Primary actors:** Owner, Branch Manager, Finance, Accountant. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/budget/budget-reports`. **Mobile:** `/(app)/budget/budget-reports` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Exclude internal clearing from entity totals
- direct and allocated costs separated
- branch manager salary detail redacted
- drill through posted sources

**Form and query fields:** `periodId` (ref, required; reference-picker), `branchId` (ref, optional; reference-picker), `costCentreId` (ref, optional; reference-picker), `budgetVersionId` (ref, optional; reference-picker)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| query | ANY_AUTHORIZED → VIEW | Owner, Branch Manager, Finance, Accountant | Show actual commitments variance and branch contribution |

Action payloads:
- `query`: `periodId` (ref, required; reference-picker), `branchId` (ref, optional; reference-picker), `costCentreId` (ref, optional; reference-picker), `budgetVersionId` (ref, optional; reference-picker). Online server authority required.

#### Screens and layout
- **M30-F04-L** `/budget/budget-reports` — UX-LIST-01. Columns: accountCode, budget, actual, commitment, variance; filters: periodId, branchId, costCentreId
- **M30-F04-D** `/budget/budget-reports/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: accountCode, budget, actual; permitted actions: 

#### API operations
- `GET /api/v1/budget/budget-reports` — permission `budget-reports:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/budget/budget-reports/{id}` — permission `budget-reports:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness

#### Data ownership and validation
Read projection from owning domain; no independent balance or transaction table
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Exclude internal clearing from entity totals; direct and allocated costs separated; branch manager salary detail redacted; drill through posted sources

#### Acceptance cases (not executed)
- **M30-F04-T01 happy_path** — Given Authorized Owner with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Show actual commitments variance and branch contribution; read detail and audit agree, no unrelated state changes.
- **M30-F04-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M30-F04-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Exclude internal clearing from entity totals; direct and allocated costs separated; branch manager salary detail redacted; drill through posted sources; reject unsafe request with field/problem details and no partial posting.
- **M30-F04-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.

## M31 — Treasury & Bank Reconciliation
**Baseline workflow:** Create payment proposal → verify beneficiary and supporting documents → approve independently → execute via authorized channel → import/verify statement → match → reconcile and sign off; handle failure/reversal with linked correction.
**Retained feature requirements:**
- Bank accounts, cashboxes, mobile money clearing, payment instruments, deposits, withdrawals, internal cash transfer in transit, payment proposals and dual authorization
- Bank statement imports with duplicate protection and reviewable matching; many-to-many partial match, fees, FX, rejected/returned payments and reconciliation items
- Cash forecasting, bank/cash account restrictions, supplier and payroll payment batch settlement, beneficiary change independent verification
- Confirmed actual settlement distinct from initiation; no fake payment provider callback; support manual verified statements and controlled integration adapters

### M31-F01 — Bank cashbox and mobile money account master
**Primary actors:** Treasury Officer, Finance. **Eligible reviewers:** Owner, Accountant.
**Web:** `/treasury/treasury-accounts`. **Mobile:** `/(app)/treasury/treasury-accounts` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Never store online banking credentials
- masked identifiers
- unique mapping and branch access
- no closure with outstanding settlement

**Form and query fields:** `accountName` (s, required; text), `kind` (enum(BANK/CASH/MOBILE_MONEY/CLEARING), required; select), `branchId` (ref, optional; reference-picker), `glAccountId` (ref, required; reference-picker), `currency` (s, required; text), `maskedAccountNo` (s, optional; text), `provider` (s, optional; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Treasury Officer, Finance | Register treasury account |
| edit-draft | DRAFT → DRAFT | Treasury Officer, Finance | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Treasury Officer, Finance | Verify ownership and accounting mapping |
| approve | REVIEW → ACTIVE | Owner, Accountant | Enable authorized transactions |
| retire | ACTIVE → RETIRED | Treasury Officer, Finance | Close after reconciliation |

Action payloads:
- `create`: `accountName` (s, required; text), `kind` (enum(BANK/CASH/MOBILE_MONEY/CLEARING), required; select), `branchId` (ref, optional; reference-picker), `glAccountId` (ref, required; reference-picker), `currency` (s, required; text), `maskedAccountNo` (s, optional; text), `provider` (s, optional; text). Online server authority required.
- `edit-draft`: `accountName` (s, required; text), `kind` (enum(BANK/CASH/MOBILE_MONEY/CLEARING), required; select), `branchId` (ref, optional; reference-picker), `glAccountId` (ref, required; reference-picker), `currency` (s, required; text), `maskedAccountNo` (s, optional; text), `provider` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `retire`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M31-F01-L** `/treasury/treasury-accounts` — UX-LIST-01. Columns: accountName, kind, branchId, currency, status; filters: kind, branchId, status
- **M31-F01-D** `/treasury/treasury-accounts/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: accountName, kind, branchId, status; permitted actions: edit-draft, submit, approve, retire
- **M31-F01-A** `/treasury/treasury-accounts/:id/actions/:action` — UX-FORM-01. Create: `/treasury/treasury-accounts/new`; action forms: create, edit-draft, submit, approve, retire

#### API operations
- `GET /api/v1/treasury/treasury-accounts` — permission `treasury-accounts:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/treasury/treasury-accounts/{id}` — permission `treasury-accounts:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/treasury/treasury-accounts` — permission `treasury-accounts:create`. Payload fields: accountName, kind, branchId, glAccountId, currency, maskedAccountNo, provider
- `POST /api/v1/treasury/treasury-accounts/{id}/actions/edit-draft` — permission `treasury-accounts:edit-draft`. Payload fields: accountName, kind, branchId, glAccountId, currency, maskedAccountNo, provider
- `POST /api/v1/treasury/treasury-accounts/{id}/actions/submit` — permission `treasury-accounts:submit`. Payload fields: notes
- `POST /api/v1/treasury/treasury-accounts/{id}/actions/approve` — permission `treasury-accounts:approve`. Payload fields: reason, evidence
- `POST /api/v1/treasury/treasury-accounts/{id}/actions/retire` — permission `treasury-accounts:retire`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Never store online banking credentials; masked identifiers; unique mapping and branch access; no closure with outstanding settlement

#### Acceptance cases (not executed)
- **M31-F01-T01 happy_path** — Given Authorized Treasury Officer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Close after reconciliation; read detail and audit agree, no unrelated state changes.
- **M31-F01-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M31-F01-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Never store online banking credentials; masked identifiers; unique mapping and branch access; no closure with outstanding settlement; reject unsafe request with field/problem details and no partial posting.
- **M31-F01-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M31-F01-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M31-F01-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M31-F02 — Verified beneficiary and bank detail changes
**Primary actors:** Treasury Officer, Finance. **Eligible reviewers:** Owner, Accountant.
**Web:** `/treasury/beneficiaries`. **Mobile:** `/(app)/treasury/beneficiaries` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Sensitive bank fields encrypted/masked
- reviewer not maker
- changes invalidate unexecuted payment approvals
- no automatic update from email

**Form and query fields:** `ownerType` (enum(SUPPLIER/EMPLOYEE/OTHER), required; select), `ownerId` (ref, required; reference-picker), `accountDetails` (json, required; structured-editor), `verificationEvidence` (attachment, required; secure-file-upload), `reason` (s, required; text)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Treasury Officer, Finance | Propose beneficiary version |
| edit-draft | DRAFT → DRAFT | Treasury Officer, Finance | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Treasury Officer, Finance | Independently verify via trusted channel |
| approve | REVIEW → ACTIVE | Owner, Accountant | Activate verified version |
| revoke | ACTIVE → REVOKED | Treasury Officer, Finance | Block future payments |

Action payloads:
- `create`: `ownerType` (enum(SUPPLIER/EMPLOYEE/OTHER), required; select), `ownerId` (ref, required; reference-picker), `accountDetails` (json, required; structured-editor), `verificationEvidence` (attachment, required; secure-file-upload), `reason` (s, required; text). Online server authority required.
- `edit-draft`: `ownerType` (enum(SUPPLIER/EMPLOYEE/OTHER), required; select), `ownerId` (ref, required; reference-picker), `accountDetails` (json, required; structured-editor), `verificationEvidence` (attachment, required; secure-file-upload), `reason` (s, required; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.
- `revoke`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M31-F02-L** `/treasury/beneficiaries` — UX-LIST-01. Columns: ownerType, ownerId, maskedAccountNo, status; filters: ownerType, status
- **M31-F02-D** `/treasury/beneficiaries/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: ownerType, ownerId, maskedAccountNo, status; permitted actions: edit-draft, submit, approve, revoke
- **M31-F02-A** `/treasury/beneficiaries/:id/actions/:action` — UX-FORM-01. Create: `/treasury/beneficiaries/new`; action forms: create, edit-draft, submit, approve, revoke

#### API operations
- `GET /api/v1/treasury/beneficiaries` — permission `beneficiaries:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/treasury/beneficiaries/{id}` — permission `beneficiaries:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/treasury/beneficiaries` — permission `beneficiaries:create`. Payload fields: ownerType, ownerId, accountDetails, verificationEvidence, reason
- `POST /api/v1/treasury/beneficiaries/{id}/actions/edit-draft` — permission `beneficiaries:edit-draft`. Payload fields: ownerType, ownerId, accountDetails, verificationEvidence, reason
- `POST /api/v1/treasury/beneficiaries/{id}/actions/submit` — permission `beneficiaries:submit`. Payload fields: notes
- `POST /api/v1/treasury/beneficiaries/{id}/actions/approve` — permission `beneficiaries:approve`. Payload fields: reason, evidence
- `POST /api/v1/treasury/beneficiaries/{id}/actions/revoke` — permission `beneficiaries:revoke`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Sensitive bank fields encrypted/masked; reviewer not maker; changes invalidate unexecuted payment approvals; no automatic update from email

#### Acceptance cases (not executed)
- **M31-F02-T01 happy_path** — Given Authorized Treasury Officer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Block future payments; read detail and audit agree, no unrelated state changes.
- **M31-F02-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M31-F02-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Sensitive bank fields encrypted/masked; reviewer not maker; changes invalidate unexecuted payment approvals; no automatic update from email; reject unsafe request with field/problem details and no partial posting.
- **M31-F02-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M31-F02-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M31-F02-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M31-F03 — Treasury payments and interbranch cash transfers
**Primary actors:** Treasury Officer, Finance. **Eligible reviewers:** Owner, Accountant.
**Web:** `/treasury/payment-batches`. **Mobile:** `/(app)/treasury/payment-batches` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Initiated != settled
- no overpay
- dual independent approval
- verified beneficiary version
- internal transfer clears in transit not income
- line-level outcome and idempotency

**Form and query fields:** `accountId` (ref, required; reference-picker), `kind` (enum(SUPPLIER/PAYROLL/STATUTORY/REFUND/INTERNAL_TRANSFER), required; select), `lines` (lines(obligationId:ref!,beneficiaryId:ref,amount:money!,currency:s!), required; line-editor), `valueDate` (date, required; date), `destinationAccountId` (ref, optional; reference-picker)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Treasury Officer, Finance | Prepare payment proposal from outstanding obligations |
| edit-draft | DRAFT → DRAFT | Treasury Officer, Finance | Update only draft fields with optimistic version; record change history; no posting. |
| submit | DRAFT → REVIEW | Treasury Officer, Finance | Check bank balance beneficiaries duplicate allocations and approvals |
| approve | REVIEW → FIRST_APPROVAL | Owner, Accountant | Record first independent payment approval |
| second-approve | FIRST_APPROVAL → AUTHORIZED | Owner, Accountant | Record second distinct approval and freeze instruction |
| execute | AUTHORIZED → INITIATED | Treasury Officer, Finance | Submit approved instruction or export bank file |
| confirm | INITIATED, PARTIALLY_SETTLED, EXCEPTION → SETTLED | Treasury Officer, Finance | Record verified actual settlement and GL/subledger effects |
| fail | INITIATED, SETTLED → EXCEPTION | Treasury Officer, Finance | Capture partial failure or return |

Action payloads:
- `create`: `accountId` (ref, required; reference-picker), `kind` (enum(SUPPLIER/PAYROLL/STATUTORY/REFUND/INTERNAL_TRANSFER), required; select), `lines` (lines(obligationId:ref!,beneficiaryId:ref,amount:money!,currency:s!), required; line-editor), `valueDate` (date, required; date), `destinationAccountId` (ref, optional; reference-picker). Online server authority required.
- `edit-draft`: `accountId` (ref, required; reference-picker), `kind` (enum(SUPPLIER/PAYROLL/STATUTORY/REFUND/INTERNAL_TRANSFER), required; select), `lines` (lines(obligationId:ref!,beneficiaryId:ref,amount:money!,currency:s!), required; line-editor), `valueDate` (date, required; date), `destinationAccountId` (ref, optional; reference-picker). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `approvalEvidence` (attachment, required; secure-file-upload), `reason` (s, required; text). Independent reviewer required. Online server authority required.
- `second-approve`: `approvalEvidence` (attachment, required; secure-file-upload), `reason` (s, required; text). Independent reviewer required. Online server authority required.
- `execute`: `notes` (s, optional; text). Online server authority required.
- `confirm`: `lines` (lines(paymentLineId:ref!,confirmedAmount:money!,settlementReference:s!,settledAt:dt!), required; line-editor), `proof` (attachment, required; secure-file-upload). Online server authority required.
- `fail`: `lines` (lines(paymentLineId:ref!,reason:s!,returnedAmount:money), required; line-editor), `proof` (attachment, optional; secure-file-upload). Online server authority required.

#### Screens and layout
- **M31-F03-L** `/treasury/payment-batches` — UX-LIST-01. Columns: reference, kind, accountId, valueDate, total, status; filters: kind, accountId, status
- **M31-F03-D** `/treasury/payment-batches/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: reference, kind, accountId, status; permitted actions: edit-draft, submit, approve, second-approve, execute, confirm, fail
- **M31-F03-A** `/treasury/payment-batches/:id/actions/:action` — UX-FORM-01. Create: `/treasury/payment-batches/new`; action forms: create, edit-draft, submit, approve, second-approve, execute, confirm, fail

#### API operations
- `GET /api/v1/treasury/payment-batches` — permission `payment-batches:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/treasury/payment-batches/{id}` — permission `payment-batches:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/treasury/payment-batches` — permission `payment-batches:create`. Payload fields: accountId, kind, lines, valueDate, destinationAccountId
- `POST /api/v1/treasury/payment-batches/{id}/actions/edit-draft` — permission `payment-batches:edit-draft`. Payload fields: accountId, kind, lines, valueDate, destinationAccountId
- `POST /api/v1/treasury/payment-batches/{id}/actions/submit` — permission `payment-batches:submit`. Payload fields: notes
- `POST /api/v1/treasury/payment-batches/{id}/actions/approve` — permission `payment-batches:approve`. Payload fields: approvalEvidence, reason
- `POST /api/v1/treasury/payment-batches/{id}/actions/second-approve` — permission `payment-batches:second-approve`. Payload fields: approvalEvidence, reason
- `POST /api/v1/treasury/payment-batches/{id}/actions/execute` — permission `payment-batches:execute`. Payload fields: notes
- `POST /api/v1/treasury/payment-batches/{id}/actions/confirm` — permission `payment-batches:confirm`. Payload fields: lines, proof
- `POST /api/v1/treasury/payment-batches/{id}/actions/fail` — permission `payment-batches:fail`. Payload fields: lines, proof

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Initiated != settled; no overpay; dual independent approval; verified beneficiary version; internal transfer clears in transit not income; line-level outcome and idempotency

#### Acceptance cases (not executed)
- **M31-F03-T01 happy_path** — Given Authorized Treasury Officer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Capture partial failure or return; read detail and audit agree, no unrelated state changes.
- **M31-F03-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M31-F03-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Initiated != settled; no overpay; dual independent approval; verified beneficiary version; internal transfer clears in transit not income; line-level outcome and idempotency; reject unsafe request with field/problem details and no partial posting.
- **M31-F03-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M31-F03-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M31-F03-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.
- **M31-F03-T-SECOND-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts second-approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M31-F04 — Bank statement import matching and reconciliation
**Primary actors:** Treasury Officer, Finance, Accountant. **Eligible reviewers:** Accountant, Owner.
**Web:** `/treasury/bank-reconciliations`. **Mobile:** `/(app)/treasury/bank-reconciliations` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Statement line fingerprint scoped account
- no silent auto-post match
- fees via approved journal
- opening plus movements equals closing
- unresolved items visible

**Form and query fields:** `accountId` (ref, required; reference-picker), `periodStart` (date, required; date), `periodEnd` (date, required; date), `statementFile` (attachment, required; secure-file-upload), `openingBalance` (money, required; money), `closingBalance` (money, required; money)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| create | NEW → DRAFT | Treasury Officer, Finance, Accountant | Stage bank statement and validate totals |
| edit-draft | DRAFT → DRAFT | Treasury Officer, Finance, Accountant | Update only draft fields with optimistic version; record change history; no posting. |
| match | DRAFT → MATCHED | Treasury Officer, Finance, Accountant | Propose exact and many-to-many partial matches |
| submit | MATCHED → REVIEW | Treasury Officer, Finance, Accountant | Resolve fees FX duplicates and unmatched items |
| approve | REVIEW → CLOSED | Accountant, Owner | Freeze reviewed reconciliation |

Action payloads:
- `create`: `accountId` (ref, required; reference-picker), `periodStart` (date, required; date), `periodEnd` (date, required; date), `statementFile` (attachment, required; secure-file-upload), `openingBalance` (money, required; money), `closingBalance` (money, required; money). Online server authority required.
- `edit-draft`: `accountId` (ref, required; reference-picker), `periodStart` (date, required; date), `periodEnd` (date, required; date), `statementFile` (attachment, required; secure-file-upload), `openingBalance` (money, required; money), `closingBalance` (money, required; money). Online server authority required.
- `match`: `matches` (lines(statementLineId:ref!,ledgerLineId:ref!,amount:money!), required; line-editor), `notes` (s, optional; text). Online server authority required.
- `submit`: `notes` (s, optional; text). Online server authority required.
- `approve`: `reason` (s, required; text), `evidence` (attachment, optional; secure-file-upload). Independent reviewer required. Online server authority required.

#### Screens and layout
- **M31-F04-L** `/treasury/bank-reconciliations` — UX-LIST-01. Columns: accountId, periodStart, periodEnd, unmatchedCount, status; filters: accountId, status
- **M31-F04-D** `/treasury/bank-reconciliations/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: accountId, periodStart, periodEnd, status; permitted actions: edit-draft, match, submit, approve
- **M31-F04-A** `/treasury/bank-reconciliations/:id/actions/:action` — UX-FORM-01. Create: `/treasury/bank-reconciliations/new`; action forms: create, edit-draft, match, submit, approve

#### API operations
- `GET /api/v1/treasury/bank-reconciliations` — permission `bank-reconciliations:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/treasury/bank-reconciliations/{id}` — permission `bank-reconciliations:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness
- `POST /api/v1/treasury/bank-reconciliations` — permission `bank-reconciliations:create`. Payload fields: accountId, periodStart, periodEnd, statementFile, openingBalance, closingBalance
- `POST /api/v1/treasury/bank-reconciliations/{id}/actions/edit-draft` — permission `bank-reconciliations:edit-draft`. Payload fields: accountId, periodStart, periodEnd, statementFile, openingBalance, closingBalance
- `POST /api/v1/treasury/bank-reconciliations/{id}/actions/match` — permission `bank-reconciliations:match`. Payload fields: matches, notes
- `POST /api/v1/treasury/bank-reconciliations/{id}/actions/submit` — permission `bank-reconciliations:submit`. Payload fields: notes
- `POST /api/v1/treasury/bank-reconciliations/{id}/actions/approve` — permission `bank-reconciliations:approve`. Payload fields: reason, evidence

#### Data ownership and validation
Versioned domain aggregate or source-linked command record; persist only owning domain data; reuse baseline entity tables and migrations where already defined
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Statement line fingerprint scoped account; no silent auto-post match; fees via approved journal; opening plus movements equals closing; unresolved items visible

#### Acceptance cases (not executed)
- **M31-F04-T01 happy_path** — Given Authorized Treasury Officer with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Freeze reviewed reconciliation; read detail and audit agree, no unrelated state changes.
- **M31-F04-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M31-F04-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Statement line fingerprint scoped account; no silent auto-post match; fees via approved journal; opening plus movements equals closing; unresolved items visible; reject unsafe request with field/problem details and no partial posting.
- **M31-F04-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.
- **M31-F04-T05 transaction_and_replay** — Given Two concurrent commands target same version; same command ID repeated after timeout; when Execute concurrently, then retry identical and altered payloads; then At most one committed effect, same result on exact retry, 409 on altered reuse or stale version; audit and financial/inventory effects reconcile.
- **M31-F04-T-APPROVE maker_checker** — Given Maker also has reviewer role; when Maker attempts approve directly; then Denied where independent approval required; no approval/posting change; different authorized reviewer required.

### M31-F05 — Cash position and forecast
**Primary actors:** Owner, Treasury Officer, Finance, Accountant. **Eligible reviewers:** None for read-only/ordinary operation; policy applies.
**Web:** `/treasury/cash-forecast`. **Mobile:** `/(app)/treasury/cash-forecast` (read). Online scoped inquiry; heavy management edits on web; operational approvals online where authorized.
**Business rules:**
- Forecast distinct from settled cash
- disclose assumptions and stale accounts
- no automatic payments

**Form and query fields:** `branchId` (ref, optional; reference-picker), `horizonDays` (int, required; integer), `asOf` (date, required; date)

#### State transitions and action contracts
| Action | From → nominal outcome | Eligible actor | Effect |
|---|---|---|---|
| query | ANY_AUTHORIZED → VIEW | Owner, Treasury Officer, Finance, Accountant | Forecast cash using confirmed opening position and expected collections payments and commitments |

Action payloads:
- `query`: `branchId` (ref, optional; reference-picker), `horizonDays` (int, required; integer), `asOf` (date, required; date). Online server authority required.

#### Screens and layout
- **M31-F05-L** `/treasury/cash-forecast` — UX-LIST-01. Columns: accountId, openingCash, expectedIn, expectedOut, forecastCash; filters: branchId, horizonDays
- **M31-F05-D** `/treasury/cash-forecast/:id` — UX-DETAIL-01. Tabs: Overview, History, Related records; header: accountId, openingCash, expectedIn; permitted actions: 

#### API operations
- `GET /api/v1/treasury/cash-forecast` — permission `cash-forecast:read`. Page<ScopedSummary>; items, nextCursor, asOf, scope, freshness, allowedActions
- `GET /api/v1/treasury/cash-forecast/{id}` — permission `cash-forecast:read`. ScopedDetail; id, version, state, authorized fields, links, allowedActions, freshness

#### Data ownership and validation
Read projection from owning domain; no independent balance or transaction table
- FKs for referenced domain IDs; validate same legal entity and authorized location
- NOT NULL required fields (draft exceptions only as explicitly permitted)
- UNIQUE business key per applicable domain; idempotency record unique on actor/device + key
- Separate child line table for lines, indexed FK, exact decimal numeric; no arbitrary floating point
- Posted facts append-only; projection rebuilt from source; versioned master data effective-dated
- Forecast distinct from settled cash; disclose assumptions and stale accounts; no automatic payments

#### Acceptance cases (not executed)
- **M31-F05-T01 happy_path** — Given Authorized Owner with in-scope data and valid inputs, required reviewer independent; when Execute declared workflow through allowed transitions or query with scope and cutoff; then Forecast cash using confirmed opening position and expected collections payments and commitments; read detail and audit agree, no unrelated state changes.
- **M31-F05-T02 negative_authorization** — Given Authenticated user without action permission or with another branch/self ID; when Call direct API, guessed detail URL and export, bypassing UI; then 403 or concealed 404, no mutation, no restricted field leakage; security event recorded without sensitive data.
- **M31-F05-T03 validation_and_integrity** — Given Invalid field, invalid state, stale version or violation of domain guard; when Attempt action or inquiry through server contract; then Forecast distinct from settled cash; disclose assumptions and stale accounts; no automatic payments; reject unsafe request with field/problem details and no partial posting.
- **M31-F05-T04 client_contract** — Given Desktop 1440, tablet 768, web 320, native Android/iOS representative device; English and French; when Open list/detail and permitted action; simulate slow network, error and offline; then Correct columns, responsive form, visible freshness, accessible labels, no overflow, no false confirmation, no prohibited action.

## Cross-module acceptance examples (not executed)
- **X01** Transfer 20 requested, approve 15; dispatch 15 from 100; receive 13 good, 1 damaged, 1 missing at shop with 10. Expected: 85 source, 23 destination sellable, 1 quarantine, 1 unresolved transit; entity physical accountable 110; reservation 0; remaining 5 not approved.
- **X02** Two concurrent reservations each 8 on 10 saleable, no allocations. Expected: One succeeds, one rejected; available 2; never negative.
- **X03** Allocate exclusive offline quota 4 on 10; online reserves 6; offline records sale 3; reconnect twice. Expected: Online available 0 before sync; quota remains 1 after sync; one sale/release only; no duplicate invoice/GL.
- **X04** Same employee with stock manager and shop role requests transfer and attempts approval. Expected: 403, no reservation created; independent manager required.
- **X05** Shop employee direct HTTP adjustment or foreign branch ledger read. Expected: 403/404; no balance changes or foreign data leakage.
- **X06** Supplier PO 10 at 1000, receive 6 accepted, invoice 10. Expected: 6 owned received; match exception 4, no automatic approval or duplicate inventory.
- **X07** Cash tender initiation then failed external confirmation. Expected: No paid or released state; no fictitious receipt; pending or failed evidence retained.
- **X08** Full return of fulfilled 2, retry return of 1 more. Expected: First valid return once; later return rejected; no extra credit/stock.
- **X09** Payroll prepare then try same actor HR/finance/final approve; missing rule pack. Expected: Denied by role/separation; missing verified rule pack blocks production payroll; no journal.
- **X10** Payroll approved once, payment partially settles. Expected: Payroll journal once; payslip shows partial/remaining actual liability; no double payment.
- **X11** Journal debit 10,000 and credit 9,999 or posting to locked period. Expected: Rejected, no partial journal.
- **X12** Interbranch transfer 15 at 11,000 per unit. Expected: 165,000 XAF reclassified location; entity inventory and revenue unchanged.
- **X13** Bank statement line imported twice, match one receipt to two posted invoice allocations. Expected: Duplicate import deduplicated; exact aggregate amount; unresolved difference visible.
- **X14** Delete or edit posted movement/journal via UI or API. Expected: Denied; only linked approved correction; original visible.
- **X15** Native binary without SQLCipher (PRAGMA cipher_version absent). Expected: Sensitive offline DB refused; no plaintext data; release gate fails.
- **X16** Employee attempts another employee payslip or HR export. Expected: 403/404, no data or cached record; audit redacted.
- **X17** French UI at 320 CSS px, long OEM ref and XAF amount, keyboard navigation. Expected: No page overflow; all controls labelled; readable priority fields; focus visible.
- **X18** Restore isolated backup and replay outbox after simulated outage. Expected: Measured RPO/RTO, stock/GL reconciled, no duplicate effect, verified before restore gate.
- **X19** Maker and first reviewer attempt to reuse same identity for treasury second approval. Expected: Rejected; no executable payment instruction before two distinct approvals.
- **X20** Approved leave cancelled with same employee attempting approval. Expected: Denied until independent supervisor approves cancellation; entitlement restored once.

## Remaining production prerequisites
- Owner confirms strict vs policy-based routine sale release, exact approval thresholds and independent deputies/roles. Pilot defaults strict; no high-risk override without configuration.
- Physical site survey, hardware, internet and UPS, printer/scanner models, local gateway need and actual peak transaction volume.
- Actual catalog, OEM source licensing, fitment evidence, stocktake, cost data and opening customer/supplier balances.
- Taxpayer status and current DGI electronic invoicing obligations, approved provider/API and permitted offline invoice/release behavior; accountant approves SYSCOHADA account mapping and valuation/period policy.
- Data processing roles, retention, lawful bases, backup geography and data protection compliance verified by appropriate professionals.
- Client UAT and commercial quote; no implementation, installation or compliance certification completed by this document.
- Actual branch hierarchy, establishment identifiers, assigned warehouses/shops, employee assignments, local fiscal numbering and cost-centre policy. Demo grouping is illustrative.
- Verified full applicable revised SYSCOHADA chart, accounting regime, statutory statement/DSF edition mappings, opening balances and independent accountant sign-off; chart and official forms themselves are not embedded as verified datasets in this specification.
- Actual contracts, salary structures, current applicable Cameroon labour/collective-agreement and CNPS/DGI rules, contribution risk categories and approved payroll rule pack; independent HR/payroll review and parallel calculation.
- Mobile device/OS models, approved distribution/signing, trusted server endpoint and printer models; native Android/iOS builds and real-device tests not yet performed.
- Feature-to-operation traceability is grouped, not a verified one-to-one decomposition of every compound baseline bullet. During implementation resolve remaining exact structured-field sub-schemas, report DTOs, localized labels and per-line transitions into tested contracts; do not mark production complete while unresolved.
- Confirm stock costing and sales recognition policy with accountant; strict offline default remains until fiscal rule validation.
- Independent workflow/domain review must validate all generated contracts, including exception/retry paths, per-action least privilege, report schemas, data migrations, and mandatory statutory packs.

## Specification verification
PASS: unique IDs, module coverage, screen links, method/path uniqueness, role names, no auditor POST, test status
All test cases are requirements, not execution evidence. No actual source code, migrations, native build, security test, accountant signoff or client acceptance is provided. Some structured field sub-schemas, per-line variants and report projections still need implementation-level closure.

## References
- [OHADA AUDCIF and revised SYSCOHADA](https://www.ohada.org/en/uniform-act-relating-to-accounting-law-and-financial-information-audcif/) — Accounting baseline; accountant validates applicable regime
- [Cameroon DGI DSF](https://www.impots.cm/fr/declarations-statistiques-et-fiscalesdsf) — Cameroon SYSCOHADA reporting formats
- [Cameroon DGI official General Tax Code 2026 English](https://impots.cm/sites/default/files/documents/CODE%20GENERAL%20DES%20IMPOTS%202026%20DGI%20VERSION%20ANGLAISE.pdf) — Verify invoicing, electronic fiscal obligations and tax regime before implementation; not a compliance certification
- [Cameroon Law No. 2024/017 on personal data protection](https://www.prc.cm/en/news/the-acts/laws/7602) — Privacy legal review
- [Auto Care ACES](https://www.autocare.org/aces) — Automotive product fitment interchange
- [Auto Care PIES](https://www.autocare.org/pies) — Product information interchange
- [Auto Care FAQs](https://www.autocare.org/about-us/frequently-asked-questions) — Fitment data must be researched, created or purchased; standards do not supply product-specific fitment
- [OWASP ASVS](https://asvs.owasp.org/) — Security verification baseline ASVS 5.0.0
- [PostgreSQL explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html) — Concurrent stock reservation and posting controls; verify selected deployed major docs
- [Spring Modulith events](https://docs.spring.io/spring-modulith/reference/events.html) — Durable transactional publication guidance; verify selected compatible release
- [CNPS Cameroon employer obligations](https://www.cnps.cm/fr/?Itemid=134&showall=1) — Official contribution branch and employer obligations; verify latest effective rule texts and risk classification before production
- [Cameroon DGI IRPP guidance](https://www.impots.cm/fr/document/tout-savoir-sur-lirpp) — Employer withholding and remittance guidance; verify effective legal rule pack
- [Cameroon DGI IRPP calculation guidance](https://www.impots.cm/en/node/1254) — Reference for validation of payroll tax bases, brackets and levies; not complete statutory payroll rule pack
- [Expo SQLite SQLCipher documentation](https://docs.expo.dev/versions/latest/sdk/sqlite/) — Native SQLCipher build requirement and runtime cipher verification; not supported in Expo Go
- [OHADA AUDCIF official overview (adopted 2017)](https://www.ohada.org/acte-uniforme-relatif-au-droit-comptable-et-a-linformation-financiere-audcif/) — Revised SYSCOHADA accounting baseline; actual chart and applicable regime separately verified
- [Expo SQLite SQLCipher](https://docs.expo.dev/versions/latest/sdk/sqlite/) — Native build and cipher_version check; Expo Go is not encryption evidence
- [OWASP ASVS 5.0.0](https://asvs.owasp.org/) — Risk-mapped web/API verification baseline
- [OWASP MASVS](https://mas.owasp.org/MASVS/) — Mobile security control mapping and MASTG tests
- [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/) — Accessible web design target; actual checks needed

---
## Annex A — Retained v1.1.0 baseline (historical text)
The following original specification is incorporated to preserve all existing workflows, requirements, data models, API proposals and tests. If inconsistent with v1.2, use the current master contracts and strict control invariant; resolve discrepancies in an ADR before implementation.

# OPES AUTO
## Multi-branch Automotive Spare Parts ERP, HR, Payroll & SYSCOHADA Accounting
**OPES-AUTO-SRS-001 · v1.1.0 · 5 December 2026**
> Consolidated replacement for v1.0.0. Proposed engineering requirements, not evidence of implementation or compliance. All release gates pending.

## 1. Document control

**Id:** OPES-AUTO-SRS-001  
**Version:** 1.1.0  
**Date:** 2026-12-05  
**Status:** Expanded proposed engineering baseline; supersedes v1.0.0; not implemented, tested, certified or client-approved  
**Product:** OPES AUTO  
**Subtitle:** Multi-branch Automotive Spare Parts ERP, HR, Payroll & SYSCOHADA Accounting  
**Owner:** Opesware Technologies  
**Normative Language:** MUST denotes an engineering requirement; SHOULD denotes a recommended default. Every production gate must have evidence.  

## 2. Product scope and deployment

**Deployment:** Standalone, single legal entity per installation, configurable multi-branch hierarchy with many physical warehouses and retail shops; one central database and controlled offline operations; no SaaS tenant sharing.  
### Initial Locations

**Warehouses:** 5  
**Shops:** 3  
**Branches:** Not yet supplied by client; configurable. Demo uses 3 synthetic branches.  

**Initial References:** 2000  
### Capacity Design Targets

**Locations:** 50  
**Skus:** 100000  
**Users:** 250  
**Concurrent Users:** 75  
**Posted Movement Lines:** 10000000  
**Branches:** 25  
**Employees:** 1000  

### Languages

- en-CM
- fr-CM

**Currency:** XAF (FCFA)  
**Timezone:** Africa/Douala; persist UTC  
### Out Of Scope

- Multi-company consolidation and SaaS billing
- Vehicle repair/workshop management
- Customer public e-commerce and marketplace
- Automatic authoritative global OEM/fitment data without licensed sources
- Certified fiscal integration until approved provider and taxpayer regime are confirmed
- Multiple separate legal entities with statutory group consolidation; branch management consolidation within one entity is in scope.


## 3. Architecture and policy decisions

- Use one self-hosted central application and PostgreSQL authority; all eight locations connect directly, not via one another. Modular monolith rather than microservices; extract only with demonstrated need.
- Stock manager authorizes each non-routine stock movement; ordinary sale release uses a versioned, manager-approved sellable allocation and owner-approved policy. Strict per-sale approval mode is available; pilot baseline is strict until client accepts routine policy. Offline release in strict mode requires specific pre-approved order and lawful fiscal handling.
- Owner has broad business visibility and administration, but cannot bypass posting rules, delete history, approve own sensitive request or silently change permissions. Assign independent approver and deputy; no shared credentials.
- Default cost method is perpetual company-wide weighted average by SKU; internal transfers preserve carried cost and do not generate revenue. Accountant validates cost policy and SYSCOHADA mappings before production.
- Default offline grant lifetime one shift or 8 hours, whichever shorter; 15-minute inactivity lock, 24-hour maximum stale catalog snapshot for sale eligibility, configurable downward. These are proposed controls, not customer-agreed SLAs.
- Offline mode on managed branch gateway or enrolled native device only for posting-capable commands; PWA supports cached read/draft by default. Central financial posting waits for sync. Offline provisional customer documents are not represented as legally valid tax invoices; refuse release when fiscal rules require online approval.
- Default colors: deep navy and teal accent; no gradients, glows, or unlicensed brand assets. English/French labels and responsive desktop/mobile views.
- No client pricing, quote, hardware procurement, dataset license or installation date is committed by this specification.
- A branch is an operating/accounting dimension of the same legal entity, not a separate company or tenant. Each active physical location has exactly one branch; head office is a branch; virtual transit stock has explicit source/destination ownership dimensions. No warehouse or shop may be reassigned with open movements or unreconciled balances; retain effective-dated history.
- Use one legal-entity GL, with mandatory branch/cost centre on relevant posting lines and system-generated interbranch clearing when needed. Branch reports are internal segment reports; legal entity financial statements exclude/eliminate internal flows. No internal markup or artificial profit.
- HR personnel records are separate from IAM users. Branch assignment is effective-dated and access is separately approved. Offboarding revokes sessions, device grants, access and delegated authority while preserving audit history; unresolved offline allocations remain quarantined for reconciliation.
- Cameroon payroll is statutory rule-pack driven; no production activation without current verified legal sources, effective dates, category/risk/base/ceiling definitions, independent validation and payroll parallel run. Do not infer rates from historic PDFs or assume tax relief.
- Expo native Android/iOS application is a required product deliverable, not a responsive website wrapper. Android-first rollout and iOS support; native development/release builds are required for encryption and printing where supported.

## 4. Architecture and technology stack

**Pattern:** DDD modular monolith; bounded modules with public ports; domain events and transactional outbox for asynchronous side effects; synchronous ACID stock, sale, payment and accounting posting; read models for dashboards; no distributed stock writes or database replication between sites.  
### Stack

**Backend:** Java 21 LTS; compatible supported Spring Boot and Spring Modulith release; Spring Security; Spring Data JPA for aggregates, JDBC/native SQL for locks and bulk/reporting; Bean Validation; Maven Wrapper  
**Database:** Supported PostgreSQL major (baseline 17, current security patch); Flyway; UUIDv7 or UUID; NUMERIC for money/quantity; database constraints  
**Web:** React + TypeScript + Vite, React Router, TanStack Query/Table, Tailwind CSS, shadcn/ui, Lucide, i18next, installable PWA  
**Mobile:** Expo/React Native + TypeScript, Expo Router, TanStack Query, React Hook Form/Zod, expo-sqlite with SQLCipher, expo-secure-store/OS keystore, expo-camera, expo-local-authentication for local unlock only, expo-notifications (opt-in), generated API client, signed development/production builds (EAS or controlled local native builds), Maestro/Detox E2E; pin compatible supported versions at implementation.  
**Auth:** Self-hosted OIDC provider (Keycloak baseline); Authorization Code + PKCE; web BFF HttpOnly session; no long-lived bearer tokens in browser storage; device enrollment; separate offline signed grants  
**Edge:** Optional managed Linux branch gateway with encrypted durable local command journal, local HTTPS, single writer per allocated bucket; no central PostgreSQL replica or master-master replication; browser uses gateway while WAN down  
**Proxy:** Nginx with TLS; site VPN for administration and branch connectivity; no exposed database or management ports  
**Contracts:** OpenAPI 3.1, generated TypeScript clients, RFC 9457 problem details; versioned sync envelopes  
**Ops:** Docker Compose, Ubuntu Server LTS, pgBackRest or equivalent PITR, encrypted offsite backup, Prometheus/Grafana, OpenTelemetry/structured logs; no Kafka/Kubernetes requirement  
**Testing:** JUnit, Testcontainers PostgreSQL, ArchUnit/module verification, Playwright, mobile E2E, k6, dependency/SBOM and security scanning  

### Topology

- Central server at HQ or owner-controlled data center; private networking and TLS; dedicated backup target outside the primary failure domain.
- Five warehouses and three stores connect directly to central API. WAN failover via secondary internet/SIM where available; UPS at server, routers and gateways.
- Managed gateway optional per site for uninterrupted local work; isolated native devices may use separately allocated signed rights; no overlapping allocation between gateway and device.
- Remote owner access through authenticated HTTPS/VPN and MFA; real-time authorized updates when connected; stale snapshots and pending movements clearly flagged.
- All branch operations share the same server and database. Branch filters and per-resource ownership are server-derived; location access requires explicit effective assignment and branch permission. Cross-branch transfer approvals check both locations and manager scope.

### Repository

- backend/ (one package per module; domain, application, infrastructure, api)
- apps/web/
- apps/mobile/
- apps/edge/
- packages/api-client/
- packages/design-tokens/
- packages/i18n/
- infra/compose/
- infra/backup/
- docs/adr/
- docs/openapi/
- tests/e2e/
- tests/load/
- tests/security/
- packages/design-tokens/ (shared web/mobile tokens, localization conventions)
- packages/contracts/ (generated types; versioned mobile sync contracts)
- backend payroll rule-pack fixtures and finance statement mapping fixtures (verified sources and test vectors; never real payroll in demos)

### Transaction Rules

- All inventory postings require authorized command, expected aggregate version, idempotency key and deterministic locks; reject negative balance and inconsistent quantities.
- Use database unique constraints for command id, movement source line/type and financial source event; lock SKU cost row and affected stock rows in globally consistent order; retry deadlock/serialization failures bounded with same idempotency key.
- Commit movement entries, balance projection, associated journal/subledger, authorization consumption, command response and outbox atomically where applicable; no post-commit email or report failure may undo a valid transaction.
- Balance stock postings as paired source/destination quantities per SKU/base UOM (including external virtual source/sink); financial journals balanced independently in XAF.
- Module schemas owned by modules; cross-module mutation through typed application ports within same transaction; no cross-module table writes or circular dependencies.
- Outbox delivery at least once; consumer inbox dedupe; retry backoff and dead-letter/review; reconcile projection totals with ledger. No event sourcing requirement.
- Effective-dated branch/employee assignment, source document and posting rule version are snapshotted at transaction time; later master edits do not change historic accounting or audit dimensions.
- Payroll finalization, payroll GL posting and durable event record commit atomically; payout is separately confirmed and reconciled. Financial documents, payroll and high-risk HR approvals never use offline authoritative posting.


## 5. Multi-branch management

### Hierarchy

- Organization (one legal entity) → branch (one or more) → physical location (warehouse/shop/office) → storage bin / cash register; departments and cost centres have effective-dated branch ownership.
- Virtual transit, quarantine and external sinks are special inventory dimensions; a virtual transit record references its originating/destination physical location and cannot be selected as a POS store.
- Demo only: Branch A WH1/WH2/Shop1; Branch B WH3/WH4/Shop2; Branch C WH5/Shop3. Actual mapping is configurable, not assumed.

### Configuration

- Unique branch code, branch name, address, status, legal establishment details, assigned manager, locale, time zone, fiscal series and approval thresholds; shared SKU master, optional approved branch price lists and reorder points.
- Branch-specific banks/cash desks, warehouses, shops, departments, staff, budgets and cost centres; branch numbering remains unique within legal/fiscal scope and cannot be duplicated on migration.
- Creation and closure are approved; no closing with unresolved stock, cash, assets, transfers, financial or payroll obligations; retain historical records.

### Authorization

- Role grants may be entity-wide, branch-wide, or explicitly constrained to locations; deny by default and never expand a location grant to all of a branch. Branch manager sees own scoped branch, not other branches; salary and audit fields require separate privileges.
- Interbranch transfer requester may specify destination and preferred source; source visibility can be limited to availability indicators if authorized, without leaking cost or sensitive records. Stock manager must cover both source and destination or independent authorized approval chain covers both.
- Branch reassignment requires approval and effective date, revokes old grants and clears caches on sync; historic transactions retain original branch. Existing offline grant is never reissued until consumed/remaining quantities reconciled or quarantined.

### Accounting

- All ordinary sales/revenue and COGS attributed to selling branch; physical inventory and transit preserve ownership and value; cross-branch movement has no external revenue, COGS or VAT merely because of internal relocation, subject to legal fiscal documentation review.
- Branch journal dimensions mandatory for branch-specific lines, optional HQ dimension only under approved rule; internal cash and clearing posted balanced with explicit due-to/due-from or paired analytic dimensions where needed; entity-wide reports reconcile without double-counting.
- Branch-level operating reports and stock/AR/AP ownership rules; customer and supplier master shared but documents retain originating branch. Shared party debt is not duplicated when aggregating branch reports; receipts may be allocated across branches only with authority and clearing.
- No branch is treated as a separate statutory entity. Branch balance sheet is management-only where allocations and internal clearing are complete; legal-entity statements use verified SYSCOHADA presentation.


## 6. Functional modules

### M01 — Organization, Branches & Locations

**Route:** /settings/branches  
#### Roles

- Owner
- Administrator

#### Features

- Business legal profile
- NIU and registration fields
- warehouses, shops, zones, aisles, racks, bins
- operating hours
- numbering series
- location hierarchy
- active/closed locations
- document settings
- Branch code, legal establishment details, NIU/tax office where applicable, manager, region, cost/profit centre and branch budget
- Branch hierarchy and departments, branch-specific pricing/numbering/approval defaults, active status, effective-dated physical site assignment
- Company-wide versus branch/location reports, cross-branch transfers, branch onboarding/closure, assigned cash registers

**Workflow:** Create branch → assign authorized manager/cost centre → create and attach physical locations → configure policy/numbering/cash desks → assign personnel and access → validate opening balances → activate. Close only after stock, transit, cash, payroll, GL and open work reconcile.  
#### Reports

- Location directory
- staff assignment
- location status
- Branch directory and hierarchy
- Branch operating and reconciliation status

#### Collaborates With

- M02


### M02 — Identity, Access & Employee Accounts

**Route:** /settings/employees  
#### Roles

- Owner
- Administrator
- Auditor

#### Features

- Named users
- roles and permissions
- location scopes
- MFA
- access lifecycle
- device enrollment
- sessions
- temporary delegation
- approval separation
- access review
- Distinct employee personnel ID and identity subject; joiner/mover/leaver integration from HR with independent IAM approval
- Effective branch and location role grants, field-level salary/personnel access

**Workflow:** Invite → verify identity → assign role/location → enroll → activate; revoke sessions and grants on exit  
#### Reports

- Access matrix
- login history
- permission changes
- inactive accounts

#### Collaborates With

- M25


### M03 — Parts Catalog & Master Data

**Route:** /parts  
#### Roles

- Catalog Clerk
- Stock Manager
- Owner

#### Features

- Internal immutable SKU
- EN/FR names
- category and manufacturer brand
- manufacturer number
- OEM references
- alternative part numbers
- supersessions
- GTIN and internal barcode
- UOM conversion
- pack sizes
- condition
- images
- dimensions
- warranty
- taxable category
- serial/lot tracking
- duplicate review
- lifecycle
- supplier SKU

**Workflow:** Draft part → validate references/UOM → review duplicates → approve → publish; retire without deleting historical links  
#### Reports

- Catalog completeness
- duplicates
- items without barcode
- inactive parts

#### Collaborates With

- M01
- M02


### M04 — Vehicle Fitment & Cross Reference

**Route:** /parts/compatibility  
#### Roles

- Catalog Clerk
- Salesperson
- Stock Manager

#### Features

- Truck make/model/series/year range
- engine code
- axle/chassis range
- gearbox
- VIN lookup only where licensed
- market qualifiers
- compatibility evidence and review
- directional replacement relation
- alternative/OEM search
- unknown/unverified indicators

**Workflow:** Enter part/VIN attributes → retrieve exact references and candidates → validate qualifiers → record selected part and evidence; ambiguous matches require review  
#### Reports

- Fitment coverage
- unverified links
- replacement chains
- supplier evidence

#### Collaborates With

- M03


### M05 — Inventory Ledger & Availability

**Route:** /inventory/stock  
#### Roles

- Stock Manager
- Warehouse Clerk
- Owner
- Auditor

#### Features

- Location/bin stock
- lot/serial
- saleable/quarantine/damaged/in-transit buckets
- reservations
- offline earmarks
- cost history
- movement history
- as-of stock
- barcode lookup
- reorder points
- immutable ledger
- negative-stock block

**Workflow:** Authorized source command → validate allocation and locks → append paired movement → update projection/journal → publish status  
#### Reports

- Stock by location
- on-hand vs available
- movements
- valuation
- aging
- stockout
- reconciliation

#### Collaborates With

- M01
- M02
- M03


### M06 — Transfer Requests & Approvals

**Route:** /transfers  
#### Roles

- Shop Manager
- Shop Employee
- Stock Manager
- Owner

#### Features

- Stock request
- sourcing suggestions
- quantity approval/partial approval
- reservation
- change invalidation
- cancellation
- multi-line approval
- delegation
- reason
- linked documents
- status timeline
- notifications

**Workflow:** Shop requests → stock manager approves or rejects → reserve source stock → dispatch and receive through M07 → resolve discrepancies  
#### Reports

- Pending approvals
- transfer turnaround
- transfer history
- fill rates
- approvals by employee

#### Collaborates With

- M05
- M02


### M07 — Warehouse Dispatch & Receiving

**Route:** /warehouse/operations  
#### Roles

- Warehouse Clerk
- Shop Employee
- Stock Manager

#### Features

- Pick/pack list
- bin scanning
- dispatch note
- package seal
- carrier/driver reference
- shipment tracking
- in-transit
- receipt quantity per line
- partial receipt
- quarantine
- discrepancy cases
- proof of handover

**Workflow:** Pick approved lines → scan and dispatch → source decreases/transit increases → destination receiver independently confirms → accepted stock increases/transit decreases → resolve shortages  
#### Reports

- Dispatch and receipt register
- in-transit aging
- delivery discrepancies
- staff accuracy

#### Collaborates With

- M06
- M05


### M08 — Stocktake, Adjustments & Loss Control

**Route:** /inventory/counts  
#### Roles

- Stock Manager
- Warehouse Clerk
- Auditor
- Owner

#### Features

- Blind cycle counts
- count scope/freeze
- counted qty
- second recount
- variance review
- expiry/damage
- write-off
- found-stock quarantine
- approvals
- compensating entries
- stock correction report

**Workflow:** Open count snapshot → independent count → compare cutoff and movements → recount material variances → approve → post adjustment  
#### Reports

- Count variance
- shrinkage
- damage
- adjustment approvals
- audit evidence

#### Collaborates With

- M05
- M02


### M09 — Suppliers & Procurement

**Route:** /purchasing/orders  
#### Roles

- Buyer
- Stock Manager
- Finance
- Owner

#### Features

- Supplier directory/terms
- request for quotation
- purchase requisition
- purchase order
- approval threshold
- partial delivery
- expected arrival
- supplier price history
- backorders
- cancellation
- import purchase currency

**Workflow:** Requisition → compare quotations → approved PO → goods receipt → invoice match → payment  
#### Reports

- Open PO
- spend by supplier
- delivery performance
- purchase price variance

#### Collaborates With

- M03
- M05
- M10


### M10 — Goods Receiving & Supplier Returns

**Route:** /purchasing/receipts  
#### Roles

- Warehouse Clerk
- Stock Manager
- Finance

#### Features

- Approved PO receiving
- accepted/rejected quantity
- quality inspection
- lot/serial
- non-PO emergency receipt with approval
- supplier return
- credit note link
- landed-cost allocation
- receipt-invoice matching

**Workflow:** Receive against PO → count/inspect → accept or quarantine → authorize posting → reconcile invoice; return approved quantities and track credit  
#### Reports

- GRN
- returns
- unmatched receipts/invoices
- discrepancy
- landed costs

#### Collaborates With

- M05
- M09
- M17


### M11 — Pricing, Discounts & Quotations

**Route:** /sales/quotes  
#### Roles

- Salesperson
- Shop Manager
- Owner

#### Features

- Retail/wholesale price lists
- customer-tier pricing
- quantity breaks
- validity dates
- floor/margin limits
- quote revisions
- discount approval
- tax snapshots
- expiry and conversion
- no stock reservation without explicit action

**Workflow:** Find part → select price list → draft quote → approve exceptional discount → send/print → convert to sale or expire  
#### Reports

- Price history
- discounts
- quote conversion
- margins
- overrides

#### Collaborates With

- M03
- M04
- M12


### M12 — Sales & Point of Sale

**Route:** /sales/pos  
#### Roles

- Cashier
- Salesperson
- Shop Manager

#### Features

- Fast barcode/OEM search
- cart
- stock reservation
- compatible alternatives
- customer selection
- cash/card/mobile money/bank/credit split tender
- invoice
- release authorization
- partial fulfillment
- receipts
- suspended carts
- reprint audit
- offline controlled sale

**Workflow:** Select part → validate price/stock → approve exceptions → verify payment or credit authorization → post invoice and release linked fulfillment → print receipt  
#### Reports

- Sales by shop, staff, SKU
- units
- tax
- margin
- returns-adjusted sales
- tender totals

#### Collaborates With

- M05
- M11
- M13
- M15
- M16
- M17


### M13 — Customers, Credit & Receivables

**Route:** /customers  
#### Roles

- Salesperson
- Finance
- Owner

#### Features

- Customer/contact record
- company and fleet details
- credit limit/terms
- outstanding balances
- aging
- partial settlement
- deposit
- statement
- debt collection
- dispute
- credit hold
- approved write-off
- credit override

**Workflow:** Register customer → approve credit limit → validate available credit → post invoice → allocate payments → follow up overdue debt  
#### Reports

- Aged receivables
- statements
- overdue accounts
- credit exposure
- collections

#### Collaborates With

- M02
- M12
- M15
- M17


### M14 — Sales Returns, Warranty & Refunds

**Route:** /sales/returns  
#### Roles

- Shop Employee
- Shop Manager
- Stock Manager
- Finance

#### Features

- Original sale lookup
- return eligibility
- quantity caps
- condition/serial check
- warranty claim
- exchange
- inspection quarantine
- credit note
- refund approval
- reversal and cash reconciliation

**Workflow:** Request return → inspect against invoice → approve quantity and refund → receive to appropriate bucket → post credit/refund → close case  
#### Reports

- Return reasons
- refund register
- warranty aging
- return rate
- rejected returns

#### Collaborates With

- M05
- M12
- M15
- M17


### M15 — Cash, Payments & Shift Control

**Route:** /cash/shifts  
#### Roles

- Cashier
- Finance
- Shop Manager
- Owner

#### Features

- Opening float
- tender transactions
- change
- payment references
- pending/confirmed/failed payment
- split tender
- cash expenses
- safe drops
- deposits
- opening/closing count
- cash variance
- reconciliation
- payment reversal

**Workflow:** Open shift → receive tender → verify provider/record cash → close blind count → supervisor reconciles variance → deposit or carry float  
#### Reports

- Cash book
- shift variance
- mobile money and bank reconciliation
- receipts
- deposits

#### Collaborates With

- M02
- M17


### M16 — Stock Release & Customer Fulfillment

**Route:** /sales/fulfillment  
#### Roles

- Cashier
- Warehouse Clerk
- Shop Employee
- Stock Manager

#### Features

- Pick ticket
- policy or order-specific release approval
- staged pickup
- partial fulfillment
- identity/recipient reference
- delivery proof
- uncollected order
- reservation expiry
- release quantities bounded by paid/credit-authorized order

**Workflow:** Approve/redeem order authorization → scan pick → confirm handover → post exact quantity and COGS; refund/cancel unfulfilled remainder through controlled workflow  
#### Reports

- Pending pickup
- release register
- partial fulfillment
- payment-to-release exceptions

#### Collaborates With

- M05
- M12
- M15


### M17 — SYSCOHADA Accounting & Tax

**Route:** /finance  
#### Roles

- Finance
- Accountant
- Owner
- Auditor

#### Features

- Double-entry GL
- SYSCOHADA mapping
- customer/supplier subledgers
- journals
- period locks
- XAF
- tax rules effective dated
- cash/bank
- expenses
- accruals
- landed cost
- COGS
- credit notes
- asset/expense categories
- accountant exports
- fiscal adapter and acknowledgement
- Complete verified revised SYSCOHADA chart of accounts, account hierarchy and versioning; statutory statement mappings; configured normal system or legally applicable minimal cash system
- Accounting journals and sequences, general and auxiliary ledgers, opening balances, manual journal maker/checker, recurring entries, accruals/prepayments, provisions, impairments, FX, VAT, withholding, statutory financial statement notes, closing and retained earnings
- Branch and cost-centre dimensions; internal clearing and consolidated entity reporting; payroll, asset, budget and treasury integration; export mapping for Cameroon DSF

**Workflow:** Business command → validate period/tax/account mapping → balanced journal → reconcile → close period with approval → export reports  
#### Reports

- Trial balance
- GL
- P&L
- balance sheet
- cash flow
- AR/AP aging
- VAT reports
- inventory-to-GL reconciliation
- Statutory balance sheet and income statement with comparative periods and notes
- Statutory cash flow statement and supporting reconciliations
- Account activity, journal register, control account reconciliation, branch P&L, consolidated company statements

#### Collaborates With

- M02
- M05
- M25
- M27
- M29
- M30
- M31


### M18 — Supplier Invoices & Payables

**Route:** /finance/payables  
#### Roles

- Buyer
- Finance
- Owner

#### Features

- Supplier invoice registration
- duplicate invoice detection
- 2/3-way matching
- price/quantity tolerance
- prepayments
- credit notes
- due dates
- payment approvals
- supplier statement
- withholding configuration

**Workflow:** Record invoice → match PO and GRN → resolve variance → approve payable → authorize payment → reconcile bank  
#### Reports

- Aged payables
- due payments
- unmatched invoices
- supplier balances

#### Collaborates With

- M09
- M10
- M15
- M17


### M19 — Replenishment & Stock Planning

**Route:** /inventory/replenishment  
#### Roles

- Stock Manager
- Buyer
- Owner

#### Features

- Location min/max
- safety stock
- lead time
- ABC/XYZ
- historical demand
- dead-stock detection
- suggested transfers before purchasing
- supplier order suggestions
- demand exceptions

**Workflow:** Review suggestion → compare available network stock → create transfer or requisition → approval; no automatic release  
#### Reports

- Reorder list
- stock coverage
- stockout rate
- turnover
- dead stock
- forecast error

#### Collaborates With

- M05
- M06
- M09
- M12


### M20 — Owner Dashboard & Analytics

**Route:** /dashboard  
#### Roles

- Owner
- Stock Manager
- Finance
- Shop Manager

#### Features

- All-location or scoped KPI
- drill-through to source
- sales vs targets
- gross/net profit distinction
- stock value
- available and transit
- debts
- overdue approvals
- offline site freshness
- exception and employee activity
- export

**Workflow:** Choose location/date → review KPI → drill into transactions → assign exception → review closure  
#### Reports

- Executive report
- store comparison
- SKU profitability
- employee activity
- stock and cash risk

#### Collaborates With

- M05
- M06
- M12
- M13
- M15
- M17
- M18


### M21 — Audit, Fraud Controls & Exceptions

**Route:** /audit  
#### Roles

- Owner
- Auditor
- Stock Manager
- Finance

#### Features

- Append-only audit
- actor/action/before-after
- login and permission events
- approvals
- export logs
- price overrides
- repeated discrepancies
- duplicate payments
- stale devices
- tamper-evident digests
- incident cases

**Workflow:** Detect exception → triage → assign investigator → add evidence → authorized corrective workflow → close case  
#### Reports

- Audit timeline
- exception aging
- sensitive events
- audit digest verification
- segregation conflicts

#### Collaborates With

- M02
- M05
- M17


### M22 — Offline & Synchronization

**Route:** /sync  
#### Roles

- Administrator
- Stock Manager
- Shop Manager
- Owner

#### Features

- Device/gateway registry
- encrypted local cache
- signed grants
- exclusive quota
- durable outbox
- sync status
- retries
- idempotent inbox
- conflict quarantine
- revocation
- stale data
- reconciliation
- lost-device process

**Workflow:** Allocate signed rights centrally → capture authorized offline operation → durable commit → sync ordered commands → reconcile → release unused rights only after proof  
#### Reports

- Pending commands
- site freshness
- grant balances
- rejected events
- reconciliation

#### Collaborates With

- M02
- M05
- M12
- M15


### M23 — Documents, Notifications & Integrations

**Route:** /settings/integrations  
#### Roles

- Administrator
- Finance
- Owner

#### Features

- PDF/A4 invoices/GRNs/transfer notes
- thermal receipts
- barcode labels
- versioned templates
- print history
- in-app approval and exception alerts
- optional SMS/email
- accounting exports
- fiscal adapter
- provider callbacks
- retries
- webhook signatures

**Workflow:** Post approved business transaction → render immutable snapshot → deliver/print → record status → retry idempotently  
#### Reports

- Document register
- print/reprint history
- delivery failures
- fiscal status
- integration health

#### Collaborates With

- M06
- M10
- M12
- M17


### M24 — Administration, Imports & Disaster Recovery

**Route:** /settings/system  
#### Roles

- Administrator
- Owner
- Auditor

#### Features

- Setup wizard
- configuration history
- CSV/XLSX staging and preview
- duplicates
- opening balances
- approval
- health checks
- encrypted backup
- restore drill
- upgrade/rollback
- license entitlement
- support access time-bound

**Workflow:** Validate import in staging → reconcile totals → approve opening posting → activate; schedule backup → test restore in isolation → sign off  
#### Reports

- Import errors
- opening reconciliation
- backup/restore status
- upgrade history
- system health

#### Collaborates With

- M01
- M02
- M03
- M05
- M17


### M25 — Human Resources Management

**Route:** /hr/employees  
#### Roles

- Owner
- HR Manager
- HR Officer
- Branch Manager
- Employee Self Service

#### Features

- Personnel registry with unique matricule, effective-dated branch/department/job/manager, contact and emergency details, employment status, CNPS registration, tax attributes and restricted salary information
- Employment contracts (CDI/CDD and other lawful categories), probation, amendments, renewals, contract expiry, scanned documents and certificates; separate restricted document ACL
- Onboarding checklists, employee transfers, promotions, compensation history, disciplinary records with restricted access, resignation/termination, asset clearance and final settlement request
- Employee directory with redacted fields; approved employee self-service requests; human review of sensitive actions; employment history never silently overwritten
- Personnel access by purpose/role; encrypted documents; consent or other lawful basis and retention by record class

**Workflow:** Create personnel record → HR verifies → approve contract/assignment → provision IAM access independently → track amendments and transfers → initiate exit → calculate settlement, recover assets, revoke access and archive lawfully.  
#### Reports

- Headcount by branch/department
- Contract expiry and turnover
- Employee movement history
- Onboarding/offboarding checklist
- Restricted compensation register

#### Collaborates With

- M01
- M02
- M26
- M27
- M28
- M29


### M26 — Attendance, Leave & Scheduling

**Route:** /hr/attendance  
#### Roles

- HR Manager
- HR Officer
- Branch Manager
- Employee Self Service

#### Features

- Work calendars, holidays, shift templates, rosters, overtime rules, break periods, clock-in/out, approved timesheets, attendance exceptions
- Native mobile attendance and managed kiosk optional; offline signed check-in event pending verification; device clock skew and duplicate detection; no continuous GPS tracking
- Leave types, accrual, carryover, caps, eligibility and balances by effective-dated employment policy; maternity/sick leave and restricted evidence; pending requests reserve entitlement
- Leave request/approval, substitutions, cancellation, overlapping shifts and cross-branch assignment checks; independent attendance correction; payroll period freeze

**Workflow:** Publish roster → collect attendance → supervisor reviews exceptions and leave → HR verifies and closes timesheet period → payroll consumes approved version; corrections after freeze require adjustment or approved reopening.  
#### Reports

- Daily attendance
- Lateness and absence
- Overtime register
- Leave balances and liability inputs
- Shift coverage by branch
- Payroll attendance reconciliation

#### Collaborates With

- M25
- M27


### M27 — Payroll & Statutory Contributions

**Route:** /hr/payroll  
#### Roles

- HR Manager
- Payroll Officer
- Finance
- Accountant
- Owner
- Employee Self Service

#### Features

- Effective-dated pay components, salaries, allowances, benefits, overtime, bonuses, commission on eligible approved net sales, arrears, pro-rata, deductions, advances/loans, final pay
- Cameroon CNPS employer/employee contribution bases, ceilings, risk classes and category rules, IRPP withholding, CAC and other applicable statutory levies; versioned official-source rule packs with precision, rounding and effective dates
- Payroll preview, exception queue, independent review and approval, immutable finalized batch, approved correction/arrears batch, payroll journal and branch/cost-centre allocation
- Individual payslips, employee payment status, bank or mobile money batch export with beneficiary verification and independent authorization, partial/failed payment handling
- Statutory declarations, remittance obligations, payment reconciliation, CNPS/IRPP schedules and accountant-approved export; no claimed live authority integration without approved access

**Workflow:** Freeze approved attendance and pay inputs → calculate draft → verify rules and exceptions → HR/payroll maker submits → independent Finance reviewer → independent authorized approver → finalize/post GL once → separately authorize payout → reconcile provider/bank → issue restricted payslips → remit and reconcile statutory liabilities.  
#### Reports

- Payroll register
- Gross-to-net and employer cost
- Payroll journal by branch
- CNPS/IRPP and other statutory schedules
- Payout/failed payment reconciliation
- Advances/loans and final settlement

#### Collaborates With

- M25
- M26
- M17
- M30
- M31


### M28 — Recruitment, Performance & Employee Development

**Route:** /hr/talent  
#### Roles

- HR Manager
- HR Officer
- Branch Manager
- Employee Self Service

#### Features

- Position requisitions and headcount budget approval, vacancy, candidate pipeline, interviews, offers and consent/retention
- Onboarding handoff to HR; no automatic recruitment discrimination scoring; restricted notes and candidate data
- Individual goals and KPIs, review cycles, appraisal, acknowledgement and appeals, training plans, attendance, certification expiry and approved training expense
- Disciplinary case references and performance improvement plans with restricted visibility; no automatic pay deductions or termination

**Workflow:** Approve vacancy → manage applicants → review and approve offer → convert hired candidate to personnel record → agree objectives → review performance → approve training/development plan.  
#### Reports

- Vacancies and time to fill
- Training completion/cost
- Appraisal completion
- Certification expiry
- Headcount budget variance

#### Collaborates With

- M25
- M30


### M29 — Fixed Assets Management

**Route:** /finance/assets  
#### Roles

- Finance
- Accountant
- Owner
- Branch Manager

#### Features

- Asset registry, tagging, acquisition, capitalization, class, custodian, branch, component, useful life, residual value, depreciation methods and schedules
- Asset transfers, assignment to employee, maintenance/condition, physical verification, impairment, revaluation only where applicable, disposal/sale and gain/loss
- Accounting link to supplier invoice, capital expenditure, assets under construction, depreciation and accumulated depreciation; maker/checker and period lock

**Workflow:** Approve acquisition → register asset and capitalization basis → assign custodian/branch → review depreciation proposal → post approved schedule → verify or transfer → approve disposal and post gain/loss.  
#### Reports

- Asset register
- Depreciation schedule
- Movement and custodianship
- Asset physical reconciliation
- Disposal gain/loss
- Capital expenditure

#### Collaborates With

- M17
- M18
- M25
- M30


### M30 — Budgeting, Cost Centres & Management Accounting

**Route:** /finance/budgets  
#### Roles

- Owner
- Finance
- Accountant
- Branch Manager

#### Features

- Branch/department/cost/profit centre hierarchy, fiscal year budgets by account/month, versions and approval, commitments, forecast, actual versus budget
- Configurable soft/hard budget checks for procurement and expenditure; approved override reason; no double counting commitments after invoice
- Cost allocation driver rules with balanced allocation journals, branch P&L, sales margin, payroll and operating expense attribution, allocation history
- Consolidated internal report with no duplicate branch clearing, direct/allocated cost drill-down and elimination/reconciliation

**Workflow:** Prepare branch budget → consolidate review → authorize version → reserve commitments → convert to actuals → compare and explain variance → approve amendments.  
#### Reports

- Budget versus actual
- Branch profit and contribution
- Cost centre expenses
- Commitments and forecasts
- Allocation reconciliation

#### Collaborates With

- M01
- M09
- M17
- M27
- M29


### M31 — Treasury & Bank Reconciliation

**Route:** /finance/treasury  
#### Roles

- Finance
- Accountant
- Owner
- Treasury Officer

#### Features

- Bank accounts, cashboxes, mobile money clearing, payment instruments, deposits, withdrawals, internal cash transfer in transit, payment proposals and dual authorization
- Bank statement imports with duplicate protection and reviewable matching; many-to-many partial match, fees, FX, rejected/returned payments and reconciliation items
- Cash forecasting, bank/cash account restrictions, supplier and payroll payment batch settlement, beneficiary change independent verification
- Confirmed actual settlement distinct from initiation; no fake payment provider callback; support manual verified statements and controlled integration adapters

**Workflow:** Create payment proposal → verify beneficiary and supporting documents → approve independently → execute via authorized channel → import/verify statement → match → reconcile and sign off; handle failure/reversal with linked correction.  
#### Reports

- Cash position and forecast
- Bank reconciliation
- Outstanding payments
- Cash transfer in transit
- Payroll/supplier settlement status

#### Collaborates With

- M15
- M17
- M18
- M27


## 7. RBAC and segregation of duties

**Authorization Model:** Deny by default; permission/action + resource location + document state + relationship + policy threshold + maker/checker; enforced server-side on every endpoint, export, event subscription and offline grant. Multi-role union does not bypass explicit denies or separation of duties. Add branch and self/field-level authorization; record purpose and scope for restricted HR exports.  
### Roles

| Role | Scope and constraints |
| --- | --- |
| Owner | All locations; dashboards, reports, configure business and approve designated high-risk operations; no direct stock/journal edits or own sensitive approvals. |
| Administrator | Users, devices, infrastructure/configuration; no stock or financial posting rights unless independently assigned and separation holds; time-limited support. |
| Stock Manager | Network stock view, authorize transfer/reservation, release policy, counts and adjustments within thresholds; cannot approve own request, receive own dispatch, or approve high-risk write-off alone. |
| Deputy Stock Manager | Time-limited delegated approval scope, same restrictions, owner notified. |
| Warehouse Clerk | Assigned locations; pick, pack and dispatch authorized stock, receive approved PO or transfer; cannot approve adjustment or edit ledger. |
| Shop Manager | Assigned shop operations, request transfer, review shifts, approve bounded sales discount if delegated; cannot approve own request or unauthorized stock movement. |
| Shop Employee | Assigned shop; request stock, confirm actual receipt, view local sellable stock, pick authorized order; no direct removal, adjustment, dispatch to another location or transfer approval. |
| Salesperson | Assigned shop; catalog/quotes/orders, read permitted selling prices; no stock correction, cost visibility or credit override by default. |
| Cashier | Assigned shop and own shift; POS, payment capture, approved sale release if explicitly assigned; no stock adjustment, independent refunds or shift self-approval. |
| Catalog Clerk | Create draft product and fitment data; publish requires designated reviewer; no stock/price/cost edits outside assigned catalog rights. |
| Buyer | Supplier and requisition/PO drafts; no self-approval, independent goods receipt or bank payment approval. |
| Finance | Payment confirmation, reconciliation, receivables/payables, accountant-approved postings; cannot authorize own payment/refund or inventory adjustment. |
| Accountant | GL mapping, period close, reviewed journals, financial reports; no independent stock movements. |
| Auditor | Read-only authorized scope, audit logs, exports with evidence; no mutations or approval. |
| Branch Manager | Assigned branch and authorized locations; supervise staff/operations, approve attendance/leave within policy, request transfer and review branch financial summaries; no stock authorization without separate Stock Manager grant, no salary detail by default. |
| HR Manager | Authorized HR scope; approve personnel and leave, contract/compensation changes with checker, review payroll; cannot authorize own changes or execute payout. |
| HR Officer | Prepare personnel, contracts, recruitment and attendance; restricted PII scope; cannot approve own changes or finalize payroll. |
| Payroll Officer | Prepare payroll, view only authorized compensation and statutory data; no self-approval or bank execution. |
| Employee Self Service | Own profile, attendance, leave and issued payslips only; no direct editing of protected salary/contract/access fields. |
| Treasury Officer | Prepare and reconcile authorized bank/cash payment batches; never approve own payment or change beneficiary without independent approval. |

### Matrix Columns

- Owner
- Administrator
- Stock Manager
- Warehouse Clerk
- Shop Manager
- Shop Employee
- Salesperson
- Cashier
- Catalog Clerk
- Buyer
- Finance
- Accountant
- Auditor
- Branch Manager
- HR Manager
- HR Officer
- Payroll Officer
- Employee Self Service
- Treasury Officer

**Matrix Notes:** A=authorized action within assigned scope and segregation, R=read within scope, P=propose/request, -=denied; owner can approve high-risk with independent checker; deputy inherits constrained manager permissions. Individual assignments may narrow but never violate hard rules. Branch manager financial read is branch-summary only; field-level grants restrict cost, salary and personal data. Every permission remains scope-limited. Self service is own records only. Deputy is inherited, not an extra matrix column.  
### Matrix

| Action | Owner | Administrator | Stock Manager | Warehouse Clerk | Shop Manager | Shop Employee | Salesperson | Cashier | Catalog Clerk | Buyer | Finance | Accountant | Auditor | Branch Manager | HR Manager | HR Officer | Payroll Officer | Employee Self Service | Treasury Officer |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| View stock across all locations | R | - | R | - | - | - | - | - | - | R | R | R | R | - | - | - | - | - | - |
| View assigned local stock | R | - | R | R | R | R | R | R | R | R | R | R | R | R | - | - | - | - | - |
| Request transfer | P | - | P | P | P | P | - | - | - | - | - | - | - | P | - | - | - | - | - |
| Approve transfer | A | - | A | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - |
| Dispatch approved transfer | - | - | - | A | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - |
| Confirm independent receipt | - | - | - | A | A | A | - | - | - | - | - | - | - | - | - | - | - | - | - |
| Propose stock adjustment/count | P | - | P | P | P | P | - | - | - | - | - | - | - | - | - | - | - | - | - |
| Approve adjustment | A | - | A | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - |
| Direct balance edit/delete posted transaction | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - |
| Create quote/order | - | - | - | - | A | - | A | A | - | - | - | - | - | - | - | - | - | - | - |
| Capture sale payment in assigned shift | - | - | - | - | - | - | - | A | - | - | - | - | - | - | - | - | - | - | - |
| Release specifically authorized sale | - | - | - | A | - | A | - | A | - | - | - | - | - | - | - | - | - | - | - |
| Approve sale stock release | A | - | A | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - |
| Approve discount within limits | A | - | - | - | A | - | - | - | - | - | - | - | - | - | - | - | - | - | - |
| Approve refund or credit override | A | - | - | - | - | - | - | - | - | - | A | - | - | - | - | - | - | - | - |
| Create supplier PO | P | - | P | - | - | - | - | - | - | P | - | - | - | P | - | - | - | - | - |
| Approve supplier PO | A | - | A | - | - | - | - | - | - | - | A | - | - | - | - | - | - | - | - |
| Post authorized accounting adjustment | - | - | - | - | - | - | - | - | - | - | A | A | - | - | - | - | - | - | - |
| View costs and financial statements | R | - | R | - | - | - | - | - | - | - | R | R | R | R | - | - | - | - | - |
| Edit roles and users | A | A | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - |
| View audit trails | R | R | R | - | - | - | - | - | - | - | R | R | R | - | - | - | - | - | - |
| Backup/restore infrastructure | - | A | - | - | - | - | - | - | - | - | - | - | R | - | - | - | - | - | - |
| View own profile, attendance, issued payslip | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | R | - |
| Submit own leave or attendance correction | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | P | - |
| Prepare personnel/contract/assignment changes | - | - | - | - | - | - | - | - | - | - | - | - | - | - | P | P | - | - | - |
| Approve personnel/contract/assignment changes | A | - | - | - | - | - | - | - | - | - | - | - | - | - | A | - | - | - | - |
| Review scoped attendance and leave | - | - | - | - | - | - | - | - | - | - | - | - | - | A | A | P | - | - | - |
| View individual compensation and payroll | R | - | - | - | - | - | - | - | - | - | R | R | - | - | R | - | R | - | - |
| Prepare payroll batch | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | P | - | - |
| Review payroll batch | - | - | - | - | - | - | - | - | - | - | A | A | - | - | A | - | - | - | - |
| Authorize payroll finalization | A | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - |
| Prepare payment batch | - | - | - | - | - | - | - | - | - | - | P | - | - | - | - | - | - | - | P |
| Authorize payment batch independently | A | - | - | - | - | - | - | - | - | - | A | - | - | - | - | - | - | - | - |
| Reconcile bank and payroll payments | - | - | - | - | - | - | - | - | - | - | A | A | - | - | - | - | - | - | A |
| Prepare budget/asset changes | - | - | - | - | - | - | - | - | - | - | P | P | - | P | - | - | - | - | - |
| Approve budgets/assets | A | - | - | - | - | - | - | - | - | - | A | - | - | - | - | - | - | - | - |
| Create branch and assign manager | A | P | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - | - |

### Approval Controls

- Approval record binds actor, delegation, exact source/destination, item/quantity, document version, allowed operation, reason, threshold, expiry and policy version. Material edit invalidates approval.
- No self-approval; dispatch and receipt must be different actors; requester and checker separate. For low-staff sites designate an independent remote approver or hold; do not bypass.
- High-risk write-off/refund/cost change/role privilege increase and break-glass require independent approval; baseline limits set in pilot; absent configured threshold deny high-risk operation.
- Owner/admin permission changes logged; prevent privilege escalation/self-grant; require reauthentication for sensitive commands. Break-glass time-bound, logged, alerted, no ledger edits.
- HR maker cannot approve own contract, salary, attendance or leave change. No one approves their own leave, expense, payment, payroll change or privilege elevation.
- Payroll requires distinct maker, HR/Finance review and authorized final approver; payment proposal, beneficiary verification, release and reconciliation segregated. Owner may approve but not bypass.


## 8. Domain model and stock invariants

**Conventions:** UUID primary keys; foreign keys; unique business keys; explicit status transitions; row version on mutable aggregates; UTC timestamptz with business date Africa/Douala; quantity NUMERIC(18,6), cost/rate NUMERIC(24,8), posted XAF amounts NUMERIC(20,0); never binary floats; rounding by tax policy. Store source and reversal references. Personal data separated from immutable transactional identifiers.  
### Entities

| Entity or aggregate | Fields | Constraints |
| --- | --- | --- |
| organization | legal_name, trade_name, NIU, RCCM, address, locale, currency, timezone, tax_regime | one per installation |
| location | branch_id, code, type, name, address, active, manager_id, timezone, effective_from/to | unique code; physical types WAREHOUSE/SHOP/OFFICE require one active branch; VIRTUAL only for explicit ledger dimension |
| bin | location_id, zone, rack, shelf, code, stock_condition | unique location+code; no physical stock at virtual bin |
| employee/user/role/permission/location_scope | employee_id, subject_id, role_id, permission_key, location_id, effective_from/to, approved_by | named accounts; permission history and separation constraints |
| part | sku, brand_id, manufacturer_part_no, normalized_search_key, name_en/fr, category_id, base_uom, tracking_mode, condition, tax_class, lifecycle, warranty, weight, dimensions | immutable unique SKU; unique reviewed brand+manufacturer ref+condition where appropriate; archive only |
| part_identifier | part_id, kind, issuer, original_value, normalized_value, source, confidence, effective_from/to | OEM may map to multiple candidates; verified GTIN uniqueness per pack; ambiguous refs never silently merged |
| part_relation | from_part, to_part, type, direction, qualifier, source, reviewed_by, review_status | no auto equivalence; no cycles for supersession; source and validity required |
| vehicle_configuration/fitment | make, model, series, production_range, engine, transmission, axle, chassis range, market, part_id, qualifier, source, status, reviewer | year range consistent; licensed source; unknown does not mean compatible |
| unit_conversion | part_id, from_uom, base_factor, pack_barcode, effective_from/to | positive exact conversion; preserve snapshot in historical lines |
| stock_bucket | location_id, bin_id, part_id, lot_id, serial_id, condition, bucket_type | unique normalized composite; lot/serial null semantics handled; serial quantity 0/1 |
| stock_balance | bucket_id, quantity, version, last_entry_id | nonnegative for controlled physical/transit buckets; projection reconstructable |
| stock_transaction | id, document_type/id/version, reason, actor_id, approval_id/policy, device_id, occurred_at, posted_at, correlation_id, reversal_of | immutable; unique source event |
| stock_entry | transaction_id, line_id, bucket_id, signed_qty_base, cost_snapshot, currency, lot_serial_snapshot | paired entries net zero qty per SKU; not financial double entry |
| reservation | part_id, bucket_id, order/transfer_line_id, qty, status, expires_at, authorization_id | active reservation plus offline earmark <= saleable stock; release or consume exactly once |
| approval | request_id, type, version, canonical_payload_hash, approver_id, delegation_id, policy_version, authorized_qty, expiry, status, decision_reason | maker != checker; expiry/revocation; consumption cannot exceed approval |
| transfer/transfer_line | reference, source, destination, requester, approver, requested/approved/dispatched/accepted qty, status, version, reason | source != destination; actual cumulative dispatch <= approved; accepted <= dispatched |
| shipment/shipment_line/receipt/receipt_line | transfer_id, source_bin, destination_bin, line, actor, package_id, qty, status, timestamps, proof | independent receiver; unique shipment receipt keys; residual transit accounted |
| discrepancy | source_doc, expected, actual, damaged, missing, unexpected, reason, evidence, resolution_approval, state | must resolve or keep open; no phantom extra qty; loss or return uses authorized ledger posting |
| stock_count/count_line/adjustment | scope, cutoff_sequence, system_snapshot, physical_qty, second_count, delta, requester, approval, reason | blind count; freeze scoped bucket or controlled movement cutoff; post only once |
| supplier/purchase_order/purchase_line | supplier_id, terms, tax_id, currency, fx_rate, quantity, unit_cost, approved_version, expected_date | no overreceipt without approval; FX source/date captured |
| goods_receipt/supplier_return | po_line, accepted_qty, rejected_qty, lot_serial, landed_cost, approval, quarantine, source_invoice | receipt-invoice match; returns cap original eligible quantities |
| customer/customer_credit | customer_id, credit_limit, terms, overdue_hold, approved_by, contact, company/fleet | credit exposure = posted unpaid + committed orders; personal data minimized |
| price_list/price_rule/quote | part, location/channel, tier, qty_range, price_xaf, discount_cap, min_margin, effective_range, version, tax_snapshot | prevent ambiguous active priority; reprice expired quotes |
| sale/order_line/invoice/fulfillment | location, customer, order_qty, released_qty, price, tax, discount, payment_status, fiscal_status, approved_release, original_invoice, cost_snapshot | immutable posted lines; fulfillment cap; release after payment/approved credit and fiscal rule |
| sales_return/credit_note/refund | original_line, return_qty, condition, reason, credit_amount, tender, approvals, state | cumulative return <= released less prior returns; refund cannot exceed eligible net paid |
| payment/payment_allocation | payment_id, method, currency, amount, provider_ref, state, invoice_id, allocated_amount, idempotency_key | unique external provider ref where meaningful; confirmed only; allocation sum <= confirmed amount |
| cash_shift/cash_movement | location, cashier_id, till, opening_float, movement_type, amount, linked_ref, close_count, variance, reviewer | one open shift per till; cash movement sources deduped |
| supplier_invoice/payable | supplier_id, supplier_invoice_number, po/grn links, tax, gross_amount, matched_amount, balance, due_date | unique normalized supplier+number+document type; credit note link |
| account/fiscal_period/journal/journal_line | account_code, mapping_version, period, source_event_id, currency, debit, credit, location_dimension, posting_date, reversal_ref; branch_id, cost_centre_id, profit_centre_id, journal_sequence, posting_rule_version, source_type/id, reversal_of, currency/rate | journal sum debit=credit; one source event per posting rule; closed period immutable; debit=credit; immutable posted dimensions; closing and reopening approval; unique source posting |
| sku_cost | part_id, on_owned_qty, total_value, moving_avg_cost, version | lock when value changes; transit/quarantine owned included according to policy; no transfer profit |
| offline_grant/device/edge | subject, device public key, scope, allowed ops, exclusive bucket allocations, signed policy snapshot, max_qty/value, issuance, expiry, state, cursor | no overlapping rights; do not reclaim without reconciliation/proven non-use |
| sync_command/inbox/outbox | command_id, device_id, local_sequence, grant_id, canonical_hash, signature, parent_hash, received_at, status, result, event_version | unique command_id and device+sequence; same id different payload rejected; ordered per device |
| audit_event/exception_case | actor, subject, action, entity, request_id, location, before_after_redacted, reason, timestamp, digest, evidence, resolution | append-only by application; protected log storage; controlled retention and external digest |
| document/attachment/notification | source_version, document_type, reference, hash, object_path, mime, locale, recipient, delivery_status | immutable posted snapshots, access check on download, malware scan; no embedded secrets |
| import_batch/import_row | template_version, row_index, raw_hash, normalized_payload, validation_errors, state, approved_by, posted_id | staged import only; idempotent batch; totals and checksum reconciliation |
| branch/branch_assignment | code, name, status, region, establishment_identifiers, manager, effective_from/to, policy_id | one entity; unique code; no overlapping location branch assignments |
| department/position/cost_centre/profit_centre | branch_id, code, parent_id, manager_id, status, effective dates | no hierarchy cycles; scoped effective versions |
| employee_profile/employment_contract | personnel_no, identity link optional, restricted attributes, CNPS/tax IDs, employment_type, dates, status, version | separate IAM; encrypted sensitive fields/documents; no overlapping active base contracts unless permitted |
| employee_assignment/compensation_version | employee, branch, department, position, supervisor, cost allocation, salary components, dates, approved_by | no overlapping primary assignment; allocation totals 100%; approved effective-dated compensation |
| work_calendar/shift/roster/attendance_event/timesheet | employee, branch, assigned shift, event UUID, observed/server time, device, state, approved version | append-only clock events; no overlapping approved work intervals; payroll freeze |
| leave_policy/leave_balance/leave_request | type, effective rule, accrual ledger, requested days, reserved days, approver | no unsupported negative balances; approved ledger entries; no self approval |
| candidate/vacancy/offer/appraisal/training_record | scope, status, applicant consent/lawful basis, objective, reviewer, dates | restricted data; retention and approval; no automated employment decision |
| pay_component/statutory_rule_pack | code, rule version, expression/parameters, source, effective dates, rounding, test vectors, reviewer | allowlisted deterministic rules; no arbitrary executable user code; approved versions immutable |
| payroll_period/payroll_run/payroll_line/payroll_component | employee, legal period, assignment snapshot, gross, deduction, employer costs, net, rule hash, input hash, source references | one finalized base run per employee/period/entity; adjustments separately identified; final net validated, GL source unique |
| employee_advance/employee_loan/repayment | employee, amount, approvals, balance, schedule, payroll source | no double deduction; lawful limits; reconcile to employee subledger |
| payout_batch/payout_line/statutory_obligation | approved pay run, beneficiary token, liability, amount, provider ref, status, due date | no duplicate payment; confirm only by verified evidence; immutable status events |
| chart_version/account_mapping/statement_mapping | account code, class, parent, effective dates, posting eligibility, source reference, statement row/formula, reviewer | official validated chart seed, no posted account deletion; all active source events mapped |
| budget/budget_line/commitment/allocation_rule | fiscal_period, branch, centre, account, amount, status, version, driver | approved budget versions; avoid commitment double count; allocation sums reconcile |
| fixed_asset/asset_component/depreciation_run/asset_event | tag, acquisition cost, branch, custodian, dates, depreciation method, useful life, residual value, net book value | unique tag; depreciation cannot exceed approved depreciable base; approved period/version |
| bank_account/bank_statement/statement_line/reconciliation_match | branch, currency, account, external ref, transaction fingerprint, amount, match state | unique imported line per account and stable source; matched amount capped; maker/checker |
| interbranch_clearing | source branch, destination branch, transfer/payment ref, journal ref, balance, state | paired amounts net to zero at entity level; aging and exception reconciliation |

### Stock Invariants

- Physical on hand = sum of saleable + quarantine + damaged/hold physical bins at site; transit tracked separately; exclude external virtual sources/sinks.
- Available online = saleable on hand − active online reservations − unused/consumed-not-yet-synced offline earmarks; allocations mutually exclusive. Do not subtract fulfilled/posted quantities twice. Offline UI shows grant remaining, never central availability as fresh.
- Approval reserves stock; dispatch consumes reservation and moves physical source to transit; receipt moves accepted/damaged actual quantities from transit to correct destination bucket; pending shortages remain transit exception until approved resolution.
- Excess/unexpected receipt is recorded as discrepancy and physically segregated without adding to sellable balance; separate authorized found-stock or corrected shipment posting after validation.
- No employee, owner, API or import can set a balance directly; all opening stock, adjustment, loss, return and correction require ledger posting.
- Each sale release, receipt, adjustment, supplier return and transfer posting has unique document line/event reference; retries return original result. All movements carry human actor or explicitly identified service plus linked human approval/policy.
- No inventory shortage is hidden by automatic adjustment, no negative stock, no physical transfer across legal entities. Serial must exist in at most one live bucket; UOM conversions deterministic.


## 9. End-to-end workflows

### W01 — Warehouse-to-shop transfer

#### States

- DRAFT
- SUBMITTED
- APPROVED/PARTIALLY_APPROVED
- PICKING
- PARTIALLY_DISPATCHED/DISPATCHED
- PARTIALLY_RECEIVED/RECEIVED_WITH_EXCEPTION
- CLOSED

#### Other States

- REJECTED
- CANCELLED
- EXPIRED

#### Steps

- Shop employee at Shop 1 requests 20 filters from Warehouse 2 (or asks manager to source stock). Request does not change stock.
- Stock manager sees live availability; approves 15, records reason, source, expiry and exact version; 15 reserved atomically. Remaining 5 rejected/backorder explicitly.
- Warehouse clerk scans approved pick list, confirms package and dispatches 15. Source physical -15; source reservation -15; transit +15. No destination saleable increment.
- Different employee at Shop 1 scans shipment, enters actual good 13 and damaged 1, missing 1, photos if necessary. Receipt posts 13 saleable, 1 quarantine, 1 remains in transit exception. No receiver override.
- Manager investigates missing item; confirm later delivery (transit to destination), return (transit to source) or authorized loss (transit to loss sink; GL write-off). Quarantine release/return/loss requires separate approval.
- Close when dispatched quantities accounted for, unshipped approved balances cancelled/released and discrepancy cases resolved. Owner sees actor, dates, status, authorization and audit history.

#### Exceptions

- No self-approval/receipt by dispatcher
- Dispatch over approved quantity rejected
- Duplicate scan does not repost
- Partial dispatch/receipts cumulative and capped
- Expired approval releases only undispatched reservation; never in-transit goods
- Cancellation after dispatch is controlled return, not deletion
- Reverse erroneous receipt with approved linked correction if sufficient stock; investigate downstream sales instead of forcing negative


### W02 — Sale and stock release

#### States

- DRAFT
- QUOTED
- ORDERED
- RESERVED
- PAYMENT_PENDING/CREDIT_REVIEW
- AUTHORIZED
- PARTIALLY_FULFILLED/FULFILLED
- CLOSED

#### Steps

- Search reference, check verified fitment, scan part and select local bin/quantity. Validate price list, discount ceiling, tax and current stock; draft/cart has no stock effect until reservation.
- Reserve exact units; approve nonstandard price and credit if necessary. POS payment capture records actual tender; provider screenshot or customer assertion is not confirmed mobile money.
- Post invoice according to configured fiscal and revenue-recognition policy; record cash/AR or advance liability if goods not yet delivered. Fiscal adapter status must permit release.
- Stock manager approves specific release in strict mode; routine mode permits only versioned manager-approved stock allocation/policy within scope and limits. Validate release quantity and tender/credit status; cashiers/shop employees cannot independently remove stock.
- Authorized picker confirms handover; consume reservation and post movement to external sale sink; post COGS; issue document and refresh ledger/dashboard. Same transaction for immediate POS sale, or separate linked payment/invoice/fulfillment steps for staged pickup.
- Uncollected order remains reserved until approved cancellation/refund/release; partial delivery and customer deposit tracked independently.

#### Exceptions

- Zero or insufficient stock denies release
- Cash shortage or unverified electronic payment holds order
- Credit limit/overdue hold denies order unless independently approved override
- No sale from quarantine or other location
- Wrong or unverified fitment flagged; safety-critical unknown fitment requires qualified review
- Refund and correction use linked workflow; no delete


### W03 — Purchase and receiving

#### States

- REQUISITION
- APPROVED_PO
- PARTIAL_RECEIPT
- RECEIVED
- INVOICE_MATCHED
- PAYMENT_APPROVED
- SETTLED

#### Steps

- Buyer creates requisition from replenishment suggestion/manual need, compares supplier offers and submits PO for independent approval.
- Warehouse receives against approved quantities, checks part references, serial/lot, condition and evidence; reject or quarantine damaged items; approval before stock posting.
- Accepted receipt increases owned inventory at acquisition cost with GRNI clearing; supplier invoice 3-way match PO/GRN/invoice; differences routed to finance.
- Allocate documented freight/duty/handling landed cost excluding recoverable VAT using configured basis; post adjustment to inventory and COGS if already sold; never silently rewrite cost history.
- Finance approves invoice and payable; independent approval before payment; confirm bank/mobile/cash settlement and allocate.

#### Exceptions

- Unauthorized non-PO receipt quarantined pending approval
- Overdelivery requires PO amendment or rejection
- Supplier return linked to GRN; credit note tracked
- Duplicate invoice number rejected
- Invoice received before goods recorded as pending/prepayment as applicable


### W04 — Cycle count and adjustment

#### States

- PLANNED
- COUNTING
- RECOUNT
- VARIANCE_REVIEW
- APPROVED
- POSTED
- CLOSED

#### Steps

- Manager creates blind count scope and freezes affected buckets or enforces cutoff sequence with movement reconciliation.
- Clerk scans and counts without seeing expected quantity; independent recount for material variances.
- System calculates difference using cutoff ledger; explain, attach evidence, request approval.
- Independent manager approves within configured threshold; owner/finance co-approve high-risk losses. Post positive/negative ledger adjustment and journal at approved cost.
- Unfreeze; reconcile count, stock and GL; show before/after, actor and reason.

#### Exceptions

- Reject stale count version; recount rather than overwrite
- Cannot adjust reserved/offline-allocated stock until rights safely reconciled
- No silent correction or permanent deletion


### W05 — Customer credit and debt recovery

#### States

- DRAFT_CUSTOMER
- CREDIT_REVIEW
- ACTIVE/HOLD
- INVOICED
- PARTIALLY_SETTLED/SETTLED
- DISPUTED/WRITTEN_OFF

#### Steps

- Create customer with necessary identity/contact; finance proposes limit and payment terms, independent approver accepts.
- Calculate committed exposure and overdue status atomically before credit order.
- Post authorized invoice to receivables; allocate confirmed partial payments oldest first or explicitly chosen invoices; deposits remain liability until allocated.
- Generate statements and reminders; disputes tracked; write-offs or limit overrides approved and journaled.

#### Exceptions

- No negative AR from overpayment; allocate to customer deposit
- No offline credit extension by default
- No deleting customer history


### W06 — Sales return, warranty and exchange

#### States

- REQUESTED
- INSPECTED
- APPROVED
- RECEIVED
- CREDITED
- REFUNDED/EXCHANGED
- CLOSED

#### Steps

- Find original posted invoice and fulfilled line; check prior returns, reason, warranty terms, serial and condition.
- Receive physically into quarantine with approved return posting; inspect and independently authorize restock, supplier claim or loss.
- Issue linked credit note using original tax and eligible amount; reverse original cost for restocked item, account for damage separately.
- Approve refund independently, confirm same/approved tender and allocate; exchange is return plus new separately priced sale with net difference.

#### Exceptions

- No return beyond fulfilled net quantity
- No arbitrary refund or refund of unpaid credit balance as cash
- Unverified receipt goes to exception review
- No automatic restock of safety-critical damaged part


### W07 — Cashier shift and payments

#### States

- OPEN
- ACTIVE
- CLOSING
- COUNTED
- RECONCILED
- CLOSED

#### Steps

- Cashier opens assigned till with witnessed float and unique shift.
- Each cash, confirmed electronic payment, expense, safe drop, deposit and refund links to transaction; split tenders supported.
- Close with blind physical cash count; expected cash = opening float + cash collections − cash refunds − approved expenses − safe drops/deposits.
- Supervisor reviews variance and independently approves adjustment; reconcile provider settlement references and fees; deposit to bank/safe.

#### Exceptions

- No shift close with unresolved pending offline cash events without authorized provisional close
- Duplicate provider callback idempotent
- No editing posted payment amount; reversal and new payment required


### W08 — Offline operation and reconciliation

#### States

- ENROLLED
- GRANT_ISSUED
- OFFLINE_ACTIVE
- QUEUED
- SYNCING
- ACCEPTED/QUARANTINED
- RECONCILED
- CLOSED

#### Steps

- Central service enrolls device/gateway; assigns non-overlapping per-SKU sellable rights, specific authorized orders in strict mode, max value and signed policy, actor/location, validity and sequence. Atomically earmark stock centrally.
- Disconnected managed client validates signed grant, local role, quota, price snapshot, session and fiscal policy; persist command + local consumption + document number atomically in encrypted journal before physical handover. PWA without gateway cannot post offline.
- Display local pending status and last central refresh; user can draft transfers/quotes/counts but cannot approve new transfer, adjustment, price change, refund or credit while disconnected.
- Reconnect over TLS; push signed ordered envelopes with idempotency id, payload hash, device sequence and grant; central validates authorization, quota, order version, revocation and integrity; atomically post accepted commands.
- Return per-command result and pull incremental authorized changes/tombstones; preserve rejected/pending events in exception queue; review actual physical/cash effect and authorized compensating actions.
- Reconcile physical count/cash where needed; close grant only after final signed sequence and receipt, or independent investigation establishes unused rights. Never auto-reallocate by expiry alone.

#### Exceptions

- Replay same id/hash returns original result; same id different hash blocks
- Sequence gap waits and alerts; journal restore/rollback detection blocks further use
- Lost/stolen device revocation online; offline revocation cannot be instant; cap exposure by short grants, quota and reconciliation
- Clock rollback or unknown validity blocks new releases; signed time anchor and monotonic elapsed checks; uncertain events quarantined
- No fiscal-valid invoice claim while offline; restrict sales if approved tax regime requires real-time authorization
- Offline stock views stale; no cross-location global real-time promise


### W09 — Master data import and opening stock

#### States

- STAGED
- VALIDATED
- REVIEWED
- APPROVED
- POSTED
- RECONCILED

#### Steps

- Import 1,500–2,000 catalog rows with EN/FR names, SKU/OEM/brand/UOM and optional fitment evidence, using CSV/XLSX versioned templates.
- Validate identifiers, duplicates, location codes, pack conversions, quantities, values and opening customer/supplier balances; show errors and dry-run totals.
- Perform opening physical count by location; independent manager and accountant sign opening quantities/values.
- Post opening stock via ledger and opening journals; batch IDs prevent double import; reconcile quantity/value per location and trial balance.

#### Exceptions

- Reject invalid rows; no partial silent import
- Existing master records updated only via controlled reviewed changes
- Rollback via explicit reversal of posted batch; retain source and approvals


### W10 — Accounting close

#### States

- OPEN
- RECONCILING
- REVIEW
- LOCKED

#### Steps

- Reconcile inventory ledger vs projection and GL, AR/AP subledgers, cash/bank, transit, GRNI and tax/fiscal acknowledgement.
- Resolve missing journal mappings, unmatched receipts, offline pending and discrepancy cases; hold close or documented accountant-approved exception treatment.
- Review trial balance, stock valuation, gross and operating profit, tax reports; independent close approval.
- Lock period; subsequent corrections use authorized current-period adjustment or formal audited reopening with independent approval.

#### Exceptions

- Unbalanced journal rejected
- No silent backdate or closed-period edits
- Reports show posting and transaction dates; late offline events accounted under approved period policy


### W11 — Replenishment and pricing

#### States

- SUGGESTED
- REVIEWED
- APPROVED
- CONVERTED

#### Steps

- Compute min/max and lead-time based replenishment from actual sell-through, stock availability and pending receipts; compare other warehouses.
- Stock manager reviews suggested transfers before PO; approve specific request; no automatic physical movement.
- Owner/manager reviews new price with cost and margin floor; publish effective-dated price version; retain price history.

#### Exceptions

- No automatic purchase order posting
- Price change invalidates incompatible offline grant only on sync; already committed events reviewed under signed policy
- Missing cost blocks margin claim/exception approval


### W12 — User lifecycle and audit incident

#### States

- INVITED
- ACTIVE
- SUSPENDED/REVOKED
- REVIEWED

#### Steps

- Admin invites individual user; owner/independent approver confirms role and locations; enroll MFA/device.
- Role review, temporary delegation, sensitive privilege change maker/checker; access tokens and offline grants revoked on departure.
- Alert on suspicious access, repeated stock discrepancies or duplicate payment; assign case with evidence and follow corrective workflow.
- Preserve audit chain and close with independent reviewer; export evidence redacted and logged.

#### Exceptions

- No shared credentials
- No support access without time-bound authorization
- Offline device remains bounded until reconciliation


### W13 — Branch activation and interbranch operation

#### States

- DRAFT
- REVIEWED
- ACTIVE
- CLOSURE_PENDING
- CLOSED

#### Other States

- REJECTED
- CANCELLED where not posted
- CORRECTION via approved linked transaction

#### Steps

- Owner creates branch and assigns cost centre/manager, physical locations and numbering.
- Admin proposes role scope and independent approver activates; opening stock and financial controls reconciled.
- Interbranch transfer follows W01 with source/destination branch approval scope; retain cost and no sale.
- Owner views individual branch and entity reports; reconcile clearing before closure.

#### Exceptions

- Unauthorized branch IDs denied; no reassignment of location with open work; history retained.


### W14 — Employee lifecycle

#### States

- DRAFT
- VERIFIED
- APPROVED
- ACTIVE
- TRANSFER_PENDING
- EXIT_PENDING
- INACTIVE

#### Other States

- REJECTED
- CANCELLED where not posted
- CORRECTION via approved linked transaction

#### Steps

- HR verifies personnel record and contract; manager approves assignment and compensation.
- IAM provisioning separate, least privilege; activate approved account if needed.
- Employee movement snapshots effective dates and approved new branch; revoke old access and grants.
- HR exit checklist, final payroll calculation, handover and asset return; disable account and preserve records.

#### Exceptions

- No self approval; unresolved offline stock quarantined and reconciled; no employee history deletion.


### W15 — Attendance and leave

#### States

- SCHEDULED
- CAPTURED
- EXCEPTION
- REVIEWED
- APPROVED
- FROZEN

#### Other States

- REJECTED
- CANCELLED where not posted
- CORRECTION via approved linked transaction

#### Steps

- Publish roster and calendar; employee records attendance or submits leave.
- Supervisor independently reviews exceptions and leave balances; HR resolves disputed inputs.
- Close timesheets and freeze source versions for payroll.
- Late correction enters approved supplemental payroll or formal reopening.

#### Exceptions

- Overlapping shifts/leave and repeated punches blocked/flagged; offline evidence pending; confidential health evidence restricted.


### W16 — Payroll calculation and payment

#### States

- DRAFT
- CALCULATED
- HR_REVIEWED
- FINANCE_REVIEWED
- APPROVED
- POSTED
- PAYMENT_PENDING
- PARTIALLY_PAID/PAID
- RECONCILED

#### Other States

- REJECTED
- CANCELLED where not posted
- CORRECTION via approved linked transaction

#### Steps

- Freeze attendance, employee assignment and compensation, current verified statutory rules.
- Calculate gross, net, employee/employer levies, advances and branch cost; flag exceptions.
- Distinct HR and finance review; owner or authorized independent approver finalizes; atomic balanced journal.
- Treasury prepares verified beneficiary batch; independent finance/owner authorization; reconcile actual settlement and issue payslips.
- Prepare and reconcile statutory declarations/remittance; correction run linked to original.

#### Exceptions

- Missing rule or closed period blocks; duplicate finalization and duplicate payment rejected; failure/partial settlement leaves payable open.


### W17 — Fixed assets lifecycle

#### States

- DRAFT
- APPROVED
- CAPITALIZED
- IN_SERVICE
- TRANSFERRED
- DISPOSED

#### Other States

- REJECTED
- CANCELLED where not posted
- CORRECTION via approved linked transaction

#### Steps

- Link approved purchase and cost basis to asset tag.
- Assign branch and custodian; calculate depreciation schedule.
- Review and post depreciation/impairment, track transfer and physical verification.
- Approve disposal; post derecognition, proceeds and gain/loss.

#### Exceptions

- No overdepreciation or duplicate schedule; backdated changes require accounting correction.


### W18 — Budget approval and control

#### States

- DRAFT
- SUBMITTED
- APPROVED
- ACTIVE
- REVISED
- CLOSED

#### Other States

- REJECTED
- CANCELLED where not posted
- CORRECTION via approved linked transaction

#### Steps

- Branch managers draft accounts and monthly budgets; finance consolidates.
- Owner approves version and budget checks.
- Commitments reserve expected spend; actual invoices release corresponding commitment.
- Review variance and approve revised version; allocations reconcile to total.

#### Exceptions

- Budget override audited; no duplicate actual/commitment; no retroactive overwrite.


### W19 — Treasury and bank reconciliation

#### States

- PROPOSED
- VERIFIED
- APPROVED
- INITIATED
- PARTIALLY_SETTLED/SETTLED
- RECONCILED

#### Other States

- REJECTED
- CANCELLED where not posted
- CORRECTION via approved linked transaction

#### Steps

- Verify obligation and beneficiary; maker/checker authorizes payment.
- Execute via approved bank/mobile money/manual channel.
- Import statement, deduplicate and match confirmed settlement.
- Resolve fees, returned payment, unmatched or partial line; independent reconciliation signoff.

#### Exceptions

- Unknown settlement blocks reissue; no self approval; no fake successful callback.


### W20 — Statutory financial reporting and year close

#### States

- OPEN
- REVIEW
- RECONCILED
- APPROVED
- LOCKED
- ARCHIVED

#### Other States

- REJECTED
- CANCELLED where not posted
- CORRECTION via approved linked transaction

#### Steps

- Validate complete chart, mappings and branch dimensions; reconcile subledgers, cash, clearing, tax and payroll.
- Review year-end accruals, valuation, impairment, depreciation and taxes.
- Generate normal-system statements, notes, comparatives and applicable DSF; accountant independently verifies.
- Approve close, lock period and archive evidence; carry forward opening balances once.

#### Exceptions

- Unbalanced/unmapped ledger or unreconciled material items block signoff; reopen only with authorized reason.


## 10. SYSCOHADA financial and accounting specifications

### Policy

- XAF operational/GL currency; no decimals on posted FCFA amounts, calculation precision maintained and deterministic rounding residual allocation. Optional supplier FX captured with rate/source/date; finance approves conversion.
- Perpetual company-wide weighted average: new average=(old owned stock value + eligible receipt cost)/(old owned quantity + received qty). Internal transfers carry value; quarantine/transit included in owned stock if still owned. COGS on delivery; offline cost provisional until accepted central sequence. No transfer revenue. Accountant approves valuation and period handling.
- Revenue recognized when control transfers under approved accounting policy; cash before delivery is customer advance; invoice/tax timing may differ and must be configured. Tax rates effective-dated per regime/category; no blanket VAT assumption. Discounts and credits preserve tax basis.
- Stock ledger and financial GL separate but reconciled. Journal entries append-only; no manual postings directly to inventory control accounts outside controlled stock/valuation adjustments.
- Use a verified complete revised SYSCOHADA general chart for the applicable reporting regime. Seed the official hierarchy and mandatory statement templates from authorized sources; do not invent account codes or claim a complete chart has been delivered by this SRS. Accountants may add controlled subaccounts, not silently modify statutory classes or mappings.
- Default normal-system accrual reporting; only activate the legally applicable alternative regime after documented eligibility and separate verified report templates. Inventory perpetual operational ledger must reconcile to approved statutory purchase, stock variation, inventory and expense mappings; generic posting labels below are economic semantics, not statutory account codes.
- All manual, imported and automatic journals must balance, use validated posting leaf accounts, dimensions and open periods. No direct manual posting to AR/AP, inventory, payroll or bank control without controlled subledger reconciliation and independent approval.
- Normal-system statutory financial statements: balance sheet, income statement, cash flow statement and notes, with comparative periods, mapping provenance and reconciled subtotals; use DGI DSF applicable edition and format.
- Branches use a single company chart/GL and analytic dimensions, not separate statutory ledgers; internal clearing is balanced and eliminated in entity-wide reporting, and internal transfers do not generate external revenue.

### Posting Examples

| Event | Debit (economic meaning) | Credit (economic meaning) | Control |
| --- | --- | --- | --- |
| PO approval | None | None | Commitment only |
| Goods receipt owned | Inventory | Goods received not invoiced (GRNI) | Acquisition cost |
| Supplier invoice matched | GRNI + recoverable input tax where eligible | Accounts payable | Variance handled separately |
| Supplier payment | Accounts payable | Cash/bank | Confirmed payment |
| Customer prepayment | Cash/bank | Customer advances | Before delivery |
| Delivered cash sale | Cash/bank or advance/AR clearing | Sales revenue + output tax if applicable | Tax and revenue on appropriate approved recognition events |
| Delivered credit sale | Accounts receivable | Sales revenue + output tax if applicable | Credit approved |
| Stock release | COGS | Inventory | WAC at central posting, linked sale |
| Transfer source to transit to shop | Inventory location dimension change if GL policy requires | Inventory location dimension change | No change to total asset/revenue/COGS |
| Customer payment | Cash/bank | Accounts receivable | Allocate invoice |
| Approved loss | Inventory loss expense | Inventory | Carried cost |
| Approved return | Sales returns + output tax reversal where applicable | AR/customer refund liability | Original eligible amount |
| Return to owned stock | Inventory | COGS reversal | Original cost; impairment separate |
| Refund settlement | Refund liability or approved customer balance | Cash/bank | Confirmed tender |
| Payroll finalization | Gross personnel expense + employer statutory contribution expense | Net salaries payable + employee deductions/statutory liabilities + employer contribution liabilities + employee advance recovery (as applicable) | Exact balanced journal from verified rule pack; branch/centre allocation; no bank credit until settlement |
| Salary payout confirmed | Net salaries payable | Bank/cash or payment clearing | Only verified settlement, partial/failed supported |
| Statutory remittance | Relevant statutory liability | Bank/cash | Reconcile declaration to remittance |
| Employee advance disbursed | Employee advance receivable | Bank/cash | Independent approval; payroll recovery reduces receivable |
| Asset capitalization | Fixed asset / capital work in progress and eligible input tax | Payable / bank / approved clearing | Capitalization policy, no double expense |
| Depreciation | Depreciation expense | Accumulated depreciation | Approved schedule and period; no duplicate run |
| Internal cash transfer | Cash in transit then destination cash/bank | Source cash/bank then cash in transit | Paired entries, no revenue |
| Bank fee | Bank charges | Bank | Verified bank statement |
| Accrued expense | Applicable expense | Accrued liability | Reversal/settlement tracked |
| Cost allocation | Receiving centre expense dimension | Sending centre expense dimension | Balanced reclassification; no entity profit impact |

### Reports

- Gross sales less returns/discounts = net sales excluding tax; gross profit = net sales − COGS; operating profit deducts approved expenses; do not label cash balance as profit.
- Inventory on-hand vs book value by location, in-transit, quarantine, valuation and aging; AR/AP aging by due date; cash shift and bank reconciliation; trial balance, general ledger, balance sheet, P&L, cash-flow report and accountant export; DSF-ready mappings validated by accountant.
- Journals, general ledger, auxiliary ledgers, account statements, trial balance opening/movement/closing, aging and supplier/customer reconciliation; statutory balance sheet, income statement, cash flow statement and notes with prior-year comparatives; verified DSF export and tax schedules.
- Fixed asset/accumulated depreciation, treasury bank reconciliation, payroll liability and tax reconciliation, budget/commitment variance, branch and cost-centre performance and company-wide aggregate; drill through posted source evidence and show report as-of, branch scope, currency and status.

**Regulatory Gate:** Apply current Cameroon DGI requirements for taxpayer class, invoice numbering/fields, electronic tracking or approved fiscal devices, credit notes, tax reporting and offline sale restrictions. No self-declared DGI approval; implement mock adapter only in demo. Accountant verifies OHADA/SYSCOHADA mappings, method, retention and statutory reporting; qualified counsel confirms data protection requirements.  
### Syscohada Requirements

#### Chart Classes

| Class | Purpose |
| --- | --- |
| 1 | Resources and financing accounts |
| 2 | Fixed assets |
| 3 | Inventories |
| 4 | Third-party accounts |
| 5 | Treasury accounts |
| 6 | Ordinary activity expenses |
| 7 | Ordinary activity income |
| 8 | Other expenses and income |
| 9 | Optional analytical/management accounting and commitments where applicable |

#### Chart Import

- Import complete official applicable chart with code, French/English labels where validated, parent, class, normal balance, posting flag, control type and effective dates; verify against official source checksum and independent accountant review.
- Require all source document posting mappings, tax mapping, branch dimension rules, journal code, debit/credit signs and statement row mappings to be approved and effective-dated; invalid or unmapped event blocks posting.
- Migration supports reviewed opening trial balance and matching AR/AP/inventory/asset/employee/bank subledger balances; opening equity/suspense cleared and signed before go-live.

#### Journal And Periods

- Journals: sales, purchases, bank, cash, inventory, payroll, fixed assets, miscellaneous/OD, opening and closing; sequential references with permitted void/correction trace; source/attachment links.
- Manual and recurring drafts use maker-checker, then post atomically; reversal in permissible period references original; no deletion or mutation of posted journals.
- Monthly and annual close: reconcile stock/GL, subledgers, cash and banks, payroll/statutory liabilities, asset register, VAT, accrued/prepaid items and internal clearing; review impairment/provisions/FX; generate reports, lock and archive; year opening balances carry forward without duplicate posting.
- Soft close review vs hard close; reopen only with approved reason and audit or current-period corrective adjustment according to accounting rules; regenerate affected reports with version.

#### Tax And Reporting

- Tax rule pack handles VAT categories, exemptions, input recoverability, withholding, fiscal invoice/credit note series, effective dates, document rounding and DGI fiscal integration where required; no assumed flat rate.
- Statutory reporting includes balance sheet, income statement, cash flow statement, notes and comparative data for normal system; generate applicable minimal cash system only if eligibility verified; statement rows use explicit mappings and source trace.
- DSF exports per taxpayer and edition; accountant validates completeness/rounding and DGI submission format. Archive filed version and acknowledgement when available; manual filing supported; no claim of official certification.
- Reconcile tax collections/payables, payments, declarations and adjustments; preserve document original and correction lineage.

#### Valuation

- Use owned stock WAC baseline and proper landed costs/duties/freight/nonrecoverable tax, allocation basis and approved adjustments; no internal profit; impairment and reversal within applicable accounting rules.
- Separate operational inventory postings from statutory account mapping; reconcile purchase accounts/stock variation and ending inventory without duplicate COGS. No guessed account codes in production.

#### Closing Acceptance

- Debits equal credits per posted entry and entity total; trial balance agrees to GL and financial statements. Assets = liabilities + equity; cash flow closes to cash/treasury reconciliation under statutory definitions.
- AR/AP, stock, payroll liabilities, assets, taxes and bank subledgers reconcile to control accounts or individually approved and tracked exceptions. Internal clearing nets zero. Prior year comparatives and notes trace to locked records.
- Audit trail includes source documents, approvals, mapping/version, timestamps, branch and correction linkage. Accountant signs sample full fiscal-year parallel close before production.



## 11. Human resources, attendance and Cameroon payroll requirements

### Personnel And Access

- Employee can exist without a login. One employee identity may be linked to an approved IAM user; no shared accounts. Store mandatory Cameroon employment and CNPS attributes only as lawful, restrict ID/health/bank/salary docs.
- Employee self service reads only own permitted data; changes to protected fields via request. HR access constrained by branch and purpose; payroll finance read restricted to need-to-know; branch manager sees attendance/headcount and approved aggregate payroll cost, not individual salary unless separately authorized.
- Transfers and salary changes effective-dated, approved and not retroactively overwritten; split pay cost by actual approved assignment/payroll period. Offboarding revokes access and preserves payroll/audit evidence; final settlement and asset return are separately tracked.

### Attendance And Leave

- Schedule by work calendar and lawful applicable employment rules. Shift and attendance intervals track business date, actual UTC time, overnight shifts, breaks, holidays, approved overtime and missed punches. No unapproved time enters payroll; corrections require independent approval with original retained.
- Offline check-in/out is signed pending evidence, not definitive attendance; reject replay and flag clock skew, device enrollment and out-of-roster events; supervisor resolves with reason. No mandatory biometrics or GPS; any optional biometric integration requires legal/privacy review and non-biometric fallback.
- Leave accrual/consumption ledger with reserved pending days, rules, expiry/carryover, half days, holiday exclusions and cancellation; negative balances only under reviewed lawful policy; overlapping requests denied. No self-approval; private medical proof restricted.

### Payroll Rule Engine

- Rule packs must hold legal reference URL/document identifier, publication/effective dates, applicable employee category, CNPS regime/risk class, taxable and contributory base definitions, thresholds, ceilings/floors, exemptions, brackets, employer and employee shares, rounding, remittance due rules, review and test evidence. Activate by authorized effective date only; missing/expired/unverified pack blocks production payroll.
- Compute deterministic gross cash + eligible noncash benefits and additions; calculate contributory/taxable bases independently; apply CNPS, IRPP, CAC and other legally applicable levies; apply lawful authorized deductions, advances and loans; compute net payable separately from noncash benefits and employer cost. Track zero/negative net and exceptions for lawful resolution, not silent overrides.
- Support mid-period hires/exits, unpaid leave, approved overtime, commission from approved eligible net sales (returns/clawbacks reviewed), retroactive corrections, advances, multiple branches, final settlement and approved benefits. No automatic punitive deductions.
- Reconcile total gross/net, employee and employer contributions, statutory liability, deductions, cash/noncash items, advances and expenses; store exact input snapshot, rule version/hash, rounding details and original run. Employer contributions are expense/liability, not employee net deduction unless mandated.

### Payroll Run And Payout

- DRAFT → CALCULATED → HR_REVIEWED → FINANCE_REVIEWED → APPROVED → POSTED → PAYMENT_PENDING/PARTIALLY_PAID/PAID → RECONCILED; REJECTED before finalization and controlled ADJUSTMENT after posting. Every material input change invalidates review/approval.
- One base payroll per employee/entity/pay period; supplemental/retro runs explicitly link base; locking and unique source keys prevent duplicate GL postings or payment instructions. Pay run cannot post to closed period; reject until approved correction period.
- Create payment batches only from approved unpaid salary liabilities, independent beneficiary verification, encrypted transfer file and authorized execution. Provider initiation is not success. Retry only unpaid confirmed failures with unique attempts; never resubmit uncertain payment before reconciliation.
- Issue immutable versioned individual payslips after finalization, with payment status and correction links; protect downloads and never expose via public URL, push content or shared exports. Remittance schedules track declarations, amount, due date, proof, settlement and discrepancies.

### Production Legal Gate

- Validate current Cameroon Labour Code, applicable collective agreement, employment category, overtime/leave/minimum wage requirements, CNPS classification and contributions, tax withholding and other levies before rule-pack activation. CNPS and DGI public guidance are references, not a verified complete payroll rule pack.
- Perform independent payroll expert verification, boundary tests and at least one representative parallel payroll with reconciled payslips, declarations, GL and net payments; document exceptions; no claim of statutory compliance until evidence.


## 12. API and event contracts

**Base:** /api/v1; resource nouns and explicit action routes; no module codes in end-user URLs; BFF on web; RFC 9457 errors; cursor pagination; location authorization on every query and command; limit page sizes and exports. Branch, employee-self and field-level authorization applies to all commands and reports.  
### Command Envelope

**Commandid:** UUID (idempotency key)  
**Expectedversion:** integer  
**Locationid:** UUID (validated server side)  
**Reason:** required for corrections/overrides  
**Payload:** typed command DTO; client cannot set actor, approval outcome, cost, or journal fields  
**Correlationid:** UUID optional  
**Branchid:** Optional requested branch context; server derives actual ownership from resources and validates scope; client cannot override historical dimensions.  

### Endpoints

| Method | Route | Contract |
| --- | --- | --- |
| GET | /parts?query=&brand=&vehicle= | Catalog search; authorized scoped stock summaries |
| POST | /parts | Draft master part |
| POST | /parts/{id}/publish | Reviewed part publishing |
| GET | /inventory/availability?locationId=&partId= | On-hand/available/reserved/offline/transit/updatedAt |
| GET | /inventory/movements | Filtered immutable movement history |
| POST | /transfers | Create request |
| POST | /transfers/{id}/submit | Submit version |
| POST | /transfers/{id}/approve | Approve exact lines and reserve |
| POST | /transfers/{id}/reject | Reject with reason |
| POST | /transfers/{id}/dispatches | Authorized shipment posting |
| POST | /transfers/{id}/receipts | Independent receipt posting |
| POST | /transfers/{id}/cancel | Cancel undispatched quantity only |
| POST | /discrepancies/{id}/resolve | Approved resolution |
| POST | /stock-counts | Open count scope |
| POST | /stock-counts/{id}/submit | Blind count results |
| POST | /adjustments/{id}/approve | Independent approval and post |
| POST | /purchase-orders | Create PO draft |
| POST | /purchase-orders/{id}/approve | Approve PO |
| POST | /goods-receipts | Authorized GRN posting |
| POST | /supplier-returns | Approved supplier return |
| POST | /quotes | Quote draft |
| POST | /orders | Create sale order/reservation |
| POST | /orders/{id}/authorize-release | Specific manager authorization |
| POST | /orders/{id}/checkout | Atomic immediate POS if eligible |
| POST | /orders/{id}/fulfillments | Staged release |
| POST | /payments | Capture tender; external status pending until verified |
| POST | /payments/{id}/allocate | Allocate confirmed payment |
| POST | /returns | Return request |
| POST | /returns/{id}/approve | Approve exact eligible return |
| POST | /refunds/{id}/execute | Authorized refund |
| POST | /cash-shifts/open | Open assigned till |
| POST | /cash-shifts/{id}/close | Submit count |
| POST | /cash-shifts/{id}/reconcile | Independent reconciliation |
| GET | /customers/{id}/statement | Scoped customer balance |
| POST | /supplier-invoices | Register invoice |
| POST | /supplier-invoices/{id}/match | Match receipts/PO |
| GET | /finance/trial-balance | Authorized report |
| POST | /finance/periods/{id}/close | Approved close |
| GET | /audit/events | Authorized redacted immutable audit |
| POST | /devices/enroll | Enroll authenticated device |
| POST | /offline-grants | Issue exclusive signed rights |
| POST | /sync/push | Batch ordered signed commands; per-command result |
| GET | /sync/pull?cursor= | Authorized deltas with versions/tombstones |
| POST | /offline-grants/{id}/reconcile | Close only after evidence |
| GET | /reports/{reportKey} | Authorized paginated report |
| POST | /imports | Upload staged import |
| POST | /imports/{id}/commit | Approved opening/import posting |
| GET | /documents/{id}/download | Authorized immutable snapshot |
| GET | /health/ready | Minimal readiness; admin details private |
| GET | /branches | Authorized branch directory |
| POST | /branches | Propose branch |
| POST | /branches/{id}/activate | Approved activation |
| POST | /branches/{id}/close | Reconciled closure |
| GET | /branches/{id}/overview | Scoped branch metrics and freshness |
| POST | /hr/employees | Create restricted personnel draft |
| GET | /hr/employees/{id} | Field-filtered employee detail |
| POST | /hr/employees/{id}/assignments | Propose assignment or transfer |
| POST | /hr/assignments/{id}/approve | Effective-dated approval |
| POST | /hr/employees/{id}/exit | Approved offboarding workflow |
| POST | /hr/contracts | Draft employment contract |
| POST | /hr/contracts/{id}/approve | Independent contract approval |
| GET | /hr/me | Own permitted profile |
| GET | /hr/me/payslips | Own finalized payslips |
| POST | /hr/rosters | Draft roster |
| POST | /hr/attendance/events | Clock event evidence |
| POST | /hr/timesheets/{id}/approve | Independent approval |
| POST | /hr/leave-requests | Request leave |
| POST | /hr/leave-requests/{id}/approve | Approve eligible leave |
| POST | /hr/leave-requests/{id}/cancel | Authorized cancellation |
| POST | /hr/payroll/rule-packs | Draft versioned sourced rule pack |
| POST | /hr/payroll/rule-packs/{id}/activate | Approved rule activation |
| POST | /hr/payroll/runs | Create scoped run |
| POST | /hr/payroll/runs/{id}/calculate | Deterministic preview |
| POST | /hr/payroll/runs/{id}/review | Distinct reviewer stage |
| POST | /hr/payroll/runs/{id}/approve | Independent final authorization |
| POST | /hr/payroll/runs/{id}/post | Idempotent GL finalization |
| POST | /hr/payroll/runs/{id}/adjustments | Linked supplemental run |
| GET | /hr/payroll/statutory-obligations | Restricted reporting/remittance schedule |
| POST | /hr/vacancies | Recruitment requisition |
| POST | /hr/appraisals | Restricted review draft |
| POST | /hr/training | Training plan or completion |
| GET | /finance/chart-of-accounts | Versioned chart |
| POST | /finance/chart-imports | Staged official chart import |
| POST | /finance/chart-imports/{id}/approve | Verified chart and mapping activation |
| GET | /finance/statements | Mapped statutory statements with comparatives |
| GET | /finance/branch-reports | Scoped branch and entity analytics |
| POST | /finance/assets | Asset draft |
| POST | /finance/assets/{id}/capitalize | Approved capitalization |
| POST | /finance/assets/{id}/dispose | Approved disposal |
| POST | /finance/depreciation-runs | Preview schedule |
| POST | /finance/depreciation-runs/{id}/post | Independent approved depreciation |
| POST | /finance/budgets | Budget version draft |
| POST | /finance/budgets/{id}/approve | Approve version |
| POST | /finance/payment-batches | Create treasury/payroll payment proposal |
| POST | /finance/payment-batches/{id}/approve | Independent authorization |
| POST | /finance/payment-batches/{id}/settlements | Verified settlement evidence |
| POST | /finance/bank-statements/imports | Staged deduplicated statement import |
| POST | /finance/reconciliations/{id}/matches | Reviewed match |
| POST | /finance/reconciliations/{id}/close | Independent close |
| GET | /mobile/bootstrap | Scoped device capabilities, grants, locale, version and cursor |
| POST | /mobile/devices/enroll | Authorized device enrollment |
| POST | /mobile/devices/{id}/revoke | Revoke device rights; quarantine open allocations |

### Errors

**400:** Invalid format  
**401:** Not authenticated  
**403:** No permission/scope  
**404:** Not found or concealed cross-scope resource  
**409:** Version conflict/insufficient available stock/duplicate semantic operation/closed period  
**422:** Invalid state, approval, quantity or fiscal rule  
**429:** Rate limit  
**503:** Required dependency unavailable; no unsafe fallback  

### Events

- TransferRequested
- TransferApproved
- StockReserved
- ShipmentDispatched
- TransferReceiptPosted
- DiscrepancyOpened
- StockAdjusted
- GoodsReceiptPosted
- SaleAuthorized
- SalePosted
- StockReleased
- PaymentConfirmed
- CreditNotePosted
- JournalPosted
- OfflineGrantIssued
- OfflineCommandAccepted
- OfflineCommandQuarantined
- PermissionChanged
- FiscalAcknowledged
- BranchActivated
- EmployeeAssignmentChanged
- EmployeeExited
- TimesheetApproved
- LeaveApproved
- PayrollCalculated
- PayrollPosted
- PayrollPayoutSettled
- StatutoryObligationSettled
- AssetCapitalized
- DepreciationPosted
- BudgetApproved
- BankReconciliationClosed
- MobileDeviceRevoked

### Event Envelope

- eventId
- eventType
- schemaVersion
- aggregateId
- aggregateVersion
- occurredAt
- postedAt
- actorId
- locationId
- correlationId
- causationId
- payload (minimal, no unnecessary PII)
- branchId (when applicable)
- dataClassification (public/internal/restricted; no payroll PII in general events)


## 13. UI/UX and screen specifications

### Design System

**Style:** Professional industrial enterprise application; restrained navy and teal, light surfaces, no gradient, neon, glow, oversized decorative elements, inconsistent colors or unlabeled actions. Dark mode optional after light mode accessibility passes.  
#### Tokens

**Navy:** #172B3E  
**Primary Teal:** #0F766E  
**Primary Hover:** #115E59  
**Background:** #F4F6F8  
**Surface:** #FFFFFF  
**Text:** #172B3E  
**Muted Text:** #526273  
**Border:** #D9E0E7  
**Success:** #166534  
**Warning:** #92400E  
**Danger:** #B91C1C  
**Info:** #1D4ED8  
**Focus:** #2563EB  

**Typography:** Inter or system fallback, 14px desktop body, 16px mobile inputs/body, 12px metadata, 20–24px page title, 16–18px card headings, tabular numerals for amounts; no more than two font families.  
**Spacing:** 4px grid; 8/12/16/24/32px gaps; 8px radius; borders not decorative shadows; minimum touch targets 44px; accessible focus; WCAG 2.2 AA target.  
**Responsive:** 320–767px mobile, 768–1023px tablet, >=1024px desktop; collapsible sidebar 240px/64px; top bar 64px; mobile bottom tabs only for role-primary actions; drawer for remaining navigation; dense tables become responsive cards or scroll with pinned essentials; never horizontal page overflow.  
**Icons:** Lucide; 18–20px desktop, 22–24px mobile; Warehouse, Store, PackageSearch, ArrowLeftRight, ClipboardCheck, ShoppingCart, Wallet, Receipt, Truck, Users, ShieldCheck, ChartNoAxesCombined, Settings, ScanBarcode, WifiOff; icons with labels for unclear actions.  

### Shell

- Shared app shell; desktop navigation Workspace, Catalog, Inventory, Purchasing, Sales, HR & Payroll, Finance & Accounting, Reports, Administration. Mobile role tabs + More; branch/location selectors restricted to effective scope.
- Header: OPES AUTO logo text, scoped location selector, global search/scan, notification bell, connectivity indicator, language switch, profile. Owner can choose All Locations; user only permitted locations; no hidden cross-location data fetch.
- Quick actions above KPI cards; breadcrumbs and human-readable routes, no specification identifiers; dashboard drill-through carries scope and date.
- List pages: clear title and primary action, search + filter chips, saved views, sort, pagination, export if authorized, column chooser; zero/empty/error/stale states.
- Detail pages: title/reference, status and permitted actions; summary fields, tabbed lines/documents/history, right-side timeline desktop, stacked mobile; sticky action bar for approval/confirmation.
- Forms: labeled fields, inline validation, mandatory reason/evidence, review step for sensitive actions, no destructive buttons on posted records; display quantities and money with units; preserve draft on network failure.
- Statuses use text + icon + color; never color alone. Confirm sensitive actions with exact location/quantity/amount and re-auth if required; display server error and recovery path; no optimistic stock or finance commit.
- Mobile stock receipt workflow: scan, exact line, expected/dispatched qty, editable received good/damaged qty, discrepancy reason, photo optional, review summary, confirm; duplicate tap disabled plus server idempotency.
- All finance/HR screens show branch context, period, document state, permission and data freshness; totals with posted/draft distinction. Salary fields hidden at API and UI level; restricted exports audited.
- Desktop HR and finance: compact list/detail split, filters, clear approval timeline, tabs on detail, printable official documents; mobile task-first lists, accessible form labels and numeric entry.

### Dashboards

| Role | Quick actions | KPIs | Work areas |
| --- | --- | --- | --- |
| Owner | New report; review approvals; review exceptions | Net sales, gross profit, operating profit (posted only), stock value, cash, AR/AP, transit, pending approvals, online sites | Shop performance, top parts, margin, overdue debt, exceptions, site sync freshness |
| Stock Manager | Review approvals; create transfer; start count | Pending requests, low stock, in transit, unresolved differences, offline allocations | Approval queue, availability by location, aging, replenishment, stocktake variance |
| Warehouse Clerk | Scan item; open pick list; receive goods | Assigned picks, approved dispatches, expected arrivals, pending count | Task queue, bins, shipments, scan screen, assigned exceptions |
| Shop Employee | Request stock; confirm receipt; scan item | Local available stock, expected deliveries, pending receipts, stockouts | Receipt tasks, own requests, authorized fulfillment, local catalog |
| Cashier/Salesperson | New sale; new quote; scan; open shift | Own shift sales/tenders, pending payments, open orders | Fast POS, customer search, order status, authorized release, shift count |
| Shop Manager | Review local shifts; request stock; review local orders | Local sales, returns, stockouts, cash discrepancies | Staff tasks, local reports, discount approvals within limits |
| Buyer | New requisition; supplier comparison; PO draft | Open PO, overdue deliveries, low stock suggestions | Supplier list, PO lines, invoice match exceptions |
| Finance/Accountant | Record payment; reconcile; review payables | Cash/bank, AR/AP, overdue, trial balance exceptions, pending fiscal status | Reconciliation, journals, period status, tax reports |
| Catalog Clerk | New part; import; review duplicate | Drafts, incomplete identifiers, unverified fitments | Catalog work queue, evidence, pending review |
| Administrator/Auditor | Review access; health; audit export (authorized) | Device state, backups, sync errors, security events | System health, role reviews, evidence and audit filters |
| Branch Manager | Review attendance; request stock; branch report | Branch net sales, stockouts, operating cost, staff coverage and cash exceptions | Scoped locations, team calendar, branch budget variance and outstanding work |
| HR Manager/Officer | New employee; review leave; contracts | Headcount, attendance, expiring contracts, leave, onboarding | Roster, personnel tasks, restricted case queue |
| Payroll Officer | Prepare payroll; review exceptions | Pending inputs, approved runs, net pay/levies (restricted) | Input freeze, gross-to-net preview, calculation detail, payslips and remittance status |
| Employee Self Service | Clock in/out; request leave; my payslip | Own shift, leave balance and issued documents | Own profile, attendance history and request status |
| Treasury Officer | Payment proposal; statement import; reconciliation | Cash/bank balances, unmatched lines, pending payments | Authorized payment queue, reconciliation and settlement history |

### Screens

| Screen | Route | Requirements |
| --- | --- | --- |
| Login/setup | /login, /setup | Individual sign-in, first-run owner enrollment, MFA, language, offline state; no demo passwords in prod |
| Executive overview | /dashboard | Filter location/date, quick actions, KPI cards, charts, alerts, stock freshness |
| Catalog list and part detail | /parts, /parts/{sku} | Search by OEM/barcode, images, identifiers, fitment, alternatives, stock tab, prices, history; cost tab permission |
| Compatibility explorer | /parts/compatibility | Vehicle attributes, candidate ranking, verified/unverified badges, source/qualifier, no guessed safety-critical fitment |
| Stock list and detail | /inventory/stock, /inventory/stock/{id} | Physical, sellable, reserved, offline earmarked, available, transit, bins, movement history, stale data time |
| Transfer queue/detail | /transfers, /transfers/{reference} | Requested/approved/dispatch/receipt quantities, actor timeline, approve/reject/dispatch/receive only by role |
| Warehouse tasks | /warehouse/operations, /warehouse/picking/{id} | Scan pick list, confirm exact pack, shipment/label, receipt form, discrepancy |
| Counts and adjustments | /inventory/counts, /inventory/counts/{id} | Blind count, recount, variance review, evidence, approval, posted reversal history |
| Suppliers and PO | /suppliers, /purchasing/orders/{id} | Supplier detail, price history, PO lines, approval, GRN, invoice links |
| Goods receiving | /purchasing/receipts/{id} | PO expected vs actual, scan part/lot/serial, inspection/quarantine, approval |
| Pricing and quotes | /sales/price-lists, /sales/quotes/{id} | Versioned price, discount, quote lines, tax, convert order |
| POS | /sales/pos | Desktop two panels product search and cart; mobile scan/search then cart drawer; tender and approval state; receipt after posting |
| Sales order/invoice | /sales/orders/{id}, /sales/invoices/{id} | Payment/fiscal/fulfillment status separately, original lines, documents, return actions |
| Fulfillment | /sales/fulfillment/{id} | Pick ticket, release approval, item/qty scan, handover evidence, partial status |
| Customers | /customers/{id} | Contact, credit limit, debt, aging, statements, orders and payments; permission on sensitive fields |
| Returns | /sales/returns/{id} | Original invoice lines, inspection, approvals, quarantine, credit/refund status |
| Cash | /cash/shifts/{id} | Float, tender totals, cash movements, blind close, variance, review |
| Accounting | /finance/journals, /finance/payables, /finance/receivables, /finance/reports | Ledger, balances, matches, periods, export; no arbitrary inventory control edits |
| Replenishment | /inventory/replenishment | Low stock, days coverage, supplier lead time, suggested transfer vs purchase |
| Audit | /audit, /audit/cases/{id} | Filter actor/action/date/location, redacted changes, approval link, case evidence, export |
| Sync center | /sync | Last central refresh, grant state and quota, pending/accepted/quarantine, retry status, no discard button for physical events |
| Admin | /settings/employees, /settings/locations, /settings/system, /settings/integrations | Roles, scopes, approval policy, devices, import, backups, tax adapters, document templates |
| Branch overview and configuration | /branches, /branches/{id}, /settings/branches | Hierarchy, locations, branch staff, branch KPIs, cost centres, policy, approval history |
| HR directory and employee detail | /hr/employees, /hr/employees/{id} | Personal profile, assignments, contracts, leave, attendance, documents, payroll (restricted), assets, history and exit workflow |
| Attendance and shifts | /hr/attendance, /hr/rosters, /hr/timesheets/{id} | Clock events, schedule, exceptions, independent corrections, approved/frozen state |
| Leave | /hr/leave, /hr/leave/{id} | Calendar, balances, request, evidence ACL, manager approval, cancellation |
| Payroll | /hr/payroll, /hr/payroll/{id} | Period, input/rule snapshot, summary, employee gross-to-net, exceptions, approval, journal/payout, statutory schedule, payslips |
| Talent and training | /hr/recruitment, /hr/performance, /hr/training | Vacancy pipeline, restricted applicant profile, appraisal, certification and training costs |
| Employee self-service | /me, /me/attendance, /me/leave, /me/payslips | Own data only, secure document access, mobile first |
| Chart and statutory statements | /finance/chart-of-accounts, /finance/statements, /finance/periods | Versioned chart, mappings, journals, trial balance, comparison, notes, cash flow, DSF and close checklist |
| Fixed assets | /finance/assets, /finance/assets/{id} | Tag, cost, branch, custodian, depreciation, asset events, disposal |
| Budget and cost centre | /finance/budgets, /finance/cost-centres | Approved version, monthly account lines, commitment, actual, variance and allocation |
| Treasury | /finance/treasury, /finance/bank-reconciliation | Bank/cash, verified payments, statement matching, outstanding and signed reconciliation |


## 14. Expo native mobile application requirements

### Architecture

- Dedicated apps/mobile Expo React Native project; Android and iOS native builds, TypeScript strict, Expo Router, generated OpenAPI clients, shared i18n and theme tokens. Expo Go is development convenience only and cannot prove native SQLCipher or hardware integration.
- React Native accessible native components; adaptive tablet layout; use 44x44pt minimum touch targets, 16pt body, keyboard-aware forms, safe areas, bottom tabs and stack navigation; no webview-only ERP.
- OIDC Authorization Code with PKCE via system browser; secure token storage and biometric local unlock optional; biometric does not replace server authentication or approvals. Device enrollment, revocation, session expiry and offline grant rules.
- Encrypted SQLCipher database with per-device key protected by OS keystore; verify cipher_version at runtime and fail closed for sensitive cache/posting if encryption unavailable. No credentials in AsyncStorage/logs; encrypted data excluded from ordinary device backup; restrict screen capture/share for payslips where feasible, with no promise of absolute prevention.

### Role Navigation

| Role | Tabs | Capabilities |
| --- | --- | --- |
| Owner | Overview / Approvals / Reports / More | Company and branch analytics, approvals, audit, alerts and drill-down (online for approval) |
| Stock Manager | Requests / Stock / Transfers / More | Review/approve requests online, stock visibility, discrepancies, count tasks, release approvals |
| Warehouse Clerk | Tasks / Scan / Receive / More | Pick, pack, authorized dispatch/receipt, scan, counts and pending sync |
| Shop Employee | Stock / Request / Receive / More | Catalog, authorized stock, transfer request, independent receipt, fulfillment |
| Cashier/Salesperson | Sell / Scan / Orders / More | POS, quotation, approved stock release, payment status, shift, limited offline sale |
| Branch Manager | Overview / Team / Tasks / More | Branch KPIs, attendance/leave approvals, shift coverage, requests, budget summary |
| Employee Self Service | Home / Attendance / Leave / More | Own clock events, leave request and status, secure issued payslips online |
| HR Manager/Officer | Team / Requests / Attendance / More | Scoped personnel directory, leave/attendance review, alerts; sensitive detailed payroll on authorized desktop/online flow |
| Payroll/Finance/Treasury | Overview / Tasks / Reports / More | Scoped review, payment status, reports; final payroll/treasury posting, chart editing and year-end closing are desktop-online only by policy |

### Routes

- /(auth)/sign-in and device setup
- /(app)/home, /parts/search, /parts/[sku], /scan, /inventory/stock
- /transfers, /transfers/[reference], /warehouse/tasks, /warehouse/receipts/[id]
- /sales/pos, /sales/orders/[id], /cash/shift
- /branches/[id]/overview, /approvals, /reports, /notifications
- /me/attendance, /me/leave, /me/payslips, /hr/team, /hr/requests
- /sync, /profile, /settings, /help; route guards and server authorization on every deep link

### Offline Matrix

| Operation | Offline policy |
| --- | --- |
| Catalog and authorized stock snapshot | Cached, last sync visible; no unscoped stock |
| Quotes/orders and transfer requests | Encrypted drafts/queued commands; no approval |
| Sales/authorized dispatch or receipt | Only original baseline grant policy and allowed fiscal handling; no unrestricted movement; pending versus confirmed clear |
| Attendance clock event and leave draft | Signed pending evidence; no new authoritative approval or balance mutation offline |
| Payslips, sensitive HR profile and payroll detail | Online-only by default; no durable sensitive payroll cache |
| Approvals, finance posting, payroll finalization, permissions and branch config | Online-only; server reauthentication and role checks |
| Owner/branch dashboards | Cached approved summaries only when allowed, timestamp and pending counts; never label stale as live |

### Sync And Resilience

- Use durable SQLite transaction/outbox with immutable command id, actor/device, grant, sequence and original time; idempotent server inbox, cursor-based scoped pull, schema/version negotiation and server outcome per command.
- Foreground reconnect, manual retry and app-resume sync are primary. Expo background tasks are OS-scheduled best-effort, not a guaranteed continuous service; show pending count, last confirmed sync and conflict actions.
- Revocation, branch transfer and logout: stop new commands, lock local data, report and reconcile pending physical events, remove caches only after safe reconciliation/authorized recovery; no silent discard. Offline authorization expiry and quota enforce local and server validation.
- Barcode camera with permission fallback to manual entry; test OEM/GTIN/search and duplicate scan. Optional approved Bluetooth/USB printer adapter; support PDF/share only when policy allows; watermark demo/provisional documents; no assumed compatibility.
- Push notifications opt-in and generic, no salary, customer identity or confidential stock data; in-app authorized detail fetched after login. Self-hosted use must not depend on third-party push availability; poll on foreground.

### Build And Delivery

- Pin Expo SDK/React Native compatible package versions and native config; npm lockfile, lint, typecheck, unit tests, dependency scan, Android and iOS signed release build, secure configuration with no embedded server secrets.
- Self-hosted client config via approved server URL or enrollment code; TLS validated, no insecure bypass; support owner-controlled network/VPN. Separate demo and production builds; approved signed APK/internal Android distribution or stores; iOS through approved Apple distribution channel; owner controls signing and release process.
- Test actual Android and iOS device models for enrollment, auth, encryption, offline quota/replay, scan, printer, permission denial, accessibility, reconnect, lost device and updates. Maintain minimum supported OS, upgrade/migration tests and release rollback plan.


## 15. Security and privacy

**Baseline:** OWASP ASVS 5.0.0 Level 2 target; threat model, verification mapping and penetration test before release; no certification claim.  
### Controls

- OIDC PKCE and web BFF; TLS; strong password policy or external identity provider; MFA required for owner/admin/approvers, recommended all; individual credentials only; rate-limit login and reset; no default credentials.
- Permission and location checks on every read/write, search, report/export, attachment, websocket/SSE and sync grant; resource-level IDOR tests; do not trust client-side hiding.
- Parameterized queries; validation and output encoding; CSRF for cookies, CSP, strict CORS, SameSite/HttpOnly/Secure session cookies; no secrets in JS bundles; prevent mass assignment; controlled file uploads scanned, size/type validated.
- Encryption in transit, at rest and backup; managed keystore for device signing keys, rotate keys/secrets, restricted database role, admin access via VPN, no plaintext credentials.
- Append-only ledger and audit with restricted grants; audit before/after where appropriate and redact passwords/tokens/personal data; periodically sign/digest audit ranges and copy to independent protected storage; privileged host/DB access is a residual threat, not impossible tampering.
- Log failed access, privilege changes, approval, dispatch, receipt, stock correction, financial reversal, import/export, support session, grant issue/revoke and fiscal response; request/correlation IDs and server UTC time.
- Data minimization, purpose and retention schedules for employees/customers; authorized access, correction and deletion/anonymization where lawful without altering statutory records; separation of PII from financial identifiers; incident and breach procedure; confirm Cameroon law and cross-border backup rules.
- Offline devices: enrollment, signed bounded grants, encrypted durable journal, inactivity lock, revocation when connected, clock/rollback checks, loss incident response and count/cash reconciliation; browser cache avoids sensitive data and is not authoritative.
- Supply-chain: dependency lockfiles, SBOM, SCA/SAST/secret scan, signed release image and checksums, review migrations, least privilege containers, security patch process; support cannot access business records by default.
- HR/payroll restricted PII: least privilege, encryption at rest and transit, separate attachment ACL, field-level redaction, access/export logging and legally approved retention; no salary/medical/bank detail in generic events, logs or notifications.
- Branch authorization and self-service scope tested for guessed identifiers, filters, exports, cross-branch mutation, stale assignments and mobile cache.
- Payroll rule-pack and chart changes require approved version and independent review; payout beneficiary changes require independent verification and step-up auth.

### Threat Cases

- Shop employee calls direct adjustment API
- Cross-location record UUID guessed
- Manager approves modified request
- Cashier forges confirmed mobile payment
- Two tills attempt last item
- Offline grant replay or cloned device
- Owner/admin edits ledger through raw SQL
- Malicious import/attachment
- Backup theft/ransomware
- Supplier fitment poisoning or incorrect supersession
- Branch manager guesses another branch employee/payroll record
- Employee attempts another employee payslip or edits own salary
- Payroll maker approves own batch or duplicate payment
- Native build lacks SQLCipher or caches restricted payroll
- Revoked device attempts stale assignment/grant


## 16. Deployment and operations

### Baseline Hardware Estimate

**Central:** 8 CPU cores, 16–32 GB RAM, mirrored enterprise SSDs (2 x 1 TB baseline), UPS, network firewall; final sizing by load, volume and retention test  
**Gateway:** Managed mini-PC 4 cores, 8 GB RAM, 128–256 GB encrypted SSD and UPS per site needing WAN-independent desktop posting; optional if native device grants suffice  
**Clients:** Modern browser PCs/tablets; supported Android/iOS devices, 2D barcode scanners, thermal receipt and barcode label printers, A4 printer; test each model  
**Network:** Primary and backup WAN where possible, local LAN/Wi-Fi, TLS/VPN, no public database access; no claim of real-time data when sites are disconnected  

### Installation

- Inventory site/network/power survey; document data flow, roles, taxpayer regime and printer models.
- Provision server with hardened OS, restricted service user, TLS and VPN, firewall, database/backup storage, secrets, NTP and health checks.
- Deploy pinned signed Compose images, Flyway migration, OIDC setup; seed only owner enrollment and configuration, never demo credentials or data in prod.
- Configure company, 8 locations/bins, role matrix, approval thresholds, tax regime, account mapping, catalog categories, numbering, support access; configure gateway/device enrollment and offline quotas.
- Import staged catalog/opening count and financial balances; validate physical quantity/value per location, reconciliation with accountant and owner.
- Pilot one warehouse/one shop, then roll out remaining locations after transfer, receipt, POS, fiscal, offline and recovery tests pass; train by role; capture sign-off and handover.
- Configure and validate actual branch hierarchy, cost centres, roles and reporting dimensions; migrate personnel/HR records with lawful basis and approved chart, payroll rules and opening balances; parallel payroll and fiscal-year test.
- Build and sign Expo release binaries; enroll pilot devices; verify encrypted storage, networking, scanner/printer, sync and safe update before deployment.

### Backup Recovery

- Continuous WAL/PITR plus nightly encrypted full/incremental backup; separate offsite or owner-controlled isolated target; periodic offline immutable copy; alert on failure.
- Initial proposed central RPO <=15 minutes and RTO <=4 hours subject to restore drill; offline journal data is not covered by central RPO until synced, so local durable backup and physical reconciliation are required.
- Monthly restore drill to isolated environment; check ledger/GL checksums, attachments, OIDC config and application versions; documented recovery steps and owner approval.
- Lost device/branch incident: disable access, isolate, freeze outstanding allocations, reconcile physical/cash evidence, re-enroll and issue new disjoint grant; never reissue uncertain rights automatically.
- Upgrade staging from production-like anonymized data; backward-compatible schema and API changes, pre-upgrade backup and migration rehearsal; rollback only with compatible schema or approved restore/recovery plan; avoid losing newly posted transactions.

### Monitoring

- Readiness/liveness, database connections/locks, backup age, disk usage, journal growth, API latency/error rates, outbox/inbox lag, site freshness, sync quarantine, fiscal adapter health, failed auth and privilege changes.
- Operational alert routing to owner/admin; redact business and personal data from logs; support packages export only reviewed diagnostics.
- Monitor branch freshness, payroll job exceptions, unmatched liabilities, bank statement duplicates, restricted export access, mobile sync/unsupported app version and expiring rule packs without logging sensitive payloads.

**Commercial Model:** Standalone perpetual installation/license plus deployment/data migration, staff training and annual support/maintenance quoted separately; optional hardware, branch gateways, backup storage, fiscal/payment provider and licensed catalog data itemized. No actual quote implied.  

## 17. Acceptance tests and release gates

### Target Nfrs

- At design workload (75 concurrent users, 100k SKUs, 10m movement lines), p95 catalog search <=500ms and ordinary posting <=1s excluding external services/network, p95 core reads <=800ms; load test on target hardware with defined dataset.
- Connected site stock projection is current immediately after committed transaction; notification/read model target <=5s p95. Disconnected snapshot always displays last central refresh and pending count.
- No acknowledged duplicate movement, negative sellable balance, unbalanced journal, unauthorized transaction or silently discarded offline physical event under tested concurrent/retry/failure conditions.
- WCAG 2.2 AA target with keyboard, screen reader, contrast and touch testing; EN/FR strings complete; tested 320/375/768/1024/1440px layouts; offline and slow-network UX.
- Targets not measured guarantees until demonstrated in pilot.
- Payroll calculation target p95 <=60 seconds for 1,000 employees on proposed central hardware excluding external payout, with deterministic identical input/output; verify load, parallel payroll and privacy controls.
- Native app launch and catalog search tested on representative low/mid-range Android and iOS devices; first useful cached view target <=3s p95, offline queue survives kill/restart, no unencrypted restricted data. Targets not yet measured.

### Tests

| Test | Modules | Scenario | Expected result |
| --- | --- | --- | --- |
| T01 | M01,M02 | Create 5 warehouses/3 shops; assign distinct employees | All eight location balances separate; scopes enforced |
| T02 | M02,M21 | Shop employee calls adjustment, direct transfer approval and role-change API | 403/404; no mutation; audit event |
| T03 | M02,M05 | Guess another shop stock record or report/export UUID | No cross-location data disclosed |
| T04 | M03,M04 | Search exact OEM/normalized alternate/ambiguous identifier | Return ranked candidates with source; no silent merge |
| T05 | M04 | Unverified fitment for safety-critical item | Warn and require qualified review; no asserted compatibility |
| T06 | M05,M06 | Request 20, approve 15, dispatch 15 | Reserve then source decreases/transit increases once; destination unchanged |
| T07 | M06,M07 | Dispatch 16 or dispatch with expired/modified approval | Reject; stock unchanged |
| T08 | M07 | Receive 13 good + 1 damaged + 1 missing of 15 | 13 saleable, 1 quarantine, 1 transit; discrepancy open |
| T09 | M07 | Receiver same as dispatcher; duplicate receipt retry | Self-receipt denied; exact retry returns original result |
| T10 | M07,M08 | Resolve missing via authorized loss and extra receipt via reviewed correction | Linked movements/journals; no phantom goods |
| T11 | M05,M12 | Two users reserve last unit concurrently | At most one wins; no negative or duplicate |
| T12 | M05,M08 | Blind count differs; stale cutoff or reserved stock adjustment | Recount/reconcile required; approved delta only |
| T13 | M09,M10,M18 | Partial PO receipt, duplicate supplier invoice, overreceipt | Caps and matching; duplicate denied; payable accurate |
| T14 | M11,M12 | Price below floor or discount above limit | Independent approval; price snapshot immutable |
| T15 | M12,M15,M16 | Mobile money screenshot, callback duplicate and staged pickup | No unverified release; confirmed payment deduped; exact fulfillment |
| T16 | M12,M13 | Simultaneous credit orders exceed approved limit | Atomic exposure check; excess denied |
| T17 | M14 | Return more than net fulfilled or refund more than eligible paid | Reject; original invoice preserved |
| T18 | M15 | Cash shift blind count mismatch | Variance review independent; expected cash formula reconciles |
| T19 | M17 | Sale, receipt, transfer, write-off, return, payment | Balanced journals, correct COGS, zero transfer profit; stock-to-GL reconciliation |
| T20 | M17 | Backdated adjustment into closed period | Denied or authorized formal correction; no silent edit |
| T21 | M22 | Offline quota 5, attempt 6 and concurrent online sale | 5 maximum; online excludes all earmarks; no overlap |
| T22 | M22 | Replay command, same id changed payload, sequence gap | Exact result replay; altered payload blocked; gap held/alerted |
| T23 | M22 | Offline device loss, expiry, clock rollback and journal restore | No new unsafe posting; allocation frozen until verified reconciliation |
| T24 | M22,M23 | Offline operation during mandatory online fiscal mode | No unauthorized release/fiscal document; safe hold |
| T25 | M21 | Attempt posted record update/delete through app/DB app role | Denied; authorized reversal visible; digest check passes |
| T26 | M23 | Unauthorized document download and reprint | Access denied; reprint allowed only scope and audited |
| T27 | M24 | Import 2,000 catalog rows with invalid duplicates, then repeat opening batch | Errors staged; no duplicate opening posting; totals reconcile |
| T28 | M24 | Restore central backup to isolated server | Restore meets measured RPO/RTO target; stock/GL/audit verified |
| T29 | All | Fail service mid-transaction or after commit before response | Atomic rollback or idempotent replay; outbox survives |
| T30 | All | Run load and failure tests at design targets | Measured latency, throughput and error budgets; no corruption |
| T31 | All | EN/FR mobile/desktop accessibility and slow network | Readable labels, no overflow, focus and screen reader, visible stale state |
| T32 | M02,M21 | Admin self-grants elevated role or owner self-approves | Denied by segregation; event recorded |
| T33 | M17,M23 | Fiscal adapter timeout/reject/duplicate acknowledgment | No fictitious valid invoice; retry/hold policy and reconciliation |
| T34 | All | ASVS L2 checks, dependency scan, secret scan, pentest | No unresolved critical/high security defects; reviewed exceptions only |
| T35 | M19,M20 | Compare owner report to underlying posted ledger; pending offline rows | No double-counted values; fresh vs pending shown separately |
| T36 | M05,M17 | Opening cost, landed cost after partial sale, return at original cost | Weighted average and adjustments reproducible; GL reconciles |
| T37 | M22 | Managed gateway outage, PWA draft, native isolated device with own grant | No overlapping rights; draft mode when no authority; durable local command recovery |
| T38 | M02,M24 | Terminate employee and attempt access on online and disconnected devices | Online denied; offline exposure capped, incident and reconciliation recorded |
| T39 | M06,M07 | Cancel partially dispatched transfer | Only undispatched reservation released; in-transit controlled return/resolution |
| T40 | M17,M22 | Late offline event after period close | No closed-period overwrite; accountant-approved current period treatment with original event time |
| T41 | M01,M02 | Branch hierarchy with 3 branches and 8 locations, branch manager queries another branch | Own scope only; no inferred location scope; owner sees all |
| T42 | M01,M06,M17 | Interbranch stock transfer, partial receive and loss | Conserved stock and value; no internal revenue; approved loss only |
| T43 | M01,M17,M30 | Branch report and consolidated company totals | No duplicate sales/party debt; internal clearing nets zero; traceable dimensions |
| T44 | M25,M02 | Employee hired without account, later independently provisioned | Separate records and approved grants |
| T45 | M25,M02,M22 | Transfer employee branch and then offboard with pending offline stock | Old access revoked; historical dimensions preserved; unresolved grant quarantined |
| T46 | M25,M27 | Employee self-service reads other payslip or protected salary field | Denied and audited; own issued payslip available securely |
| T47 | M26 | Overlapping leave, insufficient balance, own request approval | Denied or policy exception with independent approval; no double consumption |
| T48 | M26,M27 | Offline attendance replay, clock skew and correction after freeze | Duplicate no effect; flagged evidence; linked approved supplemental correction |
| T49 | M27 | Unverified/expired statutory rule pack, category mismatch | Production calculation/finalization blocked |
| T50 | M27 | CNPS and tax boundary cases, ceilings, exempt items, employer shares | Expected independently verified fixtures match exactly; employer cost not incorrectly deducted |
| T51 | M27,M26 | Mid-period hire/exit, overtime, approved leave, advances and commission return | Deterministic gross-to-net, approved inputs and exact branch cost |
| T52 | M27,M17 | Concurrent duplicate payroll finalization and closed period | One balanced journal or rejection; no closed period mutation |
| T53 | M27,M31 | Partial/failed/unknown salary payment; retry | Only confirmed amount settles liability; uncertain item blocked from duplicate payout |
| T54 | M27,M17 | Statutory declaration, remittance and payroll journal reconcile | No unexplained difference; proof and liabilities linked |
| T55 | M28 | Restricted candidate data and conversion to employee | Purpose-limited access, retention, approved conversion only |
| T56 | M29,M17 | Depreciation, transfer and disposal including repeated run | No overdepreciation; balanced and idempotent; net book reconciles |
| T57 | M30,M09 | Budget commitment, receipt/invoice, allocation and override | No double count; balanced allocation and audited authorization |
| T58 | M31,M17 | Import duplicate bank statement and partial match | One line; match capped; reconciled GL and cash |
| T59 | M17 | Import official full chart and reject unmapped posting | Verified complete hierarchy/mapping; unmapped event fails closed |
| T60 | M17 | Full fiscal year normal-system statements and notes with comparatives | Trial balance/GL, subledgers, cash flows, assets/liabilities/equity reconcile; accountant review |
| T61 | M17,M31 | Cross-branch cash settlement | Paired clearing, no artificial income; no duplicate cash |
| T62 | M17,M27 | Post payroll adjustment after close | Original immutable; approved permissible-period correction |
| T63 | M02,M22 | Expo Android/iOS signed native builds on real devices | Auth and scoped API, barcode, sync, approved device compatibility; no Expo Go substitute |
| T64 | M02,M22 | Disable SQLCipher in native binary | Runtime detection blocks restricted storage and posting |
| T65 | M22 | Expo process killed during queue write; replay after reconnect | Durable journal, no duplicate or silent loss |
| T66 | M22,M25 | Offline device revoke and branch reassignment | No new authorized commands after expiry/sync; old cached scope purged safely; pending evidence reconciled |
| T67 | M25,M27 | Push/diagnostic/export restricted payroll data | No sensitive payload in generic notification/log; restricted export audit |
| T68 | M01,M20 | Mobile and desktop branch filter, responsive and bilingual roles | Correct scope, consistent design and accessible workflows |

### Release Gates

| Gate | Area | Evidence required |
| --- | --- | --- |
| G01 | Architecture | Module contracts, migrations, schema constraints and OpenAPI reviewed; no circular mutation dependencies |
| G02 | Inventory | All stock authorization, transfer, receipt, count, concurrency and correction tests pass |
| G03 | Financial | Accountant validates mapping, cost policy, tax, recognition and reconciliations; no unbalanced posting |
| G04 | Offline | Quota, durability, replay, lost device, stale/revoke and reconciliation tests pass on real devices; offline restrictions acknowledged |
| G05 | Security/privacy | Threat model and ASVS mapping verified; high/critical findings closed; privacy/retention and support approved |
| G06 | Fiscal | Taxpayer regime confirmed; applicable DGI approval/integration and invoice format verified; demo mock disabled in prod |
| G07 | Operational | Backup restore, upgrade, monitoring, printers and site networking tested; signed runbooks |
| G08 | UAT | Owner, stock manager, warehouse, shop, cashier and finance pass end-to-end pilot and training; initial stock signed off |
| G09 | Release | All applicable gates have evidence and sign-off; unresolved blockers prevent production; no fabricated test or completion claims Includes G10–G13; release gate evaluated last. |
| G10 | Branch operations | Branch/location/role and consolidated reporting tests; interbranch clearing reconciles; actual branch mapping approved |
| G11 | HR and payroll | HR permissions, current verified statutory pack, boundary fixtures and representative parallel payroll, liabilities and payments reconciled; HR/accountant signoff |
| G12 | SYSCOHADA full accounting | Verified complete official chart and statement mappings, full fiscal year parallel close and applicable DSF format validated by accountant |
| G13 | Expo native mobile | Signed Android/iOS release builds and real-device auth, encryption, offline, scan, sync, accessibility and update tests pass |

**Evidence Status:** NOT RUN — specification only; all implementation and release checks remain pending.  

## 18. Build plan, demonstration and training

### Phases

| Phase | Deliverable | Scope |
| --- | --- | --- |
| P1 | Foundation & branch management | M01–M04, branch hierarchy, scope/RBAC, database, CI and design system |
| P2 | Inventory and stock-control demonstration | M05–M08, ledger, approvals, transfers, dispatch/receiving and concurrency tests |
| P3 | Purchases, POS and financial subledgers | M09–M16,M18,M19; sales, customers, suppliers, cash, replenishment |
| P4 | Full accounting and treasury | M17,M29–M31; official chart/mapping, GL, close, assets, budget, banking, branch profitability |
| P5 | HR and payroll | M25–M28; personnel, attendance, leave, verified rules, payroll integration and parallel tests |
| P6 | Cross-cutting Expo, sync and admin | M20–M24; native mobile vertical slices from P1 onward, approved offline workflows, audit, integrations and deployment |
| P7 | Integrated verification and rollout | All G01–G13 including accountant/HR review, full fiscal year and mobile device tests, restore, owner UAT and training |

### Demo Fixture

#### Locations

- Warehouse 1
- Warehouse 2
- Warehouse 3
- Warehouse 4
- Warehouse 5
- Shop 1
- Shop 2
- Shop 3

**Data:** 2,000 synthetic distinct part SKUs (filters, braking, suspension, bearings, electrical, engine, transmission), 30 synthetic employees, 20 suppliers, 100 customers; clearly fictional catalog numbers and compatibility records; 90 days synthetic transactions; no real personal data  
#### Script

- Owner views eight-location consolidated stock dashboard and last sync state.
- Shop employee searches OEM demo reference and requests 20 units from Warehouse 2.
- Stock manager approves 15; warehouse clerk dispatches; demonstrate source balance and transit.
- Independent shop receiver records 13 good, 1 damaged, 1 missing; show exception and quarantine.
- Owner drills from dashboard into audit trail and attempts prohibited edit; employee direct adjustment denied.
- Cashier performs authorized sale and receipt, customer credit payment/aging, purchase receipt and profit drill-through.
- Disconnect one managed site; show stale state, specific offline pre-authorized cash order if demo fiscal policy allows, quota consumption, duplicate replay protection and central reconciliation; demonstrate denied new approval.
- Show bilingual mobile views, barcode, sample invoice watermark DEMO, backup status and employee permission matrix.
- Demonstrate branch switch, branch-restricted manager, cross-branch shipment and consolidated no-internal-profit reporting.
- Show HR hire, assignment, attendance, leave request, payroll draft with clearly synthetic rule pack, independently approved demo payroll journal, payslip and reconciled payment.
- Demonstrate full chart navigation, trial balance, branch P&L, asset depreciation, bank statement matching and statutory report templates; demo watermarks and rule-pack status.
- Install signed demonstration Expo native app on representative devices; demonstrate role workspaces, barcode, own attendance/leave and offline sync with no unapproved stock.

#### Branches

##### Branch A

- Warehouse 1
- Warehouse 2
- Shop 1

##### Branch B

- Warehouse 3
- Warehouse 4
- Shop 2

##### Branch C

- Warehouse 5
- Shop 3



### Training

- Owner/manager: dashboards, approvals, escalation, audit, stock manager delegation.
- Warehouse staff: scan, pick, dispatch, receipts, counts and discrepancies.
- Shop/cashier: local stock, authorized sale, cash shift, receipt confirmation, offline restrictions.
- Finance/accountant: matching, debt, valuation, journals, tax and reconciliation.
- Administrator: users, devices, backups, incident and upgrades; signed role exercises and handover checklist.
- HR and supervisors: personnel, attendance, leave, employee scope, offboarding and privacy.
- Payroll and treasury: approved statutory rules, payroll verification, payments and reconciliation, corrections and restricted access.
- Accounting: full chart, journal mappings, branch analysis, fixed assets, budgets, DSF and year-end close.
- Mobile: signed app installation, device enrollment, barcode, offline indicator, queue recovery and lost-device reporting.

**Builder Instruction:** Implement modules in dependency-aware vertical slices. Build tested backend and persistence first for core ledger/auth; integrate real UI and mobile workflows; no fake buttons, static-only dashboards, placeholder services, hardcoded warehouse counts, code-based user-facing routes, shared accounts, mock payment confirmation or bypassed authorization. Generate OpenAPI contracts and real database migrations. Keep demo fixture separate and visibly marked. Do not claim gates passed without actual results. Maintain ADRs, traceability matrix, seed data, install/restore runbook, test evidence and known limitations. Do not expose or upload client data. Build all 31 modules, no placeholder HR/payroll or accounting. Integrate web and Expo as first-class clients of one API. Never hardcode statutory rates, branch count or invented official chart; require verified import/rule activation and tests. All 13 gates remain pending.  

## 19. Reference sources

- [OHADA AUDCIF and revised SYSCOHADA](https://www.ohada.org/en/uniform-act-relating-to-accounting-law-and-financial-information-audcif/) — Accounting baseline; accountant validates applicable regime
- [Cameroon DGI DSF](https://www.impots.cm/fr/declarations-statistiques-et-fiscalesdsf) — Cameroon SYSCOHADA reporting formats
- [Cameroon DGI official General Tax Code 2026 English](https://impots.cm/sites/default/files/documents/CODE%20GENERAL%20DES%20IMPOTS%202026%20DGI%20VERSION%20ANGLAISE.pdf) — Verify invoicing, electronic fiscal obligations and tax regime before implementation; not a compliance certification
- [Cameroon Law No. 2024/017 on personal data protection](https://www.prc.cm/en/news/the-acts/laws/7602) — Privacy legal review
- [Auto Care ACES](https://www.autocare.org/aces) — Automotive product fitment interchange
- [Auto Care PIES](https://www.autocare.org/pies) — Product information interchange
- [Auto Care FAQs](https://www.autocare.org/about-us/frequently-asked-questions) — Fitment data must be researched, created or purchased; standards do not supply product-specific fitment
- [OWASP ASVS](https://asvs.owasp.org/) — Security verification baseline ASVS 5.0.0
- [PostgreSQL explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html) — Concurrent stock reservation and posting controls; verify selected deployed major docs
- [Spring Modulith events](https://docs.spring.io/spring-modulith/reference/events.html) — Durable transactional publication guidance; verify selected compatible release
- [CNPS Cameroon employer obligations](https://www.cnps.cm/fr/?Itemid=134&showall=1) — Official contribution branch and employer obligations; verify latest effective rule texts and risk classification before production
- [Cameroon DGI IRPP guidance](https://www.impots.cm/fr/document/tout-savoir-sur-lirpp) — Employer withholding and remittance guidance; verify effective legal rule pack
- [Cameroon DGI IRPP calculation guidance](https://www.impots.cm/en/node/1254) — Reference for validation of payroll tax bases, brackets and levies; not complete statutory payroll rule pack
- [Expo SQLite SQLCipher documentation](https://docs.expo.dev/versions/latest/sdk/sqlite/) — Native SQLCipher build requirement and runtime cipher verification; not supported in Expo Go

## 20. Production inputs and limitations

- Owner confirms strict vs policy-based routine sale release, exact approval thresholds and independent deputies/roles. Pilot defaults strict; no high-risk override without configuration.
- Physical site survey, hardware, internet and UPS, printer/scanner models, local gateway need and actual peak transaction volume.
- Actual catalog, OEM source licensing, fitment evidence, stocktake, cost data and opening customer/supplier balances.
- Taxpayer status and current DGI electronic invoicing obligations, approved provider/API and permitted offline invoice/release behavior; accountant approves SYSCOHADA account mapping and valuation/period policy.
- Data processing roles, retention, lawful bases, backup geography and data protection compliance verified by appropriate professionals.
- Client UAT and commercial quote; no implementation, installation or compliance certification completed by this document.
- Actual branch hierarchy, establishment identifiers, assigned warehouses/shops, employee assignments, local fiscal numbering and cost-centre policy. Demo grouping is illustrative.
- Verified full applicable revised SYSCOHADA chart, accounting regime, statutory statement/DSF edition mappings, opening balances and independent accountant sign-off; chart and official forms themselves are not embedded as verified datasets in this specification.
- Actual contracts, salary structures, current applicable Cameroon labour/collective-agreement and CNPS/DGI rules, contribution risk categories and approved payroll rule pack; independent HR/payroll review and parallel calculation.
- Mobile device/OS models, approved distribution/signing, trusted server endpoint and printer models; native Android/iOS builds and real-device tests not yet performed.



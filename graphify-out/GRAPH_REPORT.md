# Graph Report - Lost&Found  (2026-10-09)

## Corpus Check
- 29 files · ~36,760 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 552 nodes · 1112 edges · 33 communities (25 shown, 8 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 50 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Next.js Setup & Config
- Feed & Archive Pages
- Seed Cleanup & Messaging API
- Photo Pipeline Checks
- Layout Fonts & Theme
- Login & Password Reset Forms
- Posting API & Checks
- Data Model & Search
- TypeScript Config
- Architecture Plan & Decisions
- Admin Import Checks
- Email & Image Constraints
- npm Scripts
- Admin & Import Rules
- Package Metadata
- Session & JWT Auth
- SMTP & Reset Flow
- Next.js 16 Conventions
- Design System
- Runtime Dependencies
- Dev Dependencies
- Mail Sending Checks
- Layering & Routing Rules
- Seed Script & Data
- ESLint Config
- Feed Loading Skeletons
- PostCSS Config
- File Icon SVG
- Globe Icon SVG
- Next Icon SVG
- Vercel Icon SVG
- Window Icon SVG
- Node Path Reference

## God Nodes (most connected - your core abstractions)
1. `next` - 27 edges
2. `db()` - 24 edges
3. `mongoose` - 19 edges
4. `compilerOptions` - 16 edges
5. `scripts` - 15 edges
6. `Conversation Model` - 14 edges
7. `currentUser()` - 13 edges
8. `Campus Lost & Found Platform` - 13 edges
9. `createUser()` - 11 edges
10. `importUsers()` - 11 edges

## Surprising Connections (you probably didn't know these)
- `Admin User Management` --semantically_similar_to--> `CSV Bulk Import`  [INFERRED] [semantically similar]
  status.md → architecture.md
- `Photo Upload Feature` --semantically_similar_to--> `Upload Helper (src/lib/upload.ts)`  [INFERRED] [semantically similar]
  status.md → architecture.md
- `Fixed Reply for Unknown, Suspended, and Rate-Limited Addresses Alike` --semantically_similar_to--> `One Fixed Response String Regardless of Whether the Address Exists`  [INFERRED] [semantically similar]
  status.md → architecture.md
- `Framework Note: Next.js 16, proxy.ts, Async APIs, No Cache Invalidation` --semantically_similar_to--> `Next.js 16 Async Request APIs and src/proxy.ts Rename`  [INFERRED] [semantically similar]
  plan.md → architecture.md
- `Locked Decisions` --conceptually_related_to--> `Stack Decision Table (Next.js 16, MongoDB/Mongoose, Server Actions, jose, nodemailer)`  [INFERRED]
  status.md → architecture.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Four-Collection Data Model** — architecture_user_model, architecture_post_model, architecture_conversation_model, architecture_password_reset_token [EXTRACTED 1.00]
- **Private Chat Messaging Flow** — architecture_conversation_model, architecture_pair_key, architecture_polling_route, plan_chat_thread [INFERRED 0.85]
- **Authentication and Session Security Flow** — architecture_auth_session, architecture_jose, architecture_assert_active, src_proxy, bcryptjs [EXTRACTED 1.00]

## Communities (33 total, 8 thin omitted)

### Community 0 - "Next.js Setup & Config"
Cohesion: 0.05
Nodes (66): Next.js 16 (App Router), RFC-4180, nextConfig, next, ref_node_crypto, checks, blank, CreateUserForm() (+58 more)

### Community 1 - "Feed & Archive Pages"
Cohesion: 0.08
Nodes (39): ArchivePage(), first(), HomePage(), narrow(), SearchParams, ACTION_ERRORS, PostDetailPage(), initialState (+31 more)

### Community 2 - "Seed Cleanup & Messaging API"
Cohesion: 0.08
Nodes (30): mongoose, created, remaining, removed, GET(), first(), MessagesPage(), Participant (+22 more)

### Community 3 - "Photo Pipeline Checks"
Cohesion: 0.08
Nodes (23): ref_node_assert, sharp, actionFields(), checks, createdPhotoIds, decode(), jpegFixture(), photos (+15 more)

### Community 4 - "Layout Fonts & Theme"
Cohesion: 0.10
Nodes (25): react, src_app_globals, inter, jetbrains, metadata, playfair, ghostButtonClass, Nav() (+17 more)

### Community 5 - "Login & Password Reset Forms"
Cohesion: 0.13
Nodes (19): ForgotPasswordForm(), initialState, initialState, LoginForm(), initialState, RegisterForm(), initialState, ResetPasswordForm() (+11 more)

### Community 6 - "Posting API & Checks"
Cohesion: 0.11
Nodes (20): actionFields(), checks, conversations, decode(), forms(), getPage(), issueToken(), messageControlOf() (+12 more)

### Community 7 - "Data Model & Search"
Cohesion: 0.18
Nodes (21): Conversation Model, Data Model (Four Collections), MongoDB Text Index Search; Swap for Atlas Search Only If Ranking Matters, pairKey, GET /api/conversations/[id]/messages, Post Model, src/constants.ts Categories and Campus Locations Shared by Form, Filters, Seed, Soft Delete (+13 more)

### Community 8 - "TypeScript Config"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 9 - "Architecture Plan & Decisions"
Cohesion: 0.12
Nodes (18): Campus Lost & Found Platform, Campus Lost & Found Platform Overview, Deliberately Deferred Scope (real-time, unread, moderation, i18n), MongoDB Atlas, Mongoose, Build Plan, Phase 3: Resolve, Delete, Archive, Phase 8: Verification and Deployment (+10 more)

### Community 10 - "Admin Import Checks"
Cohesion: 0.15
Nodes (15): ref_node_fs, actionFields(), ADMIN, adminCheck(), checks, decode(), getPage(), owned (+7 more)

### Community 11 - "Email & Image Constraints"
Cohesion: 0.18
Nodes (16): Email via Brevo SMTP Relay (smtp-relay.brevo.com:587), Constraints and Risks (uploads filesystem, text index, SMTP env, domain auth), Image Compression to WebP, Plain-Text Email Bodies: No HTML Template, No Injection Surface, sharp, SMTP Key Is Not the v3 API Key (535 Authentication Failed), Writable Filesystem Constraint, Unauthenticated Sending Domain Is Silently Rewritten, Reads as Phishing (+8 more)

### Community 12 - "npm Scripts"
Cohesion: 0.13
Nodes (15): scripts, build, check:admin, check:auth, check:mail, check:photos, check:posts, check:unread (+7 more)

### Community 13 - "Admin & Import Rules"
Cohesion: 0.24
Nodes (14): Administrator Account Creation, assertActive(user) Re-Checks Suspension and Token Staleness, CSV Bulk Import, Import Deliberately Leaves status Out of the Update Set, One Uniform Email Recovery Path, No Shared Default Password, Proxy Is Routing Protection, Not Authorization, User Model, Phase 5: SMTP Forgot Password (+6 more)

### Community 14 - "Package Metadata"
Cohesion: 0.15
Nodes (12): engines, node, name, private, version, jose, react-dom, @tailwindcss/postcss (+4 more)

### Community 15 - "Session & JWT Auth"
Cohesion: 0.18
Nodes (11): assertActive, Authentication and Session, Authentication and Session (bcrypt cost 10, signed JWT httpOnly cookie), jose (JWT), passwordChangedAt Comparison Invalidates All Sessions Without a Session Table, Server Actions, Phase 1: Authentication Core, Environment Variables (MONGODB_URI, JWT_SECRET, MAIL_MODE, Brevo keys) (+3 more)

### Community 16 - "SMTP & Reset Flow"
Cohesion: 0.24
Nodes (11): Brevo SMTP Relay, Count-Based Rate Limit of Three Requests per Hour per User, One Fixed Response String Regardless of Whether the Address Exists, Forgot-Password Flow, nodemailer, PasswordResetToken Model, PasswordResetToken Collection (sha256 tokenHash, TTL index), TTL Index Replaces a Token Cleanup Job (+3 more)

### Community 17 - "Next.js 16 Conventions"
Cohesion: 0.31
Nodes (10): Next.js Agent Rules (auto-generated by next dev), Next.js 16 Async Request APIs and src/proxy.ts Rename, Per-request Rendering Without Cache Invalidation, CLAUDE.md (@AGENTS.md pointer), Framework Note: Next.js 16, proxy.ts, Async APIs, No Cache Invalidation, Ampersand Project Path Workaround, Change Log, Locked Decisions (+2 more)

### Community 18 - "Design System"
Cohesion: 0.20
Nodes (10): Accessibility Rules, Color System (brand / lost / found tokens), Shared Components (Button, TypeBadge, Card, Chat bubble), Dark Mode CSS Variable Flip, Deferred UI Features, Layout System, Page Specifications, Design Principles (+2 more)

### Community 19 - "Runtime Dependencies"
Cohesion: 0.22
Nodes (9): dependencies, bcryptjs, jose, mongoose, next, nodemailer, react, react-dom (+1 more)

### Community 20 - "Dev Dependencies"
Cohesion: 0.22
Nodes (9): devDependencies, eslint, eslint-config-next, tailwindcss, @tailwindcss/postcss, @types/node, @types/react, @types/react-dom (+1 more)

### Community 21 - "Mail Sending Checks"
Cohesion: 0.36
Nodes (7): nodemailer, mode, appUrl(), MailMode, sendPasswordResetEmail(), transporter(), verifyMailTransport()

### Community 22 - "Layering & Routing Rules"
Cohesion: 0.29
Nodes (8): Layering Rule, Route Map, Exactly One API Route (GET /api/conversations/[id]/messages), Source Tree, Stack Decision Table (Next.js 16, MongoDB/Mongoose, Server Actions, jose, nodemailer), Owner and Open-Status Checks Inside the Update Filter: One Atomic Write, Deliberate Simplification: Sending a Message Redirects, No Client State, Refusals Redirect with ?error=; the Detail Page Maps the Code to a Sentence

### Community 23 - "Seed Script & Data"
Cohesion: 0.25
Nodes (6): bcryptjs, people, posts, seedPosts, userIds, users

### Community 24 - "ESLint Config"
Cohesion: 0.50
Nodes (3): eslintConfig, eslint, eslint-config-next

## Knowledge Gaps
- **163 isolated node(s):** `ParsedRow`, `SafeUser`, `SessionPayload`, `LeanPost`, `LeanMessage` (+158 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 214 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `Next.js Setup & Config` to `Feed & Archive Pages`, `Seed Cleanup & Messaging API`, `Layout Fonts & Theme`, `Login & Password Reset Forms`, `Package Metadata`?**
  _High betweenness centrality (0.202) - this node is a cross-community bridge._
- **Why does `Campus Lost & Found Platform` connect `Architecture Plan & Decisions` to `Next.js Setup & Config`, `Data Model & Search`, `Admin & Import Rules`, `Session & JWT Auth`, `SMTP & Reset Flow`, `Next.js 16 Conventions`, `Layering & Routing Rules`?**
  _High betweenness centrality (0.147) - this node is a cross-community bridge._
- **Why does `mongoose` connect `Seed Cleanup & Messaging API` to `Next.js Setup & Config`, `Feed & Archive Pages`, `Photo Pipeline Checks`, `Package Metadata`, `Seed Script & Data`?**
  _High betweenness centrality (0.098) - this node is a cross-community bridge._
- **What connects `ParsedRow`, `SafeUser`, `SessionPayload` to the rest of the system?**
  _163 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Next.js Setup & Config` be split into smaller, more focused modules?**
  _Cohesion score 0.05329593267882188 - nodes in this community are weakly interconnected._
- **Should `Feed & Archive Pages` be split into smaller, more focused modules?**
  _Cohesion score 0.08350168350168351 - nodes in this community are weakly interconnected._
- **Should `Seed Cleanup & Messaging API` be split into smaller, more focused modules?**
  _Cohesion score 0.08246225319396051 - nodes in this community are weakly interconnected._
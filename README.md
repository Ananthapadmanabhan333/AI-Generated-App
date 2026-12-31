# TalentOS: Dynamic Metadata-Driven AI App Generator Platform

TalentOS is a production-grade, highly resilient, metadata-driven internal developer platform (similar to Retool / Base44) that dynamically generates fully interactive UIs, forms, tables, database models, schema-safe REST CRUD APIs, and background workflow automations from a declarative JSON configuration.

## Key Core Features

1. **Dynamic Rendering Engine:** A resilient layout dispatcher (`DynamicRenderer`) that recursively constructs dashboard grids, statistics cards, metrics widgets, dialog overlays, forms, and data tables wrapped completely in React Error Boundaries to prevent runtime crashes.
2. **Schema-Safe CRUD Router (`/api/[collection]`):** A single generic REST endpoint matching GET, POST, PUT, and DELETE methods that handles collection paths dynamically, maps fields directly inside a high-performance indexed PostgreSQL `JSONB` record schema, and isolates transactions. Includes strict slug and record ID input validation to prevent path traversal and injection.
3. **Dynamic Zod Validation:** Dynamically synthesizes validation schemas from config definitions at runtime, supporting string ranges, email patterns, select/dropdown options with deduplication, finite numbers with min/max constraints, URLs, dates, optional fields, and default values.
4. **Asynchronous Workflow Engine:** A lightweight trigger-action system that fires background rules on form submissions, performs nested dotted template string interpolation (e.g. `{{student.name}}`), carries out notifications, logs, simulated webhooks, and audit events with circular-safe telemetry logging.
5. **Resilient Sandbox Memory Fallback:** High-availability fallback store (`sandboxDb`) that provides pre-seeded student, HR, and project configurations allowing immediate zero-configuration local evaluation, headless API Explorer testing, and automated test execution even when PostgreSQL is offline or unconfigured.
6. **Interactive Config Editor:** A split-screen interactive dashboard where developers can modify JSON layouts directly with hot-reloading side-by-side previews and syntax error overlays.
7. **AI App Creator:** Accepts natural language prompt requests (e.g. "Create a project backlog planner") and autocompiles functional templates instantly using OpenAI abstractions or a local rule-based heuristic builder.
8. **Postman-like API Explorer:** A built-in HTTP request client that enables manual REST endpoint testing (GET, POST, PUT, DELETE) and validates input schemas directly inside the console interface.
9. **GitHub & Schema Exports:** Allows quick JSON schema configuration downloads to commit to code repositories.

---

## Technical Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, TailwindCSS v4, Zustand, React Hook Form, Zod.
- **Backend:** Next.js Dynamic API Routes, Prisma ORM, NextAuth.js.
- **Testing & Tooling:** Node Test Runner with `tsx`, ESLint 9, GitHub Actions CI.
- **Database:** PostgreSQL (Neon Serverless compatible) with Sandbox in-memory fallback.

---

## Project Folder Map

```
src/
 ├── app/
 │    ├── page.tsx                    # Root redirection handle
 │    ├── login/page.tsx              # Multi-auth glassmorphic login screen
 │    ├── dashboard/page.tsx          # Master active apps console
 │    ├── editor/page.tsx             # Interactive config editor & live preview
 │    ├── workflows/page.tsx          # Automation triggers & logs trace explorer
 │    ├── explorer/page.tsx           # Built-in REST API Postman explorer
 │    ├── api/
 │    │    ├── auth/[...nextauth]/    # NextAuth authorization handler
 │    │    ├── config/                # Apps configurations save & fetch
 │    │    ├── ai/                    # Prompt apps generator endpoint
 │    │    ├── workflows/logs/        # Background execution telemetry logs
 │    │    └── [collection]/          # Dynamic CRUD engine (GET, POST, PUT, DELETE)
 ├── components/
 │    ├── providers.tsx               # NextAuth session wrappers
 │    ├── dashboard-layout.tsx        # Responsive developer console shell
 │    ├── dynamic/                    # Dynamic registry widgets
 │    │    ├── DynamicRenderer.tsx    # Central layout dispatcher & error boundary
 │    │    ├── DynamicForm.tsx        # Dynamic form builder & Zod resolver
 │    │    ├── DynamicTable.tsx       # Live database viewer & delete control
 │    │    ├── DynamicCard.tsx        # Grid panel grouping boxes
 │    │    ├── DynamicStats.tsx       # Reactive KPI metrics counter
 │    │    ├── DynamicModal.tsx       # Dialog popover panel triggers
 │    │    ├── FallbackComponent.tsx  # Unrecognized widget placeholder debugger
 │    │    └── ...
 ├── lib/
 │    ├── prisma.ts                   # Singleton Prisma client initializer
 │    ├── auth.ts                     # NextAuth options & automatic admin seeding
 │    ├── sandboxDb.ts                # In-memory sandbox database fallback & reset helpers
 │    ├── validators/
 │    │    └── schemaGenerator.ts     # Dynamic Zod schema synthesis engine
 │    └── workflows/
 │         └── workflowEngine.ts      # Template interpolator & action dispatchers
 ├── store/
 │    └── useAppStore.ts              # Global Zustand state manager
 └── types/
      └── index.ts                    # TypeScript shared interfaces
test/
 ├── validators.test.ts               # Unit tests for dynamic Zod schema synthesis
 ├── workflows.test.ts                # Unit tests for workflow automation & template engine
 ├── sandboxDb.test.ts                # Unit tests for sandbox memory store & state reset
 └── sanitization.test.ts             # Security tests for collection slugs & ID validation
.github/
 └── workflows/
      └── ci.yml                      # GitHub Actions CI workflow (lint, test, build)
```

---

## Local Setup & Launch Guide

### 1. Configure Environments
Copy the template `.env.example` file to `.env`:
```bash
cp .env.example .env
```
Provide your PostgreSQL connection string inside `DATABASE_URL` (fully compatible with Neon connection strings). Note that TalentOS will automatically fall back to the in-memory Sandbox store if `DATABASE_URL` is unconfigured.

### 2. Generate Prisma Assets & Sync Database
Run the schema generator to compile database models:
```bash
npx prisma generate
```
Apply the migrations to sync tables inside your database cluster (optional when using Sandbox):
```bash
npx prisma db push
```

### 3. Launch Development Server
Start the local server node:
```bash
npm run dev
```
Open your browser and navigate to `http://localhost:3000`.

---

## Testing & Quality Assurance

TalentOS includes an automated test suite verifying dynamic validations, template interpolation, workflow actions, and security sanitization:

```bash
# Run unit and integration tests
npm test

# Run ESLint check
npm run lint

# Build production bundle
npm run build
```

Continuous integration is automated via GitHub Actions in [`.github/workflows/ci.yml`](.github/workflows/ci.yml), which validates every push and pull request against Node.js 22.

---

## Default Access Credentials

TalentOS incorporates an **automatic seed system** on first login. To explore the database and dashboards instantly with zero configuration, sign in using:

- **Developer Email:** `admin@talentos.dev`
- **Access Password:** `admin123`

The database will dynamically create and hash this administrator user on submission and load default templates (e.g. Student Portal) directly into your app registry!

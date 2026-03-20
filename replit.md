# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Structure

```text
artifacts-monorepo/
├── artifacts/              # Deployable applications
│   ├── ai-team/            # React+Vite frontend (dark terminal style)
│   └── api-server/         # Express API server
├── lib/                    # Shared libraries
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts (single workspace package)
├── pnpm-workspace.yaml     # pnpm workspace
├── tsconfig.base.json      # Shared TS options
├── tsconfig.json           # Root TS project references
└── package.json            # Root package with hoisted devDeps
```

## AI Engineering Team App

A platform where AI agents (Claude, GPT, Gemini, etc.) simulate a software engineering team.

### Features
- **Team Management**: Create/edit/delete AI agents with roles, models, API keys, avatars, custom system prompts
- **Sessions**: Create discussion sessions with selected agents, start autonomous discussions
- **Real-time Chat**: Watch agents converse in a terminal-style chat UI, add your own messages
- **Multi-provider**: Supports OpenAI, Anthropic, Google AI providers

### Pre-seeded Agents
- Alex Chen (Tech Lead) - OpenAI gpt-4o
- Sarah Kim (Senior Developer) - Anthropic claude-3-5-sonnet
- Marcus Rivera (QA Engineer) - OpenAI gpt-4o-mini
- Priya Patel (Product Manager) - Google gemini-1.5-pro
- Jordan Lee (DevOps Engineer) - OpenAI gpt-4o

### How to Use
1. Go to **Team Directory** to add API keys to the pre-seeded agents
2. Click **Deploy Agent** to add new custom agents
3. Go to **Active Sessions** to create a new discussion session
4. Select agents, enter a task/prompt, and click **Start Discussion**
5. Watch agents collaborate autonomously; add your own messages to guide them

### Database Schema
- `agents` - AI agent configurations (without API key exposure)
- `sessions` - Discussion sessions with status tracking
- `messages` - Individual messages from each agent in sessions

### API Routes
- `GET/POST /api/agents` - List and create agents
- `GET/PUT/DELETE /api/agents/:id` - Manage individual agents
- `GET/POST /api/sessions` - List and create sessions
- `GET/DELETE /api/sessions/:id` - Get session with messages, delete
- `POST /api/sessions/:id/start` - Start agent discussion (async)
- `GET/POST /api/sessions/:id/messages` - Get and add messages

### AI Orchestration
The `ai-orchestrator.ts` service manages multi-agent conversations:
- Builds conversation history as a running transcript
- Each agent gets a system prompt defining their role + team context
- Agents respond in round-robin order for N rounds
- Failed API calls create error messages in chat
- Session runs asynchronously after returning 200 to client

## TypeScript & Composite Projects

Every package extends `tsconfig.base.json` which sets `composite: true`. The root `tsconfig.json` lists all packages as project references.

- Always typecheck from root: `pnpm run typecheck`
- `emitDeclarationOnly` — only emit `.d.ts` files during typecheck

## Root Scripts

- `pnpm run build` — runs `typecheck` first, then recursively runs `build` in all packages
- `pnpm run typecheck` — runs `tsc --build --emitDeclarationOnly`

## Packages

### `artifacts/ai-team` (`@workspace/ai-team`)
React + Vite frontend with dark terminal/IDE theme.
- Pages: Dashboard, Team Directory (/team), Active Sessions (/sessions), Session Detail (/sessions/:id)
- Uses: @tanstack/react-query, wouter, framer-motion, react-hook-form, date-fns, lucide-react

### `artifacts/api-server` (`@workspace/api-server`)
Express 5 API server. Routes in `src/routes/`, AI orchestration in `src/lib/ai-orchestrator.ts`.

### `lib/db` (`@workspace/db`)
Database schemas: agents, sessions, messages tables.
- `pnpm --filter @workspace/db run push` — push schema changes

### `lib/api-spec` (`@workspace/api-spec`)
OpenAPI 3.1 spec (`openapi.yaml`) and Orval config.
- `pnpm --filter @workspace/api-spec run codegen` — regenerate client/zod files

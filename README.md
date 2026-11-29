# Agent Swarm Engineering

Agent Swarm Engineering is a web app for configuring AI agents and running them as a collaborative software team. Create agents with different roles, place them in a discussion session, and guide their round-robin conversation. Agents can also propose workspace files, which the app stores alongside the session.

## What’s in the repository?

This is a pnpm workspace monorepo. The browser app, API, database schema, and generated API libraries are separate workspace packages:

```text
artifacts/
  ai-team/          React + Vite web app
  api-server/       Express API and AI orchestration
  mockup-sandbox/   Standalone UI mockup preview app
lib/
  api-spec/         OpenAPI definition and code generation
  api-client-react/ Generated React Query client
  api-zod/          Generated request and response schemas
  db/               PostgreSQL connection and Drizzle schemas
scripts/            Workspace utilities
```

### Application architecture

```mermaid
flowchart LR
    Browser["React web app<br/>Team, sessions, chat"] -->|HTTP /api| API["Express API"]
    API -->|validate| Schemas["Zod schemas<br/>generated from OpenAPI"]
    API --> Orchestrator["Session orchestrator"]
    Orchestrator -->|read and write| DB["PostgreSQL<br/>Drizzle ORM"]
    Orchestrator -->|provider requests| Providers["OpenAI · Anthropic<br/>Google · Mistral · OpenRouter"]
    API --> DB
    Spec["OpenAPI specification"] -. generates .-> Schemas
    Spec -. generates .-> Client["React Query API client"]
    Browser --> Client
```

The frontend uses the generated React Query client to call the API. The API validates request bodies and parameters with generated Zod schemas, reads and writes application data through Drizzle, and runs agent conversations in the server-side orchestrator. Provider credentials are never needed in frontend build configuration.

### Session lifecycle

```mermaid
sequenceDiagram
    actor User
    participant UI as Web app
    participant API as Express API
    participant DB as PostgreSQL
    participant Team as Agent orchestrator
    participant AI as Configured AI providers

    User->>UI: Create session and select agents
    UI->>API: POST /api/sessions
    API->>DB: Save session and selected agent IDs
    User->>UI: Start discussion with task and rounds
    UI->>API: POST /api/sessions/:id/start
    API-->>UI: Acknowledge start
    API-)Team: Run session asynchronously
    loop Each round, each selected active agent
        Team->>DB: Load conversation and workspace files
        Team->>AI: Send role prompt and conversation
        AI-->>Team: Agent response
        Team->>DB: Save response and extracted file operations
    end
    UI->>API: Poll session, messages, and files
    API->>DB: Read current session data
    API-->>UI: Return updates (without API keys)
```

The start endpoint responds before the conversation finishes. The frontend refreshes session data to show messages and files as they are saved. Sessions can be continued with additional user guidance.

## Features

- **Agent directory:** Configure agent name, role, role description, provider, model, color, avatar, and system prompt.
- **Multi-agent sessions:** Select agents for a session, start a discussion, and continue it with user guidance.
- **Live conversation view:** Review user and agent messages, session status, and generated workspace files.
- **File operations:** An agent can include file blocks in its response using `<<<FILE:path>>> ... <<<END_FILE>>>`; the orchestrator stores these as session files.
- **Provider integrations:** OpenAI, Anthropic, Google, Mistral, and OpenRouter. Configure a provider and its key on each agent.
- **Mockup sandbox:** Run the independent UI mockup preview app when working on mockups.

## Requirements

- Node.js 24
- pnpm
- PostgreSQL

## Local setup

1. Install workspace dependencies from the repository root:

   ```sh
   pnpm install
   ```

2. Create a PostgreSQL database for the app. Set `DATABASE_URL` to its connection string in the environment used to run the database and API commands. `.env.example` documents the variables; the database and API packages load dotenv configuration relative to their package working directories, so a package-local `.env` or exported environment variable can be used.

3. Apply the Drizzle schema:

   ```sh
   pnpm --filter @workspace/db run push
   ```

4. Start the API and frontend in separate terminals:

   ```sh
   pnpm --filter @workspace/api-server dev
   ```

   ```sh
   pnpm --filter @workspace/ai-team dev
   ```

   The API defaults to port `8080`; the Vite frontend defaults to port `5173` and proxies `/api` requests to the API. Set `PORT` to change the server or frontend port, and set `API_PORT` if the frontend should proxy to a different API port.

5. Open `http://localhost:5173`, configure agents in **Team Directory**, then create a discussion from **Active Sessions**.

The mockup sandbox is optional:

```sh
pnpm --filter @workspace/mockup-sandbox dev
```

## Provider credentials and secrets

Enter provider keys in the agent configuration form. The API stores each agent's key in the `agents` table and removes the `apiKey` value from agent responses; responses include only `apiKeySet` to indicate whether a key is configured. Keys are not encrypted by the app, so restrict access to the database and its backups.

Do not put provider keys in frontend source, Vite `VITE_*` variables, screenshots, logs, or committed files. Keep local credentials in ignored `.env` files or environment variables, and use your deployment platform's secret manager in production. If a key has been exposed, revoke it with the provider and replace it.

The API currently has no authentication middleware. Run it only in a trusted environment and do not expose it publicly without adding appropriate access controls.

## API overview

Routes are mounted under `/api`:

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/healthz` | Health check |
| `GET`, `POST` | `/agents` | List or create agents |
| `GET`, `PUT`, `DELETE` | `/agents/:agentId` | Read, update, or delete an agent |
| `GET`, `POST` | `/sessions` | List or create sessions |
| `GET`, `DELETE` | `/sessions/:sessionId` | Read or delete a session |
| `POST` | `/sessions/:sessionId/start` | Start an agent discussion |
| `POST` | `/sessions/:sessionId/continue` | Continue with user guidance |
| `POST` | `/sessions/:sessionId/stop` | Stop a session |
| `GET`, `POST` | `/sessions/:sessionId/messages` | Read messages or add user guidance |
| `GET` | `/sessions/:sessionId/files` | List generated files |
| `GET` | `/sessions/:sessionId/files/:fileId` | Read a generated file |

## Development commands

- `pnpm run typecheck` — type-check the workspace.
- `pnpm run build` — type-check and build workspace packages.
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API client and Zod code from the OpenAPI definition.
- `pnpm --filter @workspace/mockup-sandbox dev` — launch the optional mockup sandbox.

## Data model

- **Agents** store provider/model settings, role instructions, and the provider key.
- **Sessions** store their title, description, status, selected agent IDs, and message count.
- **Messages** belong to a session and record user, agent, or system content.
- **Session files** belong to a session and store file content emitted by agents.

The Drizzle schema is in `lib/db/src/schema`. API request/response definitions are in `lib/api-spec/openapi.yaml`; generated packages should be updated through the codegen command rather than edited by hand.

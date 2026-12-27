# GraphForge — Multi-Agent Autonomous Code Generator

GraphForge is an end-to-end AI-powered application generator inspired by Lovable and built around a deterministic, traceable three-agent workflow. Describe any application in plain English, and GraphForge coordinates a **Planner Agent**, **Architect Agent**, and tool-using **Coder Agent** to plan features, decompose file-level tasks, and generate runnable multi-file web applications with a live interactive preview.

## How It Works

Each prompt flows through a sequential, state-machine pipeline with real-time Server-Sent Events (SSE) streaming to the browser:

| Agent | Responsibility | Output |
| :--- | :--- | :--- |
| **Planner Agent** | Parses the user prompt (and existing project context when refining) into a complete product plan, user flows, design tokens, and file manifest. | Structured `DevelopmentPlan` JSON |
| **Architect Agent** | Converts the high-level plan into ordered, file-level implementation tasks with exact DOM IDs, class names, and module contracts. | Structured `ArchitectureSpec` JSON |
| **Coder Agent** | Executes each task iteratively using sandboxed workspace tools to inspect, create, update, and delete files until the application is complete. | Multi-file runnable web app |

### Workspace Tools (Coder Agent)

- `list_files()` — Lists files in the virtual workspace with line counts and byte sizes.
- `read_file(path)` — Reads existing file contents before modifying or wiring references.
- `write_file(path, content)` — Creates or overwrites files with strict relative path validation.
- `delete_file(path)` — Removes obsolete files from the workspace.

## Features

- **Natural-language to working app** — Generate complete HTML, CSS, and JavaScript applications from a plain-English description or starter prompt.
- **Iterative refinement** — Request follow-up edits; the agents read existing files and apply targeted changes.
- **Live sandboxed preview** — Multi-file bundling directly into a sandboxed iframe (`Desktop`, `Tablet`, and `Mobile` viewports).
- **Code explorer & live editor** — Browse, inspect, edit, add, delete, copy, or export generated projects as a `.zip` file.
- **Plan, tasks & execution trace** — Inspect the structured plan, task checklist, and filterable chronological trace of every agent transition and tool call.
- **Interactive Graph Flow view** — Visual state-machine diagram highlighting live node activity and contracts.
- **Local project history** — Generated projects persist in `localStorage` for quick reopening and refinement.
- **Light & dark studio themes** — Built-in dual-theme toggle.
- **Python LangGraph blueprint** — Copyable Python 3.11+ LangGraph reference skeleton in the **About** view.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, JSZip
- **Backend (Local & Node):** Express (`server.ts`) with SSE streaming
- **Serverless Deployment:** Vercel Functions (`api/generate.ts`, `api/health.ts`)
- **AI Orchestration:** `@google/genai` Interactions API (`gemini-helium`) with structured JSON outputs and multi-turn function calling

## Project Structure

```text
├── api/
│   ├── generate.ts         # Vercel streaming serverless endpoint (/api/generate)
│   └── health.ts           # Vercel health check endpoint (/api/health)
├── server/
│   ├── gemini.ts           # Shared server-side Gemini client, retry & error helpers
│   ├── orchestrator.ts     # Planner -> Architect -> Coder workflow engine
│   └── tools.ts            # Virtual filesystem tools & path sanitization
├── src/
│   ├── components/         # TopBar, PipelineRail, PreviewPane, CodePane, PlanPane, TracePane, GraphFlowView, HistoryView, AboutView
│   ├── data/               # Reference Python LangGraph blueprint
│   ├── types/              # Shared TypeScript interfaces
│   ├── utils/              # Preview bundler, localStorage persistence, ZIP exporter
│   ├── App.tsx             # Main workspace state & SSE stream handler
│   ├── index.css           # Tailwind CSS v4 configuration & theme styles
│   └── main.tsx            # React entry point
├── server.ts               # Express + Vite development/production server
├── vercel.json             # Vercel build, rewrite & function timeout config
├── .env.example            # Environment variable template
└── package.json
```

## Local Setup

### Prerequisites

- Node.js 20+
- A Gemini API key

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and add your Gemini API key:

```bash
cp .env.example .env
```

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
```

### 3. Run the development server

```bash
npm run dev
```

The app will be available at `http://localhost:3000`.

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the Express + Vite server via `tsx server.ts` on port `3000`. |
| `npm run build` | Builds the Vite frontend into `dist/` and bundles `server.ts` into `server.js`. |
| `npm run start` | Runs the bundled production Node server (`node server.js`). |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`). |
| `npm run clean` | Removes `dist/` and `server.js`. |

## Deploy to Vercel

1. Push this repository to GitHub.
2. Sign in to [Vercel](https://vercel.com), click **Add New Project**, and import the repository.
3. Add `GEMINI_API_KEY` under **Project Settings → Environment Variables**.
4. Click **Deploy**.

`vercel.json` is pre-configured to build the Vite app (`dist/`), route non-API requests to `index.html`, and run `/api/generate` with a 60-second serverless timeout for multi-agent streaming.

## License

Apache-2.0

# Orchestration Architecture

## Overview

Hivemind is a multi-agent orchestration system that decomposes user tasks into a DAG (Directed Acyclic Graph) of sub-tasks, assigns them to specialized AI agents, and executes them with self-healing, artifact passing, and conflict detection.

## The 5-Phase Pipeline

When a user message arrives, `OrchestratorManager.start_session()` (`orchestrator.py`) routes to `_run_dag_session()`, which follows this pipeline:

### Phase 1: Context Loading
- Loads **project memory** (`.hivemind/` directory) for cross-session continuity
- Reads the **manifest** and **file tree** for codebase awareness
- Injects **lessons learned** from past executions (Reflexion pattern)

### Phase 2: Architect Agent (optional)
- `architect_agent.py` reviews the codebase before planning
- Produces an `ArchitectureBrief` with key files, tech stack, risks, and parallelism hints
- This context is injected into the PM's planning prompt

### Phase 3: PM Agent (Planning)
- `pm_agent.py` is the **Project Manager** — it creates the `TaskGraph`
- Decomposes the user's request into: **Vision → Epics → Tasks**
- Each task has: assigned agent role, dependencies (`depends_on`), context wiring (`context_from`), required artifact types, file scope, and acceptance criteria
- The PM does NOT read or write code — only plans

### Phase 4: DAG Executor (Execution)
- `dag_executor.py` is the execution engine
- Core loop in `_execute_graph_inner()`:
  1. **Finds ready tasks** — tasks whose dependencies are all completed
  2. **Batches them** — separates writers (sequential within overlapping file scopes) from readers (fully parallel)
  3. **Executes concurrently** via `asyncio.wait()`, bounded by a semaphore (`DAG_MAX_CONCURRENT_NODES`)
  4. **Passes artifacts downstream** — completed tasks produce `TaskOutput` with structured artifacts that flow to dependent tasks
  5. **Loops** until all tasks complete, budget exhausts, or deadlock

#### Self-Healing
- **Failure classification** (`contracts.py`) categorizes failures (build error, test failure, timeout, etc.)
- **Smart retry** with different strategies per failure type
- **Remediation tasks** are auto-injected into the DAG when a task fails
- **Dynamic Spawner** (`dynamic_spawner.py`) tries a model cascade (Sonnet → Opus) if the original model fails
- **Deadlock detection** with force-retry of stuck tasks

#### Conflict Prevention
- `FileLockManager` (singleton) provides per-file asyncio locks — writers must acquire locks for their file scope
- Writer agents run sequentially within overlapping file scopes; readers run fully parallel
- `orch_agents.py` handles file-touch extraction and conflict detection

### Phase 5: Memory Update & Summary
- `memory_agent.py` updates project memory from all task outputs
- A summary is returned to the user

## Agent Roles (3 Layers)

Defined in `contracts.py` (`AgentRole` enum):

| Layer | Roles |
|-------|-------|
| **Brain** | PM, Orchestrator, Memory |
| **Execution** | frontend_developer, backend_developer, database_expert, devops |
| **Quality** | security_auditor, test_engineer, reviewer, researcher, ux_critic |

## Typed Contracts

All agents communicate via `TaskInput` → `TaskOutput` (`contracts.py`). No free text parsing — structured Pydantic models with artifact types, failure categories, and validation.

### TaskInput (what an agent receives)
- `id`, `role`, `goal`
- `depends_on` — task IDs that must finish first
- `context_from` — task IDs whose artifacts to inject
- `files_scope` — files this task may touch
- `acceptance_criteria` — "done" conditions
- `required_artifacts` — typed outputs required (API_CONTRACT, SCHEMA, TEST_REPORT, etc.)

### TaskOutput (what an agent returns)
- `task_id`, `status`, `summary`
- `artifacts` — created/modified file paths
- `structured_artifacts` — typed outputs
- `confidence` — agent's self-assessed confidence (0–1)
- `failure_category` / `failure_details` — for remediation

## Cross-Agent Communication

### Blackboard (`blackboard.py`)
Shared memory inspired by the Blackboard architecture pattern:
- Priority-scored notes with time-decay
- Cross-agent queries ("what does the backend team know about X?")
- Automatic conflict detection when agents make contradictory decisions
- Token-budgeted context injection so agents aren't overwhelmed

### Structured Notes (`structured_notes.py`)
Persistence layer underneath the Blackboard. Categories: DECISION, API, SCHEMA, GOTCHA, DEPENDENCY, CONVENTION, TODO, CONTEXT.

### Artifact Flow (`file_output_manager.py`)
Lightweight file-path references instead of lossy text summaries. After each task completes, artifacts are registered; downstream agents receive file references and read actual files.

## Concurrency Model

- **`ProjectExecutionQueue`** (`orchestrator.py`): sequential per project, parallel across projects, bounded by `MAX_CONCURRENT_PROJECTS`
- **Graph ingestion queue**: new user messages queue up if a graph is already executing
- **DAG semaphore**: bounds concurrent task nodes within a single graph
- **Watchdog** (`dag_executor.py`): monitors for stuck/idle agents, kills orphan processes

## Quality Loops

- **Reflexion Engine** (`reflexion.py`): post-execution self-critique — asks a lightweight LLM to critique results before accepting them
- **Review system** (`orch_review.py`): auto-evaluation including test running and auto-retry
- **Experience ledger** (`orch_experience.py`): persistent `.hivemind/.experience.md` for cross-session learning

## Key Files

| Responsibility | Files |
|---|---|
| Orchestration core | `orchestrator.py`, `dag_executor.py` |
| Planning | `pm_agent.py`, `contracts.py` |
| Agent execution | `orch_agents.py`, `agent_runtime.py`, `sdk_client.py` |
| Memory & context | `memory_agent.py`, `blackboard.py`, `structured_notes.py` |
| Artifact flow | `file_output_manager.py`, `contracts.py` |
| Quality gates | `orch_review.py`, `architect_agent.py`, `reflexion.py` |
| Failure recovery | `active_escalation.py`, `orch_watchdog.py`, `dynamic_spawner.py` |
| Configuration | `config.py`, `complexity.py`, `skills_registry.py` |
| State & entry | `server.py`, `state.py` |

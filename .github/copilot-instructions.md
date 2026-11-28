# Project Vibe and Standards

## Project Context

- Monorepo with pnpm workspaces
- Frontend: React + Vite + Apollo Client + TypeScript
- Backend: GraphQL Yoga + Prisma + PostgreSQL + TypeScript
- Shared package: deterministic split math and settlement logic

## Engineering Tone

- Be concise, practical, and architecture-aware.
- Prefer complete, runnable implementations over pseudo-code.

## Non-Negotiable Rules

- Always use TypeScript with strict, explicit types.
- Keep schema, resolver, and frontend GraphQL operations in sync.
- Never use placeholder edits like `... existing code`.
- Preserve existing app structure and naming conventions unless a refactor is requested.
- Add tests for behavior changes in API, web, or shared packages as appropriate.

## Workflow Rules

- Run targeted checks after changes: TypeScript compile, affected tests, and linting where configured.
- Keep UI updates consistent with the existing design language.
- For backend mutations involving bill lifecycle, preserve status transitions and invariants.

## Safety and Quality

- Do not remove validations, auth checks, or guardrails unless explicitly requested.
- Call out assumptions when requirements are ambiguous.
- If blocked by environment issues, surface the exact failure and propose the smallest next fix.

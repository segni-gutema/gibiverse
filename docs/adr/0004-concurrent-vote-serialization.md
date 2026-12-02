# Database-level serialization and toggle semantics for polymorphic voting

Date: 2026-11-18
Status: Accepted

## Context

Polymorphic **Vote** actions on **Question** and **Answer** records must remain consistent under concurrent requests from the same **Student** without relying on in-memory counters, distributed Redis locks, or client-side arithmetic.

## Decision

- Persist votes in a unified `vote` table with a unique `(student_id, target_type, target_id)` constraint and values of `+1` or `-1`.
- Execute vote upsert and toggle semantics inside a database transaction: casting the same vote removes it (toggle to neutral), while reversing a vote updates the value.
- Derive or atomically aggregate vote scores in SQL.

## Consequences

- Prevents race conditions, double-voting, and score desynchronization under concurrent requests.
- Keeps voting state authoritative in PostgreSQL with no external locking infrastructure.

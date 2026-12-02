# Department browsing in course directory and dedicated course details hub

Date: 2026-11-24
Status: Accepted

## Context

Students browsing the academic catalog often think in terms of their major or field of study (e.g., Computer Science, Mathematics, Electrical Engineering). While ADR 0005 removed **Department** from quick-action creation pickers, hiding **Department** from catalog discovery made exploring courses harder.

## Decision

- Restore **Department** filtering and grouping in the **Course** Directory (`/courses`) with cascading **University** and **Department** selectors, text search, and sorting controls.
- Keep quick-action creation pickers (Upload **Course Material** and Ask **Question**) as direct **University**-to-**Course** flows per ADR 0005, and auto-select both when initiated from a **Course** Details page (`/courses/[id]`).

## Consequences

- Students can browse and filter courses by **Department** without slowing down quick contributions.
- Selecting a **University** in `/courses` scopes available **Department** options and resets incompatible selections.

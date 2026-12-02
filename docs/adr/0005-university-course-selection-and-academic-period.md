# University-first course selection, description removal, and unified academic period

Date: 2026-11-21
Status: Accepted

## Context

Navigating academic departments in quick-action pickers added unnecessary friction when uploading **Course Material** or asking a **Question**. Additionally, optional descriptions on **Course Material** were rarely used, and separate `year` and `semester` fields complicated filtering and validation.

## Decision

- Use direct **University**-to-**Course** selection in quick upload and **Question** creation pickers, adding a first-class `university_id` foreign key on `course` while retaining `department_id` as an internal grouping hierarchy.
- Remove the `description` field from **Course Material** storage and UI.
- Combine separate `year` and `semester` fields into a single `academic_period` field formatted as `<YYYY>/<YYYY> semester <1|2>` or `<YYYY>/<YYYY> summer`, validated via regex and curated options.

## Consequences

- Faster, simpler upload and **Q&A** creation workflows.
- Cleaner **Course Material** metadata and consistent **Academic Period** filtering.

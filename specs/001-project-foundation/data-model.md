# Data Model: Project Foundation

**Date**: 2026-08-23 | **Feature**: 001-project-foundation

Foundation keeps persistence minimal; business entities arrive in Phases 2+.

## Entities

### ApplicationSetting

| Field       | Type    | Constraints                   |
| ----------- | ------- | ----------------------------- |
| id          | int     | PK, autoincrement             |
| key         | string  | unique, not null              |
| value       | string  | nullable (null = use default) |
| description | string  | not null                      |
| isSensitive | boolean | default false                 |

Purpose: startup configuration (window behavior, log level). Invalid/missing values fall back to documented defaults with a logged warning (FR-008).

### LogEntry

| Field     | Type                        | Constraints                                                 |
| --------- | --------------------------- | ----------------------------------------------------------- |
| id        | int                         | PK, autoincrement                                           |
| timestamp | datetime                    | not null, indexed                                           |
| severity  | enum(INFO/WARN/ERROR/FATAL) | not null                                                    |
| message   | string                      | not null                                                    |
| context   | json                        | nullable (correlation ids, module names; secrets forbidden) |

Purpose: durable diagnostics (FR-009). File-based logging may complement DB entries; both share the same structured shape.

## Integrity Rules

- First-run initialization wrapped in transactions; marker row records completion state so interruptions are detectable (FR-006).
- No cascading relationships exist yet; schema baseline establishes the migration framework only.

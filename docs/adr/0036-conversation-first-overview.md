# ADR 0036 · Start with a question and keep the audience visible

2026-12-23 · Local implementation, pending product review. Amends the presentation order in [ADR 0035](0035-weekly-overview.md). Its date, revalidation, access and task rules still apply.

## Context

The person opening Kompass may want to reflect alone, talk to someone, or jump straight to the day. A group can include friends or several household members. Membership alone does not identify a partner.

## Decision

Keep one overview destination and a separate workspace selector. Use [one typed map](../../apps/web/src/destinations.ts) for the workspace links in the main menu and the overview directories. Keep account and membership management outside workspace tools. Label the existing publication page **Delade reflektioner**. The guide points to the existing weekly and period review screens. Wait for a real history flow before promising one.

The first question opens no editor automatically. In Samlad vy the first exercise belongs to Mitt liv. With one group a separate action names the group and opens its existing compass conversation. With multiple groups the person chooses a named weekly conversation. In a group, exercises and the weekly guide are group activities. Show the audience before contributions. Opening the overview or following an invitation to a conversation must not publish, start a draft or copy answers.

Render mission summaries once, then the current week's priorities with their source and a link for the same Monday. Follow with the agenda, editable checklist and a smaller weekly summary. Leave quick capture available from the top. Keep sheet-like directories below everyday content. Narrow layouts follow document order.

## Data boundary and consequences

Keep existing session, workspace authorization and personal defaults. Reuse the weekly responses already loaded for the agenda. Add only ordered priority titles to the overview's per-workspace projection. Exclude priority reasons, identifiers and references, weekly reflection and guide contributions. Primary focus and recovery follow ADR 0035. The underlying weekly API still returns a broader authorized response. A narrower server representation remains an option if payloads grow.

No schema, persistence, API, backend, infrastructure or migration change. Rollback restores the previous frontend bundle without modifying any stored content. Existing group content remains visible to all authorized group members. A future personal check-in needs its own recipient-specific read and revocation path. The current conversation entry point makes no claim to collect, share or measure wellbeing.

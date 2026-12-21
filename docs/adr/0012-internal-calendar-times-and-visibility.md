# ADR 0012: Internal calendar times and visibility

Status: accepted after independent source review; final regression verification and delivery in progress.

## Decision

Add a workspace-owned internal calendar before introducing recurring series. Events, date-only planned tasks and milestones share day/week/month views. Participant names describe collaboration; they neither grant access to personal content nor restrict visibility within a group. Current workspace authorization, composite references, optimistic versions and the existing workspace lock apply to every operation and coherent projection. Participant INSERT policy also requires a current member or personal owner; unchanged recorded rows remain readable after departure. Edits insert only new links and delete explicitly removed ones, preserving old names without re-admitting departed members.

All-day events retain civil dates with an exclusive end; the form presents an inclusive last day. Timed events retain entered local time, named time zone, an elapsed-minute duration, explicit overlap choice and authoritative resolved UTC instants. A metadata-only edit reuses stored instants. Editing temporal fields explicitly resolves them again. A future timezone-data change must not silently move an already stored appointment.

Resolve times on the server with the pinned `@js-temporal/polyfill` 0.5.1. The current Node runtime reports native Temporal as undefined. The library provides calendar and time-zone operations without adding a calendar UI framework or browser dependency. Temporal distinguishes wall-clock time from exact time and offers explicit disambiguation; see the [TC39 time-zone documentation](https://tc39.es/proposal-temporal/docs/timezone.html), [ZonedDateTime API](https://tc39.es/proposal-temporal/docs/zoneddatetime.html) and [polyfill project](https://github.com/js-temporal/temporal-polyfill). Version 0.5.1 was verified through the package registry on 2026-12-21.

For user-entered events, reject a nonexistent local time under every overlap choice. Reject an ambiguous local time by default; explicitly choosing the earlier or later occurrence resolves it. Durations are elapsed minutes, not wall-clock subtraction. Civil days use the union of their real instant intervals, partitioned at offset transitions. A rollback just after midnight can briefly enter the next date and then return to the preceding date, so two midnight boundaries alone are insufficient. Skipped dates have no timed intervals. Date-only range arithmetic never assumes a time-zone day has 24 elapsed hours.

Queries are bounded to 42 civil dates and 1000 projected records, with an explicit range error instead of truncation. All-day spans are at most 31 dates and timed durations at most 1440 minutes. Archived events remain available only in the explicit selected-period restoration controls; the normal calendar hides them. Drafts remain private/in-memory, stable through transient revalidation and cleared on actual denial or scope change.

## Consequences

The server depends on the pinned maintained polyfill and the runtime's timezone data. Store exact instants and record behavior tests across Stockholm, Lord Howe, Kolkata, Santiago and Apia to make assumptions visible. These tests are functional calendar checks, not predictions of future legislative time-zone rules. The server formats display-local endpoints and their UTC offsets in the persisted workspace zone, and discloses a differing source zone. Receiving DTO validation never asks the browser to recognize a server-supported zone; browser and server timezone databases may differ. The server supplies up to 42 civil-day interval lists, and the browser compares exact instants without shipping a second timezone engine. See Temporal’s documented `getTimeZoneTransition` semantics in the linked ZonedDateTime API.

Recurrence, exceptions, notifications, ICS and external account connections are later slices. This calendar alone does not complete epic 6.2 or authorize hosted beta, paid AWS resources or production deployment. Existing hosted operational gates and the need for a manual assistive-technology audit remain.

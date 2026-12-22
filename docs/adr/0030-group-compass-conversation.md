# ADR 0030 · Group compass conversation

Accepted on 2026-12-22 for the first slice of INTEGRATION-01. Extends [ADR 0028](0028-guided-compass-exercises.md) and [ADR 0029](0029-everyday-exercises.md).

## Decision

Use the group mission exercise for a shared conversation. A group has one versioned mission draft and a history of completed conversations. The personal mission exercise stays separate. With one group, show a named shortcut from the combined overview. With multiple groups, each group card leads to that group's exercises. Display the audience before editing and beside progress on later steps.

Start with a short individual reflection away from the screen. Record only agreed thoughts. The shared form never fetches members' private responses. All current and future group members can read the group history. Either member can continue after an explicit save. The existing optimistic concurrency check applies. This is a conversation aid with no separate voting or approval requirement.

Keep the five original mission questions in their original positions as optional prompts. The single entry uses more for the shared dream, title and meaning for the mission, aspiration for the priority, less for what can wait, and progress for the follow-up. Keep the existing nextAction and any previous reflection. No schema change or rewriting of completed sessions.

## Explicit follow-through

Finishing records the conversation. A separate action can transfer the title and statement to the group's versioned compass. Replacing an active mission still requires confirmation. When the members choose to use a priority as a goal, show an editable preview with the priority as title, the mission heading as motivation and the first action as description. Submit only on confirmation through the ordinary workspace goal endpoint. The goal is qualitative and planned. It does not create calendar entries, reminders or tasks. The check for a matching active title helps avoid an accidental duplicate in the current view. It is not a transactional uniqueness guarantee.

## Travel sheet

The empty Swedish HTML sheet is a standalone resource with embedded styles and local text export. It has no account, analytics, backend, persistence or automatic import. Users can download the empty document before travelling. Input is transient and the optional file is plaintext. The people with access to the saved file can read its contents. Use a trusted device. No service worker caches authenticated data.

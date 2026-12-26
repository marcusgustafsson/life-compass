# Product vision

## Next generation · 2026-12-23

Samtid helps people understand themselves and one another, then decide what to make room for in everyday life. Start with wellbeing, needs and voluntary conversation. A person alone can reflect privately. A household can choose a shared direction, protect time together, plan one small change and return to it later. Success can be a better conversation or a decision to rest.

Follow **Förstå → Reflektera → Prioritera → Planera → Genomföra → Följa upp**. Protect the distinction between an individual answer, an answer deliberately shared with a named person and an agreement written together. Avoid scores for life or relationships, performance comparisons and pressure to check in.

The [next-generation plan](../DEVELOPMENT_PLAN.md) sets the active sequence and review gates. The original annual-planning MVP below records the starting point. Existing features and historical records remain in scope for regression protection.

## Original MVP purpose

Help individuals and groups of family or friends choose how to spend their time, energy and resources. The organizing relationship is vision → values and roles → long-term goals → annual direction → quarterly priorities → weekly planning → daily action → reflection.

A useful outcome is a clearer decision or meaningful conversation, not a higher productivity score. Qualitative goals and rest are first-class. Users can change plans without being punished for changing circumstances.

## Initial audience

Two adults each have a private workspace and voluntarily collaborate in a separate group workspace. The model supports more people, several groups and independent personal plans. Children, guardianship and age-specific access are outside the first release and require their own policy design.

## First product milestone (MVP)

1. Account, minimal onboarding, personal workspace, group workspace, invitation and membership lifecycle.
2. Personal/shared/combined dashboard with a small fixed selection of authorized information.
3. Configurable life areas, values, roles and mission; independent personal and group Life Compasses.
4. Life Wheel assessments with qualitative reflection, history and deliberate sharing of a selected snapshot.
5. Annual plans by workspace and year: vision, theme, priorities, quarterly direction, foundational goals and milestones.
6. Accessible Year Wheel plus timeline/month detail; clear milestone progress and goal-specific metrics.
7. Monthly/quarterly/annual reviews with explicit review periods and immutable snapshots.

The MVP is the completed annual-planning journey through phase 5. A local engineering preview is not an MVP. A hosted private beta additionally requires the relevant phase 8 operational/security gates, export and deletion, recovery verification and consent controls.

## MVP acceptance scenario

Two fictional adults create independent private plans and one intentionally shared plan. One records a Q1 review in April. Changing a milestone afterward leaves the recorded review unchanged. A third, unrelated user cannot read, modify or infer the plans. Switching workspace/year updates every view without displaying stale private data. Both adults can complete this journey on mobile and with keyboard navigation.

## Subsequent releases

Phase 6 connects direction to tasks, projects, weekly planning, an internal calendar and recurring work. Phase 7 adds manual finance, dreams and lightweight travel. Phase 9 adds scoped ICS then calendar synchronization. Phase 10 adds optional AI with explicit consent. Bank connections, enterprise project management, advanced dashboard customization and broad offline editing are excluded from the MVP.

## Product decisions

- Keep annual planning central; introduce only the goal types needed for it first.
- A combined overview is a read projection, never a new workspace or an automatic merge of private plans into a shared one.
- Reduce dashboard density: next priorities, near milestones, current direction and last reflection. Add widgets as their domains become useful.
- Initially share an explicit copy of selected assessment content, with provenance and no live private references. Show the selected content before confirmation; never include private notes implicitly.
- PWA installation can precede offline data. The first service worker must not cache authenticated API responses.

## Open product choices

Validate default life-area suggestions, annual-review prompts and the proposed navigation with the user at the first UI checkpoint. Choose a monthly cloud budget and recovery targets before deployment. These do not block local development.

## Group sharing decision

Accounts may join multiple groups through email-bound invitations. Personal content stays private by default; explicitly shared personal content is read-only for recipients, while group-owned content is edited collaboratively. The accounts/groups slice creates membership and workspaces only; sharing controls arrive with the relevant content modules.

import { readFamilyYear, readRecurringYear } from './family';
import type pg from 'pg';
import { withActor } from './groups';
import { readPlan, readGoals } from './annual';
import { readCompassItems, workspaceAssignees } from './planning';
import { milestoneProjection } from './milestones';
import { contributions, reviews } from './annual-reviews';
export function createAnnualViewStore(pool: pg.Pool) {
  return {
    goals(actor: string, w: string) {
      return withActor(pool, actor, async (c) => {
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        return {
          goals: await readGoals(c, w),
          areas: await readCompassItems(c, w),
          assignees: await workspaceAssignees(c, w),
        };
      });
    },
    read(actor: string, w: string, year: number) {
      return withActor(pool, actor, async (c) => {
        // The same lock as content writes pairs the accepted plan version with every
        // visible resource. No independent child query can retain an older state.
        await c.query('SELECT kompass.lock_content_workspace($1)', [w]);
        const plan = await readPlan(c, w, year),
          instant = new Date();
        return {
          plan,
          recurringEvents: await readRecurringYear(c, w, year),
          familyEvents: await readFamilyYear(c, w, year),
          goals: plan ? await readGoals(c, w, plan.id) : [],
          allGoals: await readGoals(c, w),
          assignees: await workspaceAssignees(c, w),
          areas: await readCompassItems(c, w),
          milestoneData: plan
            ? await milestoneProjection(c, w, plan, instant)
            : null,
          reviewData: plan
            ? {
                reviews: await reviews(c, w, plan.id),
                contributions: await contributions(c, w, plan.id),
              }
            : { reviews: [], contributions: [] },
        };
      });
    },
  };
}

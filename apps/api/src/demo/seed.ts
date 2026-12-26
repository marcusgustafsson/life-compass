import { seedDashboard } from './dashboard';
import { seedFinancePlanning } from './finance-planning';
import { request } from '@playwright/test';
import { z } from 'zod';
import {
  developmentDemoAccount,
  groupSchema,
  groupDetailSchema,
} from '../../../../packages/contracts/src/accounts';
import {
  compassSchema,
  compassItem,
  sharedCopies,
  sharedCopy,
} from '../../../../packages/contracts/src/planning';
import { DemoClient } from './client';
import { seedWorkspace } from './workspace';
export const demoAccount = developmentDemoAccount;
export const demoFriend = {
  email: 'sam.demo@kompass.test',
  displayName: 'Sam Demo',
};
const groupName = 'Vardagslaget · Demo',
  marker = 'Det här är en demo';
export function localDemoOrigin(value: string) {
  const url = new URL(value);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw new Error('Demo setup requires a loopback origin');
  return url.origin;
}
export async function seedDemo(
  value: string,
  progress: (message: string) => void = () => {},
) {
  const origin = localDemoOrigin(value),
    http = await request.newContext(),
    friendHttp = await request.newContext();
  try {
    const client = new DemoClient(http, origin),
      actor = await client.login(demoAccount),
      workspaceId = actor.personalWorkspaceId;
    const groups = await client.get('/api/groups', z.array(groupSchema));
    let group = groups.find((row) => row.name === groupName);
    const compass = await client.get(
      '/api/workspaces/' + workspaceId + '/compass',
      compassSchema,
    );
    if (
      compass.items.some(
        (row) => row.kind === 'principle' && row.title === marker,
      )
    ) {
      await seedDashboard(client, workspaceId, false);
      if (group) await seedDashboard(client, group.workspaceId, true);
      await seedFinancePlanning(client, workspaceId);
      if (group) await seedFinancePlanning(client, group.workspaceId);
      progress('Befintlig demo behålls, inklusive dina ändringar.');
      return {
        workspaceId,
        groupWorkspaceId: group?.workspaceId ?? null,
        reused: true,
      };
    }
    progress('Skapar demoidentiteter och gemensam grupp.');
    if (!group) {
      const created = await client.post(
        '/api/groups',
        { name: groupName },
        z.object({ id: z.string() }),
      );
      group = await client.get('/api/groups/' + created.id, groupDetailSchema);
    }
    const friend = new DemoClient(friendHttp, origin),
      friendActor = await friend.login(demoFriend);
    const members = await client.get(
      '/api/groups/' + group.id,
      groupDetailSchema,
    );
    if (!members.members.some((row) => row.userId === friendActor.id)) {
      const invite = await client.post(
        '/api/groups/' + group.id + '/invitations',
        { email: demoFriend.email },
        z.object({ url: z.string() }),
      );
      const token = new URL(invite.url).pathname.split('/').at(-1)!;
      await friend.post(
        '/api/invitations/' + token + '/accept',
        {},
        z.object({ id: z.string() }),
      );
    }
    progress(
      'Fyller Alex privata planering, kalender, reflektioner och ekonomi.',
    );
    const personal = await seedWorkspace(client, workspaceId, false);
    progress('Fyller gruppens gemensamma arbetsyta.');
    await seedWorkspace(client, group.workspaceId, true);
    const shared = await client.get(
      '/api/workspaces/' + group.workspaceId + '/shared',
      sharedCopies,
    );
    if (
      !shared.copies.some((row) => row.title === 'Det jag vill dela med laget')
    )
      await client.post(
        '/api/workspaces/' +
          workspaceId +
          '/assessments/' +
          personal.assessment.id +
          '/share',
        {
          destinationWorkspaceId: group.workspaceId,
          expectedAuthorName: demoAccount.displayName,
          title: 'Det jag vill dela med laget',
          areaIds: personal.areas.slice(0, 2).map((row) => row.id),
          fields: ['satisfaction', 'desired'],
        },
        sharedCopy,
      );
    const friendRoot = '/api/workspaces/' + friendActor.personalWorkspaceId;
    const friendCompass = await friend.get(
      friendRoot + '/compass',
      compassSchema,
    );
    if (!friendCompass.items.some((row) => row.kind === 'mission'))
      await friend.post(
        friendRoot + '/compass',
        {
          kind: 'mission',
          title: 'Sams privata riktning',
          description: 'Den här fiktiva anteckningen är bara synlig för Sam.',
          desired: '',
          principles: '',
        },
        compassItem,
      );
    const invitations = await client.get(
      '/api/groups/' + group.id + '/invitations',
      z.array(z.object({ email: z.string(), status: z.string() })),
    );
    if (
      !invitations.some(
        (row) =>
          row.email === 'kim.demo@kompass.test' && row.status === 'pending',
      )
    )
      await client.post(
        '/api/groups/' + group.id + '/invitations',
        { email: 'kim.demo@kompass.test' },
        z.object({ id: z.string(), url: z.string() }),
      );
    await client.post(
      '/api/workspaces/' + workspaceId + '/compass',
      {
        kind: 'principle',
        title: marker,
        description:
          'Alla personer, planer och belopp är påhittade. Utforska sambanden mellan riktning, mål, veckoplanering och reflektion. Prova gärna att ändra innehållet.',
        desired: 'Förstå hur Samtid fungerar.',
        principles:
          'Din privata arbetsyta och gruppens gemensamma innehåll är separata.',
      },
      compassItem,
    );
    await seedFinancePlanning(client, workspaceId);
    await seedFinancePlanning(client, group.workspaceId);
    await seedDashboard(client, workspaceId, false);
    await seedDashboard(client, group.workspaceId, true);
    progress('Demodata klara.');
    return { workspaceId, groupWorkspaceId: group.workspaceId, reused: false };
  } finally {
    await Promise.all([http.dispose(), friendHttp.dispose()]);
  }
}

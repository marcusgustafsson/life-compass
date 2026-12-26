import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Select } from '@kompass/design-system';
import type { Session } from '@kompass/contracts/accounts';
import type { WorkspaceView } from '../workspace-navigation';
import { PartnerWheel } from './partner-wheel';
import { c } from './comparison-messages';
import css from './comparison.module.css';
import type { ReactNode } from 'react';

export function WheelViews({
  id,
  session,
  view,
  children,
}: {
  id: string;
  session: Session;
  view: WorkspaceView;
  children: ReactNode;
}) {
  const [params] = useSearchParams();
  const personal = session.user!.personalWorkspaceId;
  const [chosen, setChosen] = useState('');
  const groups = view.available.filter((g) => g.kind === 'group');
  const group =
    id !== personal
      ? id
      : groups.length === 1
        ? groups[0]!.id
        : groups.find((g) => g.id === chosen)?.id;
  const requested = params.get('view');
  const mode =
    id === personal
      ? 'mine'
      : requested === 'partner' || requested === 'compare'
        ? requested
        : 'group';
  const groupPath = '/workspaces/' + group + '/wheel';
  return (
    <>
      {(id !== personal || groups.length > 0) && (
        <div className={css.switcher}>
          {id === personal && groups.length > 1 && (
            <Select
              label={c.groupChoice}
              value={group ?? ''}
              onChange={(event) => setChosen(event.target.value)}
            >
              <option value="">{c.pickGroup}</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name + ' · ' + g.id.slice(0, 8)}
                </option>
              ))}
            </Select>
          )}
          {group && (
            <nav aria-label={c.nav} className={css.nav}>
              {(['mine', 'partner', 'compare', 'group'] as const).map((key) => (
                <Link
                  key={key}
                  aria-current={mode === key ? 'page' : undefined}
                  to={
                    key === 'mine'
                      ? '/workspaces/' + personal + '/wheel'
                      : key === 'group'
                        ? groupPath
                        : groupPath +
                          '?view=' +
                          key +
                          (params.get('audience') === 'direct'
                            ? '&audience=direct'
                            : '')
                  }
                >
                  {c[key]}
                </Link>
              ))}
            </nav>
          )}
        </div>
      )}
      {mode === 'partner' || mode === 'compare' ? (
        <PartnerWheel
          key={mode}
          mode={mode}
          id={id}
          actor={session.user!.id}
          personal={personal}
        />
      ) : (
        children
      )}
    </>
  );
}

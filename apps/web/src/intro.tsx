import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Button } from '@kompass/design-system';
import { Icon, type IconName } from './ui/icon';
import { HelpSteps } from './help-steps';
import type { Guide } from './messages/help';
import { chapters, intro as t, order, type Topic } from './messages/intro';
import css from './intro.module.css';

type Guidance = {
  guide: Guide | undefined;
  tips: boolean;
  setTips: (value: boolean) => void;
  open: (topic: Topic) => void;
};
const Context = createContext<Guidance | null>(null);
export const useGuidance = () => useContext(Context);

export function GuidanceProvider({
  children,
  guide,
  group = false,
}: {
  children: ReactNode;
  guide?: Guide | undefined;
  group?: boolean;
}) {
  const [tips, setTips] = useState(false);
  const [first, setFirst] = useState<Topic | null>(null);
  return (
    <Context.Provider value={{ guide, tips, setTips, open: setFirst }}>
      {children}
      {first && (
        <Tour first={first} group={group} dismiss={() => setFirst(null)} />
      )}
    </Context.Provider>
  );
}

export function GuideButton({
  topic = 'workspace',
  label,
  compact = false,
}: {
  topic?: Topic;
  label?: string;
  compact?: boolean;
}) {
  const guidance = useGuidance();
  if (!guidance) return null;
  return (
    <button
      type="button"
      className={label ? css.info : compact ? css.compact : css.start}
      aria-haspopup="dialog"
      aria-label={label ? t.about(label) : t.title}
      onClick={(event) => {
        event.currentTarget.focus({ preventScroll: true });
        guidance.open(topic);
      }}
    >
      <Icon name={label ? 'help' : 'compass'} />
      {!label && t.title}
    </button>
  );
}

export function TipsOption() {
  const guidance = useGuidance();
  const id = useId();
  if (!guidance) return null;
  return (
    <div className={css.option}>
      <label>
        <input
          type="checkbox"
          checked={guidance.tips}
          aria-describedby={id}
          onChange={(e) => guidance.setTips(e.currentTarget.checked)}
        />
        {t.tips}
      </label>
      <small id={id}>{t.lifetime}</small>
    </div>
  );
}

function Tour({
  first,
  group,
  dismiss,
}: {
  first: Topic;
  group: boolean;
  dismiss: () => void;
}) {
  const [index, setIndex] = useState(order.indexOf(first));
  const chapter = chapters(group)[order[index]!];
  const last = index === order.length - 1;
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const stepId = useId();
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  useLayoutEffect(() => {
    heading.current!.focus({ preventScroll: true });
    heading.current!.parentElement!.scrollTop = 0;
    dialog.current!.scrollTop = 0;
  }, [index]);
  return (
    <dialog
      ref={dialog}
      className={css.dialog}
      aria-label={t.title}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
    >
      <header>
        <span>
          <Icon name="compass" />
          {t.title}
        </span>
        <button type="button" aria-label={t.close} onClick={dismiss}>
          <span aria-hidden="true">×</span>
        </button>
      </header>
      <div className={css.progress} aria-hidden="true">
        {order.map((topic, i) => (
          <span key={topic} data-filled={i <= index} />
        ))}
      </div>
      <div className={css.content}>
        <div id={stepId} className={css.step}>
          {t.step(index + 1, order.length)}
        </div>
        <h2 tabIndex={-1} ref={heading} aria-describedby={stepId}>
          {chapter.title}
        </h2>
        <p>{chapter.lead}</p>
        <div className={css.example}>
          <strong>{t.example}</strong>
          {chapter.example}
        </div>
        <dl key={index}>
          {chapter.items.map(([icon, item, description]) =>
            typeof item === 'string' ? (
              <div key={item}>
                <dt>
                  <Icon name={icon} />
                  {item}
                </dt>
                <dd>{description}</dd>
              </div>
            ) : (
              <ChapterItem
                key={item.title}
                icon={icon}
                guide={item}
                description={description}
              />
            ),
          )}
        </dl>
        {last && <TipsOption />}
      </div>
      <footer>
        {index > 0 && (
          <button
            type="button"
            className={css.back}
            onClick={() => setIndex(index - 1)}
          >
            {t.previous}
          </button>
        )}
        <Button onClick={() => (last ? dismiss() : setIndex(index + 1))}>
          {last ? t.done : t.next}
          {!last && <Icon name="arrow" />}
        </Button>
      </footer>
    </dialog>
  );
}

function ChapterItem({
  icon,
  guide,
  description,
}: {
  icon: IconName;
  guide: Guide;
  description: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (expanded) row.current?.scrollIntoView({ block: 'nearest' });
  }, [expanded]);
  return (
    <div ref={row}>
      <dt>
        <button
          type="button"
          className={css.expand}
          aria-label={t.about(guide.title)}
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded(!expanded)}
        >
          <Icon name={icon} />
          {guide.title}
          <span aria-hidden="true">{expanded ? '−' : '+'}</span>
        </button>
      </dt>
      <dd>{description}</dd>
      <dd id={id} className={css.details} hidden={!expanded}>
        {expanded && <HelpSteps guide={guide} />}
      </dd>
    </div>
  );
}

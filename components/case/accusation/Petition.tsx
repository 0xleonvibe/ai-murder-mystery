'use client';

import { useRef, type ReactNode, type Ref } from 'react';

import { feedback, Icon, Portrait, Rule, Sheet, useStage, Words } from '@/components/kit';
import { cn } from '@/lib/utils';
import type { Id } from '@/types/case';

import { useKeptInSight } from '../finale/useKeptInSight';
import { VanishingHead } from '../finale/VanishingHead';
import { useView } from '../useView';
import { blankLabels, type Blank, type Draft } from './draft';
import './Petition.css';

/** More letters than this are set smaller. */
const LONG_NAME = 6;

interface PetitionProps {
  draft: Draft;
  /** The blank being filled in. */
  open: Blank | null;
  onOpen: (blank: Blank) => void;
  /** Where the photograph goes. */
  frameRef: Ref<HTMLSpanElement>;
  /** Whose photograph is on its way there. */
  arriving?: Id;
  /** Whose words these are. */
  signature: string;
  /** What lies on the signature: the empty square, the seal on its way, its impression. */
  seal: ReactNode;
  footer: ReactNode;
  /** Only the blanks: the rest of the form is covered by what there is to choose from. */
  folded: boolean;
  readOnly: boolean;
}

/** 结案呈文: the official form in which the detective names the culprit, and signs under the same oath as everybody else. */
export function Petition({ draft, open, onOpen, frameRef, arriving, signature, seal, footer, folded, readOnly }: PetitionProps) {
  const { code, assets, suspects, accusationForm, case: { theme, title } } = useView();
  const { layout } = useStage();
  const labels = blankLabels(theme);
  const culprit = suspects.find(({ id }) => id === draft.culprit);
  const chosen = (options: { id: Id; text: string }[] = [], id?: Id) => options.find(option => option.id === id)?.text;
  const row = { open, onOpen, readOnly };
  const head = (
    <header className="petition-head">
      <p className="printed">呈字第 {code} 号</p>
      <h1><span className="woodtype">结案呈文</span></h1>
      <Rule />
    </header>
  );
  const end = !folded && (
    <div className="petition-foot">
      <div className="petition-end">
        <p className="petition-oath woodtype"><span>以上所述，</span><span>句句属实。</span></p>
        <p className="petition-signature"><span className="printed">侦探</span><b>{signature}</b></p>
        {seal}
      </div>
      {footer}
    </div>
  );
  return (
    <Sheet flow column struck={readOnly} label="结案呈文" className="petition" footer={end}>
      {/* In `short` it keeps the blanks away from the plate. */}
      {layout === 'short' ? head : <VanishingHead>{head}</VanishingHead>}
      <p className="petition-case"><b><Words text={title} /></b>一案，<span>现已查明：</span></p>
      <div className="petition-form">
        <Row blank="culprit" label={labels.culprit} value={culprit?.name} {...row}>
          <span ref={frameRef} className="petition-frame">
            {!culprit && <span className="petition-void dashed"><span>贴照片</span></span>}
            {[draft.culprit, arriving].map(id => id && <Portrait key={id} sprites={assets?.sprites[id]} tilt={-2} className={cn(id === arriving && 'opacity-0')} />)}
          </span>
          {culprit && (
            <span key={culprit.id} className="petition-name" data-long={culprit.name.length > LONG_NAME || undefined}>
              <span className="woodtype"><Words text={culprit.name} /></span><small><Words text={culprit.title} /></small>
            </span>
          )}
        </Row>
        <Row blank="method" label={labels.method} value={chosen(accusationForm?.methods, draft.method)} {...row} />
        <Row blank="motive" label={labels.motive} value={chosen(accusationForm?.motives, draft.motive)} {...row} />
      </div>
    </Sheet>
  );
}

interface RowProps {
  blank: Blank;
  label: string;
  value?: string;
  open: Blank | null;
  onOpen: (blank: Blank) => void;
  readOnly: boolean;
  children?: ReactNode;
}

const EMPTY: Record<Blank, string> = { culprit: '还没指认', method: '怎么做到的？', motive: '为什么要这么做？' };

/** One blank of the form. Tapping it brings back what there was to choose from. */
function Row({ blank, label, value, open, onOpen, readOnly, children }: RowProps) {
  const active = open === blank;
  const row = useRef<HTMLButtonElement>(null);
  // On a small screen the form is higher than what is seen of it, and that gets less when there is a lot to choose from.
  useKeptInSight(active, () => row.current!);
  return (
    <button
      ref={row}
      type="button"
      className="petition-row"
      data-blank={blank}
      data-empty={value === undefined || undefined}
      aria-expanded={active}
      aria-label={`${label}：${value ?? '空着'}`}
      disabled={readOnly}
      onClick={() => { feedback('page'); onOpen(blank); }}
    >
      <span className="petition-label">{label}</span>
      <span className="petition-value">
        {children}
        {(blank !== 'culprit' || !value) && <span key={value} className="petition-written">{value ?? EMPTY[blank]}</span>}
      </span>
      {value !== undefined && <Icon name="pencil" className="petition-pencil" />}
    </button>
  );
}

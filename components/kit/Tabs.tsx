'use client';

import { createContext, use, useRef, type KeyboardEvent } from 'react';

import { Dab } from './Dab';
import { feedback } from './feedback';

interface Tab<K extends string = string> {
  id: K;
  label: string;
  count?: number;
  fresh?: boolean;
}

/** Id of the page they belong to. The label of the one that is open gets the same with `-tab` at the end. */
export const TabbedPage = createContext<string | undefined>(undefined);

interface TabsProps<K extends string> {
  /** Names the group for screen readers. */
  label: string;
  tabs: readonly Tab<K>[];
  current: K;
  onSelect: (id: K) => void;
}

/**
 * 口取纸: index labels stuck to the edge of a page. In the `tabs` slot of a <Sheet> they find the right edge
 * themselves; anywhere else they stand in a row, to be placed right above the page.
 */
export function Tabs<K extends string>({ label, tabs, current, onSelect }: TabsProps<K>) {
  const list = useRef<HTMLDivElement>(null);
  const page = use(TabbedPage);
  const select = (id: K) => {
    if (id !== current) feedback('page');
    onSelect(id);
  };
  const step = (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const next = (tabs.findIndex(tab => tab.id === current) + by + tabs.length) % tabs.length;
    select(tabs[next].id);
    (list.current?.children[next] as HTMLElement | undefined)?.focus();
  };
  return (
    <div ref={list} role="tablist" aria-label={label} className="tabs" onKeyDown={step}>
      {tabs.map(tab => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          className="tab"
          aria-selected={tab.id === current}
          tabIndex={tab.id === current ? 0 : -1}
          {...(page && tab.id === current && { id: `${page}-tab`, 'aria-controls': page })}
          onClick={() => select(tab.id)}
        >
          <span className="tab-label">
            <span>{tab.label}</span>
            {tab.count !== undefined && <span className="tab-count"><span className="sr-only">，</span>{tab.count}<span className="sr-only"> 件</span></span>}
          </span>
          {tab.fresh && <Dab />}
        </button>
      ))}
    </div>
  );
}

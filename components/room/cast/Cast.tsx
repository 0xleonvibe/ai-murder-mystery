'use client';

import { useState, type CSSProperties, type MouseEvent } from 'react';

import { feedback, isFigureAt, Paper, Sprite, useStage } from '@/components/kit';
import type { Person } from '@/lib/client/classic/cast';
import { cn } from '@/lib/utils';

import './cast.css';

interface CastProps {
  /** Names the group for screen readers. */
  label: string;
  people: readonly Person[];
  /** Who stands in the light, with a name in front. Left out: everybody, and without names as long as they have faces. */
  lit?: readonly string[];
  /** Everybody can be touched where they are seen. */
  onPick?: (id: string) => void;
  /** What that does, for screen readers: 「私下问」. The name follows. */
  action?: (person: Person) => string;
  /** There is no sheet that takes up most of an upright screen. */
  whole?: boolean;
  className?: string;
}

/** As many as fit next to each other. More of them stand in two rows, like in a group photograph. */
const ONE_ROW = 4;
const IN_THE_DARK = 0.66;

/** Everybody side by side in the dark, in the room a <Sheet> leaves. */
export function Cast({ label, people: everybody, lit, onPick, action, whole, className }: CastProps) {
  const { layout } = useStage();
  // Whoever has no portrait stands behind: a dark shape in front would hide a face.
  const people = everybody.toSorted((a, b) => Number(!!a.portrait) - Number(!!b.portrait));
  const [touched, setTouched] = useState<string>();
  const inLight = ({ id }: Person) => !lit || lit.includes(id);
  const rows = people.length > ONE_ROW ? 2 : 1;
  const behind = Math.ceil(people.length / rows);

  const pick = (event: MouseEvent<HTMLElement>) => {
    feedback('tap');
    onPick?.(whoIsAt(event, people));
  };
  const release = () => setTouched(undefined);
  const handlers = onPick && { onClick: pick, onPointerDown: (event: MouseEvent<HTMLElement>) => setTouched(whoIsAt(event, people)), onPointerUp: release, onPointerLeave: release, onPointerCancel: release };

  const placeOf = (i: number) => {
    const inFront = i >= behind;
    return { '--row': inFront ? 1 : 0, '--slots': inFront ? people.length - behind : behind, '--slot': inFront ? i - behind : i } as CSSProperties;
  };
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('classic-cast', onPick && 'cursor-pointer', className)}
      data-heads={(layout === 'tall' && !whole) || undefined}
      data-rows={rows}
      data-pair={people.length - behind === 2 || undefined}
      data-faceless={people.some(({ portrait }) => !portrait) || undefined}
      style={{ '--rows': rows, '--widest': behind } as CSSProperties}
      {...handlers}
    >
      {people.map((person, i) => (
        <div key={person.id} aria-hidden className="classic-cast-place" style={placeOf(i)}>
          <Sprite small lit crop="full" sprites={person.portrait && { neutral: person.portrait }} dim={inLight(person) || person.id === touched ? 0 : IN_THE_DARK} speaking={!!lit && inLight(person)} />
        </div>
      ))}
      {onPick && people.map((person, i) => <button key={person.id} type="button" className="classic-cast-button" data-person={person.id} style={placeOf(i)} aria-label={`${action?.(person) ?? ''}${person.name}`} />)}
      {people.map((person, i) => {
        const inFront = lit?.includes(person.id);
        const isFaceless = !person.portrait; // and looks like everybody else
        return (inFront || isFaceless) && (
          <Paper key={person.id} cut="chit" className="classic-cast-name" data-person={person.id} data-behind={(rows > 1 && i < behind) || undefined} data-faceless={isFaceless || undefined} data-aside={!inFront || undefined} style={placeOf(i)}>
            <span>{person.name}</span>
          </Paper>
        );
      })}
    </div>
  );
}

/** Whom somebody means who touches the group: the name, or whoever is seen there. Between the figures, the nearest. */
function whoIsAt({ currentTarget: group, target, clientX: x, clientY: y }: MouseEvent<HTMLElement>, people: readonly Person[]): string {
  const named = (target as Element).closest<HTMLElement>('[data-person]')?.dataset.person;
  if (named) return named;
  const places = [...group.querySelectorAll('.classic-cast-place')];
  const seen = places.findLastIndex(place => isFigureAt(place, x, y)); // the last one stands in front of the others
  if (seen >= 0) return people[seen].id;
  const far = places.map(place => {
    const { left, top, width } = place.getBoundingClientRect();
    return Math.hypot(x - left - width / 2, Math.max(0, top - y));
  });
  return people[far.lastIndexOf(Math.min(...far))].id;
}

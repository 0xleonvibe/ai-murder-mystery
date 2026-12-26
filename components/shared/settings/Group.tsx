import type { ReactNode } from 'react';

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return <section className="settings-group"><h3>{title}</h3>{children}</section>;
}

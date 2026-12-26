'use client';

import { Art, InkButton, Paper, Rule, TextButton, useStage } from '@/components/kit';
import brand from '@/data/assets/brand.json';

import { Waiting } from './Waiting';
import { fetchCatalogue } from './catalogue';

/** The desk without a volume on it: while the list is on its way, when it does not come, and when it is empty. */
export function BareDesk({ problem, empty }: { problem: string | null; empty: boolean }) {
  const { layout } = useStage();
  return (
    <>
      <Art asset={brand.cover[layout === 'tall' ? 'tall' : 'wide'].lit} dim={0.2} />
      {problem && (
        <Sorry title="卷宗没取来" text={problem}><InkButton label="再取一次" onPress={() => void fetchCatalogue()} /></Sorry>
      )}
      {empty && !problem && (
        <Sorry title="架上还空着" text="现在没有能翻的案卷。手里有房间码的话，铜锁照样能开。">
          <TextButton label="再看一眼" onPress={() => void fetchCatalogue()} />
        </Sorry>
      )}
      {!problem && !empty && <Waiting className="absolute bottom-[34%] left-1/2 -translate-x-1/2">正在取卷宗</Waiting>}
    </>
  );
}

function Sorry({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="home-note">
      <Paper lift="high" className="home-note-paper">
        <h1 className="text-title">{title}</h1>
        <Rule className="my-2" />
        <p className="mt-1 mb-3 text-body font-semibold">{text}</p>
        {children}
      </Paper>
    </div>
  );
}

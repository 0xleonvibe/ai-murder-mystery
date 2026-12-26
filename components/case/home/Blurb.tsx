import { Tied } from '@/components/kit';

/** 简介, flush like print. */
export function Blurb({ text }: { text: string }) {
  return <p className="text-justify font-semibold"><Tied text={text} /></p>;
}

import type { Metadata } from 'next';
import { Suspense } from 'react';

import { Compass, FlowLab } from './FlowLab';

export const metadata: Metadata = { title: '流程试验页' };

export default function FlowLabPage() {
  return <><Compass /><Suspense><FlowLab /></Suspense></>;
}

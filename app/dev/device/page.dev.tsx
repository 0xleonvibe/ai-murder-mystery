import type { Metadata } from 'next';

import { DeviceLab } from './DeviceLab';

export const metadata: Metadata = { title: '设备试验页' };

export default function DeviceLabPage() {
  return <DeviceLab />;
}

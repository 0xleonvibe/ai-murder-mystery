import { Lamp } from '@/components/kit';

import './shell.css';

/** In the dark until there is something to show. The lamp is only lit when that takes a while. */
export function Waiting() {
  return (
    <div role="status" aria-label="正在翻开这一局" className="classic-waiting">
      <Lamp scenic busy level={2} size={150} />
    </div>
  );
}

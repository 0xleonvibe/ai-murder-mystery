'use client';

import { BrassButton, Icon, Paper } from '@/components/kit';
import { useInstall } from '@/lib/client/install';
import { useUpdate } from '@/lib/client/update';

/** The brass keys of the home page: settings, and the one thing this device can do for the game right now. */
export function Keys({ onSettings }: { onSettings: () => void }) {
  const install = useInstall();
  const update = useUpdate();
  return (
    <div className="home-keys">
      <BrassButton icon="settings" aria-label="设置" onPress={onSettings} />
      {update && <BrassButton label="换新版" onPress={update} />}
      {!update && install?.kind === 'button' && <BrassButton label="安装" onPress={install.install} />}
    </div>
  );
}

/** iPad and iPhone cannot install by a button. They are told how once. */
export function InstallHint() {
  const install = useInstall();
  if (install?.kind !== 'guide' || install.hintSeen) return null;
  return (
    <Paper cut="chit" lift="high" role="note" className="home-hint">
      <button type="button" aria-label="知道了" className="home-hint-close" onClick={install.markSeen}><Icon name="close" /></button>
      <span>点<b><Icon name="share" className="home-hint-icon" />分享</b>，</span><span>选<b>添加到主屏幕</b>，</span><span>以后满屏打开。</span>
    </Paper>
  );
}

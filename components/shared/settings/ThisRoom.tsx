'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { BrassButton } from '@/components/kit';
import { kickPlayer } from '@/lib/client/api';
import { notify } from '@/lib/client/feed';
import { selfOf } from '@/lib/client/view';
import type { CaseView, DetectiveView } from '@/types/case';

import { Group } from './Group';

interface ThisRoomProps {
  code: string;
  /** What is still there for a player who comes back. */
  kept: string;
  children?: ReactNode;
}

/** 这一局: how others get in, and the way out. */
function ThisRoom({ code, kept, children }: ThisRoomProps) {
  const router = useRouter();
  return (
    <Group title="这一局">
      <div className="settings-line"><p>房间码</p><b className="settings-code">{code}</b></div>
      {children}
      <div className="settings-line"><p>{kept}留着，随时能回来</p><BrassButton label="离开房间" onPress={() => router.push('/')} /></div>
    </Group>
  );
}

/** Who is there can be seen at the table. */
export function ClassicRoom({ code }: { code: string }) {
  return <ThisRoom code={code} kept="位置" />;
}

export function DetectiveRoom({ view: { roomId, code, detectives } }: { view: CaseView }) {
  const isHost = selfOf(detectives)?.isHost;
  return (
    <ThisRoom code={code} kept="进度">
      {detectives.length > 1 && (
        <ul>{detectives.map(person => <Member key={person.publicId} person={person} roomId={isHost && !person.isSelf ? roomId : undefined} />)}</ul>
      )}
    </ThisRoom>
  );
}

interface MemberProps {
  person: DetectiveView;
  /** Set = may be asked to leave this room. */
  roomId?: string;
}

function Member({ person: { publicId, name, isHost, isSelf, connected }, roomId }: MemberProps) {
  const [sure, setSure] = useState(false);
  const remove = async () => {
    setSure(false);
    const reply = roomId && await kickPlayer(roomId, publicId);
    if (reply && !reply.ok) notify(reply.error.message);
  };
  const notes = [isHost && '带队', isSelf && '你', !connected && '掉线'].filter(Boolean).join('，');
  return (
    <li className="settings-line">
      <p>{sure ? `请${name}离开？` : name}{!sure && notes && <small>{notes}</small>}</p>
      {roomId && !sure && <BrassButton label="请离开" onPress={() => setSure(true)} />}
      {sure && <span className="flex gap-2"><BrassButton label="算了" onPress={() => setSure(false)} /><BrassButton active label="请离开" onPress={() => void remove()} /></span>}
    </li>
  );
}

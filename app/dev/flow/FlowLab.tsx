'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { createRoom, findRoom, joinRoom, kickPlayer } from '@/lib/client/api';
import { act, askFreely, connect, disconnect, useCase, useConnection, usePending } from '@/lib/client/case-store';
import { notify, useNews, useNotice } from '@/lib/client/feed';
import { present, useMoment, useOwnLines } from '@/lib/client/moments';
import { useNav } from '@/lib/client/nav';
import { imageFor, usePreload } from '@/lib/client/preload';
import { useUnseen } from '@/lib/client/unseen';
import type { CaseAction, CaseView, Id } from '@/types/case';

/**
 * /dev/flow?room=ABCDE — the data layer without any design: every action a button, every state a line of text.
 * With &auto a change of stage needs no tap, as in the game.
 */
export function FlowLab() {
  const code = useSearchParams().get('room');
  return (
    <main className="h-dvh space-y-3 overflow-auto p-3 text-sm select-text">
      {code ? <Door key={code} code={code} /> : <NewRoom />}
    </main>
  );
}

/** The room asks for the place from the first moment on, and so hears of every step back sooner than Next does. */
export function Compass() {
  useNav();
  return null;
}

function NewRoom() {
  const router = useRouter();
  const open = async () => {
    const reply = await createRoom({ mode: 'detective', caseId: 'mini-case', name: '沈砚' });
    if (reply.ok) router.push(`/dev/flow?room=${reply.data.code}`);
    else notify(reply.error.message);
  };
  return <><Knob name="create" onPress={open}>建房</Knob><Notice /></>;
}

/** From the code to the room, and through the door of a room this browser has no seat in. */
function Door({ code }: { code: string }) {
  const [roomId, setRoomId] = useState('');
  const connection = useConnection();

  useEffect(() => {
    void findRoom(code).then(reply => {
      if (reply.ok) setRoomId(reply.data.roomId);
      else notify(reply.error.message);
    });
  }, [code]);
  useEffect(() => {
    if (!roomId) return;
    connect(roomId);
    return disconnect;
  }, [roomId]);

  const join = async () => {
    const reply = await joinRoom(roomId, '顾平');
    if (reply.ok) connect(roomId);
    else notify(reply.error.message);
  };
  return (
    <>
      <Row title="连接"><Value name="connection">{connection}</Value><Link href="/dev/flow" data-testid="leave">离开</Link></Row>
      <Notice />
      {connection === 'signed_out' ? <Knob name="join" onPress={join}>加入</Knob> : <Shell />}
    </>
  );
}

function Shell() {
  const view = useCase();
  const nav = useNav();
  const unseen = useUnseen();
  const busy = usePending();
  const [picked, setPicked] = useState<Id[]>([]);
  const { screen, params, layers, section } = nav;
  if (!view) return null;
  return (
    <>
      <Row title="状态">
        <Value name="stage">{view.stage}</Value>
        <Value name="rev">{view.rev}</Value>
        <Value name="busy">{busy ? '进行中' : '空闲'}</Value>
        <Value name="credibility">{view.credibility}</Value>
        <Value name="thread">{view.suspects.reduce((sum, person) => sum + person.thread.length, 0)}</Value>
      </Row>
      <Performance />
      <Row title="位置">
        <Value name="place">{[section, screen, params.id, ...layers].filter(Boolean).join(' ')}</Value>
        <Value name="unseen">{Object.entries(unseen).map(([name, ids]) => `${name}:${ids.join('+')}`).join(' ')}</Value>
      </Row>
      <Row title="导航">
        <Knob name="go-map" onPress={() => nav.go('map')}>地图</Knob>
        <Knob name="go-talk" onPress={() => nav.go('talk')}>问话</Knob>
        <Knob name="go-file" onPress={() => nav.go('file')}>卷宗</Knob>
        <Knob name="go-evidence" onPress={() => nav.go('file', { tab: 'evidence' })}>证物</Knob>
        <Knob name="go-board" onPress={() => nav.go('board')}>推理</Knob>
        <Knob name="go-help" onPress={() => nav.go('help')}>助手</Knob>
        {view.scenes.map(({ id, name }) => <Knob key={id} name={`go-${id}`} onPress={() => nav.go('scene', { id })}>{name}</Knob>)}
        {view.suspects.map(({ id, name }) => <Knob key={id} name={`go-${id}`} onPress={() => nav.go('person', { id })}>{name}</Knob>)}
        <Knob name="layer-settings" onPress={() => nav.openLayer('settings')}>设置弹层</Knob>
        <Knob name="layer-card" onPress={() => nav.openLayer('card')}>卡片弹层</Knob>
        <Knob name="close-settings" onPress={() => nav.closeLayer('settings')}>收起设置</Knob>
        <Knob name="back" onPress={nav.back}>返回</Knob>
      </Row>
      <Pictures view={view} sceneId={screen === 'scene' ? params.id : undefined} />
      <Actions view={view} picked={picked} onPick={setPicked} />
      {screen === 'person' && <Talk key={params.id} view={view} characterId={params.id} cardId={picked[0]} />}
      <Row title="同伴">
        {view.detectives.map(({ publicId, name, isSelf, isHost, connected }) => (
          <Knob key={publicId} name={`kick-${name}`} onPress={() => { void kickPlayer(view.roomId, publicId); }}>
            {`${name}${isSelf ? '（我）' : ''}${isHost ? '（房主）' : ''}${connected ? '' : '（不在）'}`}
          </Knob>
        ))}
      </Row>
    </>
  );
}

function Performance() {
  const auto = useSearchParams().has('auto');
  const { moment, done, skip } = useMoment();
  const [played, setPlayed] = useState('');
  useEffect(() => { if (auto && moment?.kind === 'stage') done(); }, [auto, moment, done]);
  const end = (how: () => void) => () => {
    setPlayed(`${played} ${moment?.kind ?? ''}`);
    how();
  };
  return (
    <Row title="演出">
      <Value name="moment">{moment?.kind ?? '无'}</Value>
      {moment?.kind === 'lines' && moment.lines.map(line => line.text).join(' / ')}
      {(moment?.kind === 'stage' || moment?.kind === 'ending') && <Knob name="swap" onPress={moment.swap}>幕后换景</Knob>}
      <Knob name="done" onPress={end(done)}>播完</Knob>
      <Knob name="skip" onPress={end(skip)}>跳过</Knob>
      <Value name="played">{played}</Value>
    </Row>
  );
}

function Pictures({ view, sceneId }: { view: CaseView; sceneId?: Id }) {
  const scene = sceneId ? view.assets?.scenes[sceneId] : undefined;
  const ready = usePreload(scene ? [scene.src] : []);
  return <Row title="图片"><Value name="picture">{scene ? `${ready ? '好了' : '在读'} ${imageFor(scene, 200)}` : '无'}</Value></Row>;
}

function Actions({ view, picked, onPick }: { view: CaseView; picked: Id[]; onPick: (cards: Id[]) => void }) {
  const cards = [...view.evidence, ...view.statements, ...view.facts];
  const [cardId = ''] = picked;
  const play = async (action: CaseAction) => {
    const outcome = await act(action);
    if (outcome) onPick([]);
    await present(outcome);
  };
  const offers: [string, CaseAction][] = [
    ['开始', { type: 'begin' }],
    ['下一幕', { type: 'advance', from: view.stage }],
    ...view.scenes.map(({ id, name }): [string, CaseAction] => [`去 ${name}`, { type: 'visit', sceneId: id }]),
    ...view.scenes.flatMap(scene => scene.hotspots).map(({ id, label }): [string, CaseAction] => [`看 ${label}`, { type: 'inspect', hotspotId: id }]),
    ...view.evidence.flatMap(item => item.points).map(({ id, label }): [string, CaseAction] => [`细看 ${label}`, { type: 'examine', pointId: id }]),
    ...view.suspects.map(({ id, name }): [string, CaseAction] => [`见 ${name}`, { type: 'meet', characterId: id }]),
    ...view.suspects.flatMap(person => person.topics).map(({ id, label }): [string, CaseAction] => [`问 ${label}`, { type: 'ask', topicId: id }]),
    ...view.suspects.map(({ id, name }): [string, CaseAction] => [`给 ${name} 看`, { type: 'show', characterId: id, cardId }]),
    ...view.statements.map(({ id, title, characterId = '' }): [string, CaseAction] => [`拆穿 ${title}`, { type: 'confront', characterId, statementId: id, cardId }]),
    ...view.deductions.map(({ id, question }): [string, CaseAction] => [`连线 ${question}`, { type: 'link', deductionId: id, cardIds: picked }]),
    ...view.deductions.flatMap(({ id, options = [] }) => options.map((option): [string, CaseAction] => [`结论 ${option.text}`, { type: 'conclude', deductionId: id, optionId: option.id }])),
    ['提示', { type: 'hint' }],
    ...(view.showdown ? [['反驳', { type: 'refute', roundId: view.showdown.roundId, cardId }] satisfies [string, CaseAction]] : []),
    ['撤回', { type: 'withdraw' }], ['重来', { type: 'retry' }], ['看真相', { type: 'reveal' }],
  ];
  return (
    <>
      <Row title="卡片">
        {cards.map(({ id, title }) => (
          <Knob key={id} name={`card-${id}`} onPress={() => onPick(picked.includes(id) ? picked.filter(other => other !== id) : [...picked, id])}>
            {`${picked.includes(id) ? '● ' : ''}${title}`}
          </Knob>
        ))}
      </Row>
      <Row title="动作">
        {offers.map(([label, action]) => <Knob key={JSON.stringify(action)} name={JSON.stringify(action)} onPress={() => play(action)}>{label}</Knob>)}
      </Row>
      {view.accusationForm && <Accusation form={view.accusationForm} onAccuse={play} />}
    </>
  );
}

function Accusation({ form, onAccuse }: { form: NonNullable<CaseView['accusationForm']>; onAccuse: (action: CaseAction) => void }) {
  const lists = { culpritId: form.suspects.map(({ id, name }) => ({ id, text: name })), methodId: form.methods, motiveId: form.motives };
  return (
    <form
      action={data => onAccuse({ type: 'accuse', culpritId: String(data.get('culpritId')), methodId: String(data.get('methodId')), motiveId: String(data.get('motiveId')) })}
      className="flex flex-wrap gap-2"
    >
      {Object.entries(lists).map(([name, options]) => (
        <select key={name} name={name} data-testid={name}>{options.map(({ id, text }) => <option key={id} value={id}>{text}</option>)}</select>
      ))}
      <button type="submit" data-testid="accuse" className="border px-2">指认</button>
    </form>
  );
}

/** The screen of a person: free questions, and lines that are played right here. */
function Talk({ view, characterId, cardId = '' }: { view: CaseView; characterId: Id; cardId?: Id }) {
  const [text, setText] = useState('');
  const [answer, setAnswer] = useState('');
  const [told, tell] = useOwnLines();
  const ask = async () => {
    let written = '';
    const answered = await askFreely({ characterId, text }, event => {
      if (event.type === 'delta') setAnswer(written += event.text);
      if (event.type === 'done') setAnswer(event.entry.text);
      if (event.type === 'authored') tell(event.response.outcome);
    });
    if (answered) setText('');
  };
  /** First the effect, then what is said about it. */
  const confront = async (statementId: Id) => {
    const outcome = await act({ type: 'confront', characterId, statementId, cardId });
    if (!outcome) return;
    await present({ ...outcome, gained: [], unlockedScenes: [], tip: undefined }, { skipLines: true });
    tell({ ...outcome, effect: undefined });
  };
  return (
    <Row title="当面">
      {view.statements.filter(card => card.characterId === characterId).map(({ id, title }) => (
        <Knob key={id} name={`break-${id}`} onPress={() => confront(id)}>对质 {title}</Knob>
      ))}
      <input value={text} onChange={event => setText(event.target.value)} data-testid="question" className="border px-2 text-base" />
      <Knob name="ask" onPress={ask}>问</Knob>
      <Value name="answer">{answer}</Value>
      <Value name="told">{told ? told.lines.map(line => line.text).join(' / ') : '无'}</Value>
      <Knob name="told-done" onPress={() => tell(null)}>听完</Knob>
    </Row>
  );
}

function Notice() {
  const { notice, onDone } = useNotice();
  const { news, onDone: onRead } = useNews();
  return (
    <Row title="便条">
      <Value name="notice">{notice?.text ?? '无'}</Value><Knob name="notice-done" onPress={onDone}>收下</Knob>
      <Value name="news">{news?.text ?? '无'}</Value><Knob name="news-done" onPress={onRead}>看过</Knob>
    </Row>
  );
}

function Row({ title, children }: { title: string; children: ReactNode }) {
  return <section className="flex flex-wrap items-center gap-2"><b>{title}</b>{children}</section>;
}

function Value({ name, children }: { name: string; children: ReactNode }) {
  return <output data-testid={name}>{children}</output>;
}

function Knob({ name, onPress, children }: { name: string; onPress: () => void; children: ReactNode }) {
  return <button type="button" data-testid={name} className="border px-2 py-1" onClick={onPress}>{children}</button>;
}

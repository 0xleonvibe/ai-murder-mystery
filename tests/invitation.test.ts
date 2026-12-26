// The address in an invitation: how the home network reaches this computer, and when a page has to ask for that.
// Run: node --experimental-strip-types tests/invitation.test.ts

import dgram from 'node:dgram';
import os from 'node:os';
import { mock } from 'node:test';

import { addressOf, isOnlyHere } from '../components/shared/invite.ts';
import { homeOrigins } from '../lib/room/home-network.mjs';
import { check, finish } from './support/check.ts';

const TUNNEL = '00:00:00:00:00:00';
const card = (address: string, { mac = '3c:21:9c:00:00:01', family = 'IPv4', internal = false } = {}) => [{ address, mac, family, internal }];

/** `outgoing` is the address that has the way out to the internet. */
async function origins(networks: Record<string, ReturnType<typeof card>>, outgoing: string, port: number | string = 3000): Promise<string> {
  mock.method(os, 'networkInterfaces', () => networks);
  mock.method(dgram, 'createSocket', () => ({ once: () => {}, connect: (_: number, __: string, done: () => void) => done(), address: () => ({ address: outgoing }), close: () => {} }));
  return (await homeOrigins(port)).join(' ');
}

console.log('how the home network reaches this computer');
const loopback = card('127.0.0.1', { internal: true, mac: TUNNEL }), wifi = card('192.168.1.5');
const expectOrigins = (name: string, found: string, expected: string) => check(name, found === expected, `${found} instead of ${expected}`);

expectOrigins('one network', await origins({ lo: loopback, WLAN: [...card('fe80::1', { family: 'IPv6' }), ...wifi] }, '192.168.1.5'), 'http://192.168.1.5:3000');
expectOrigins('port 80 goes without saying', await origins({ WLAN: wifi }, '192.168.1.5', '80'), 'http://192.168.1.5');
expectOrigins('several networks, the one with the internet first', await origins({ Ethernet: card('10.0.0.7'), WLAN: wifi }, '192.168.1.5'), 'http://192.168.1.5:3000 http://10.0.0.7:3000');
expectOrigins('a VPN that takes all traffic', await origins({ Tunnel: card('198.18.0.1', { mac: TUNNEL }), WLAN: wifi }, '198.18.0.1'), 'http://192.168.1.5:3000');
expectOrigins('networks inside the computer', await origins({ 'vEthernet (WSL)': card('172.20.0.1'), docker0: card('172.17.0.1'), WLAN: wifi }, '192.168.1.5'), 'http://192.168.1.5:3000');
expectOrigins('a virtual switch that leads outside', await origins({ 'vEthernet (WSL)': card('172.20.0.1'), 'vEthernet (LAN)': wifi }, '192.168.1.5'), 'http://192.168.1.5:3000');
expectOrigins('a network without the internet', await origins({ lo: loopback, WLAN: wifi }, '0.0.0.0'), 'http://192.168.1.5:3000');
expectOrigins('no network, and a socket without a cable', await origins({ lo: loopback, Ethernet: card('169.254.9.9') }, '0.0.0.0'), '');

console.log('the address in the invitation');
function visit(url: string, homeOrigin?: string): void {
  Object.assign(globalThis, { location: new URL(url), document: { querySelector: () => (homeOrigin ? { content: homeOrigin } : null) } });
}
const expectInvitation = (name: string, address: string, onlyHere: boolean) =>
  check(name, addressOf('ABCDE') === address && isOnlyHere() === onlyHere, `${addressOf('ABCDE')} ${isOnlyHere()}`);

for (const local of ['http://localhost:3000/', 'http://127.0.0.1:3000/', 'http://[::1]:3000/']) {
  visit(local, 'http://192.168.1.5:3000');
  expectInvitation(`${local} becomes the address on the home network`, 'http://192.168.1.5:3000/room/ABCDE', false);
}
visit('http://localhost:3000/');
expectInvitation('localhost stays when nobody knows better, and says so', 'http://localhost:3000/room/ABCDE', true);
visit('http://10.0.0.7:3000/room/ABCDE', 'http://192.168.1.5:3000');
expectInvitation('another network of the same computer keeps its address', 'http://10.0.0.7:3000/room/ABCDE', false);
visit('https://game.example.com/room/ABCDE?view=board', 'http://192.168.1.5:3000');
expectInvitation('so does a domain', 'https://game.example.com/room/ABCDE', false);

finish();

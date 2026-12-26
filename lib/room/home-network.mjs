// How tablets and phones on the home network reach this computer. Plain JavaScript, because scripts/play.mjs needs it too,
// with whatever version of Node.js people have.

import dgram from 'node:dgram';
import os from 'node:os';

/** Networks that exist only inside this computer, unless it is one of these that leads out of it. */
const VIRTUAL = /vethernet|wsl|docker|vmware|vmnet|virtualbox|vbox|virbr|veth|bridge|^br-/i;

/** The address this computer shows to the outside. Nothing is sent: connecting a UDP socket only looks up the route. */
function outgoingAddress() {
  return new Promise(resolve => {
    const socket = dgram.createSocket('udp4');
    socket.once('error', () => resolve(undefined));
    socket.connect(53, '1.1.1.1', () => {
      resolve(socket.address().address); // 0.0.0.0 when offline
      socket.close();
    });
  });
}

/**
 * `http://192.168.1.5:3000`, one for every network this computer is in, the likeliest first. None when it is offline.
 * @param {number | string} port
 * @returns {Promise<string[]>}
 */
export async function homeOrigins(port) {
  const outgoing = await outgoingAddress();
  return Object.entries(os.networkInterfaces())
    .flatMap(([name, addresses]) => (addresses ?? []).filter(({ address }) => address === outgoing || !VIRTUAL.test(name)))
    // Tunnels (VPN, Tailscale) have no hardware address, and 169.254.x.x is a socket without a cable.
    .filter(({ family, internal, mac, address }) => family === 'IPv4' && !internal && mac !== '00:00:00:00:00:00' && !address.startsWith('169.254.'))
    .map(({ address }) => address)
    .sort((a, b) => Number(b === outgoing) - Number(a === outgoing))
    .map(address => new URL(`http://${address}:${port}`).origin);
}

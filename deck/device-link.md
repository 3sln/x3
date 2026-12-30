---
title: Device link
summary: "Links two or more of a person's devices directly, so an app can sync between them without an account."
tags: [composition]
slug: device-link
---

# Device link

`@3sln/x3/device-link` links up to eight devices to each other, directly. One shows a code and the next one scans it. A small server introduces them and never sees what they send. Your app decides what to send and how to merge it.

<deck-demo id="x3-device-link" src="/demos/device-link.js"></deck-demo>

```js
import {deviceGroup, joinLink, readJoin} from '@3sln/x3/device-link';

const group = deviceGroup({
  signaling: '/signal',
  rtc: {iceServers: [{urls: 'stun:stun.cloudflare.com:3478'}]},
  info: {name: 'Kitchen tablet'},
  async receive(from, meta, bytes) { await merge(meta, bytes); },
  connected(id, {fresh}) { sendWhatItLacks(id, fresh); },
});

// on a device that is in the group, or on the first one
const {secret, ready, guest} = group.invite();
await ready;                          // now show the code
showCode(joinLink(secret));
const who = await guest;              // someone scanned it
if (await agree(`Add ${who.info.name}?`)) who.admit(); else who.refuse();

// on the new one, once its person agreed too
const {secret} = readJoin(scanned);
await group.join(secret);
```

Any device in the group can bring in the next one. Each code is for one device.

## The group

- `group.members`: a cell of the other devices, `{id, info, state}`. `state` is `connecting`, `connected`, `reconnecting`, `lost` or `failed` (with an `error`).
- `group.send(id, meta, bytes)`: sends to one device. `meta` is JSON, `bytes` an optional `Uint8Array`. It resolves once the other side's `receive` did. Each message arrives once and in order, also over a dropped connection.
- `group.leave()`: leaves for good and tells the others. `group.close()` only stops here, as closing the app does.
- `group.saved`: what to store to be the same device in the same group after a reload: pass it as the `saved` option. It holds the group's secret, so store it as carefully as the data.
- `group.closed`: resolves when it is over: `closed` or `left` here, `alone` when the others left, `lost` when none came back, or the error that ended it.

## Options

- `signaling`: your server's address. The driver opens `<address>/<room>?me=<id>` as a WebSocket. Or a function `(room, me)` that returns a URL or a WebSocket, also as a promise, for example to add a token.
- `rtc`: the browser's `RTCConfiguration`, with your STUN and TURN servers in `iceServers`. Or a function that returns one, also as a promise. It is asked for each connection, so passwords that expire stay fresh:

  ```js
  rtc: async () => ({iceServers: await (await fetch('/turn')).json()}),
  ```

- `receive(from, meta, bytes)`: handles a message, one at a time over all devices. If it throws, that device is put aside as `failed`.
- `connected(id, {fresh})`: a device can be reached. With `fresh` it knows nothing of what you sent before.
- `moved(id, {sent, received})`: progress, each `{meta, done, size}` or undefined.
- `info`: what the others see of this device, up to 1,000 characters of JSON.
- `size` (8 devices), `maxBytes` for one message (32 MiB).
- `wait` (one minute): how long to wait for a device that never connected. `patience` (ten minutes): how long for one that dropped. Set `group.patience` at any time: 0 for a sync that ends with the connection, `Infinity` for devices that stay paired.

Without a STUN server, devices only find each other on the same network. Without a TURN server, some pairs of networks can't be connected at all.

## Sync with more than two

Treat each other device as a sync of its own, and three rules make the group work:

1. **Merging is safe to repeat and to reorder.** The same change can arrive twice, and by two ways.
2. **Remember, for each device, what it already has.** Send it only what it lacks. That also stops changes from echoing.
3. **Pass on what you received** to those who lack it. When two devices can't reach each other, the ones between them carry the changes.

Check what comes in as strictly as an imported file.

## What people see

- Ask on both sides. Scanning and agreeing is one yes, a button on the device that shows the code is the other. Say which device wants in, and send nothing before that.
- Anyone who sees the code can answer it. That is why the device that shows it asks, and why a code is for one device.
- Never join by itself when a link is opened: anyone can send one. Take the code out of the address at once.
- Show the code only after `ready`, as a [QR code](./?c=%2Fqr.md), with the link to share and the bare code to type.
- While devices are linked, show a sign in the header that leads to the list of devices and to **Stop**. The [app shell](./?c=%2Fshell.md) has a place for it.
- `invite()` and `join()` reject with an `Error` whose message is one of these:

| Message | Say |
|---|---|
| `server` | The server can't be reached, or is busy. Try again in a few minutes |
| `unreachable` | The other device didn't come, or there is no path to it. Use the same network and a new code |
| `refused` | The other device said no |
| `lost` | The connection dropped. Use a new code |
| `secret` | That is not a code |
| `busy` | This device is in a group already. Leave that first |
| `full` | The group has all the devices it can hold |

## The server

The server needs a room that passes messages on. `@3sln/x3/device-link/room` is that room, with nothing of any platform in it. On Cloudflare Workers:

```js
import {DurableObject} from 'cloudflare:workers';
import {room, isRoom, isDevice} from '@3sln/x3/device-link/room';

export default {
  async fetch(request, env) {
    const url = new URL(request.url), [, area, name] = url.pathname.split('/'), h = request.headers;
    if (area !== 'signal') return env.ASSETS.fetch(request);
    if (!isRoom(name) || !isDevice(url.searchParams.get('me')) || h.get('origin') !== url.origin || h.get('upgrade') !== 'websocket')
      return new Response(null, {status: 403});
    const {success} = await env.SIGNALS.limit({key: h.get('cf-connecting-ip') ?? 'local'});
    if (!success) return new Response(null, {status: 429});
    return env.ROOMS.get(env.ROOMS.idFromName(name)).fetch(request);
  },
};

export class Room extends DurableObject {
  room = room(() => this.ctx.getWebSockets().map(ws => this.peer(ws)).filter(p => !p.gone));

  peer(ws) {
    const note = values => ws.serializeAttachment({...ws.deserializeAttachment(), ...values});
    return {...ws.deserializeAttachment(), note, send: text => ws.send(text), close() { note({gone: true}); ws.close(1000); }};
  }
  async fetch(request) {
    let client;
    const me = new URL(request.url).searchParams.get('me');
    const entered = this.room.enter(me, () => {
      const [mine, server] = Object.values(new WebSocketPair());
      client = mine;
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({me, since: Date.now(), sent: 0});
      return this.peer(server);
    });
    if (!entered) return new Response(null, {status: 409});
    if (!(await this.ctx.storage.getAlarm())) await this.alarm();
    return new Response(null, {status: 101, webSocket: client});
  }
  webSocketMessage(ws, data) { this.room.message(this.peer(ws), data); }
  webSocketClose(ws) { this.peer(ws).close(); }
  async alarm() {
    const next = this.room.expire();
    if (next) await this.ctx.storage.setAlarm(next);
  }
}
```

`room(peers, limits)` takes the open sockets as `{me, since, sent, send, close, note}` and has `enter(me, accept)`, `message(peer, data)` and `expire()`. The room sleeps while someone waits in it.

Limit how often one address may enter, before anything else runs: 60 times a minute is enough for a group of eight behind one address. Count an IPv6 /64 as one address. Add a limit for all addresses together. An id is no basis for a limit, because a device can make up another.

## The contract

For a server or a client of your own.

**Terms.** A *secret* is 24 random bytes as 48 hex digits. An *id* is 16 random bytes as 32 hex digits, one for each device in a group. A *room* is the SHA-256 of the secret's text as 64 hex digits, so the server never learns the secret.

**Two secrets.** The *code* is new for each invitation and is only good for the first meeting. The *group's secret* never leaves the devices: a new one gets it over its direct connection once it is admitted. Whoever has it is in the group, so members trust each other.

### The room

- `GET <address>/<room>?me=<id>`, upgraded to a WebSocket. Refusals: 403 (malformed or from another site), 409 (full), 429 (a limit). A browser can't read these.
- When a device enters, it gets `{t: 'meet', id}` for each one there, and each of them gets one for it.
- A device sends `{t, to, n, sdp, mac}`. `t` is `want`, `offer` or `answer`, `n` is 16 hex digits, and `sdp` is empty in a `want`. The server passes these fields on to `to` alone, with the sender's id as `from`. If `to` has gone, the message is dropped.
- Anything else, more than 16,000 characters, or more than 400 messages closes the sender's socket. The others stay.
- An id that enters again replaces its old socket. A socket is closed after ten minutes; a device that still waits comes back.

### Meeting

- `mac` is the HMAC-SHA-256 of the JSON text of `[t, from, to, n, sdp]`, keyed with the secret's text, in hex. A wrong one is ignored, so the server can't change a message, or pass it on as another's or to another.
- Of two devices the one with the lower id makes the offer. The other sends a `want` to ask for one. The answer carries the offer's `n`.
- Addresses are gathered before a description is sent, for three seconds at most.
- The connection has one data channel, `{negotiated: true, id: 0}`. Once it opens it takes the place of an older one between the two.
- An attempt that isn't open after 20 seconds is made again, four times in all.

### On the channel

Text is JSON with a type `t`, 65,536 characters at most. Binary belongs to the message that was started last.

| `t` | Fields | Meaning |
|---|---|---|
| `hello` | `v`, `run`, then `info` and `host`, or `members` and `left` | First on every connection. `v` is 1. `run` is new with each start of the app. A stranger tells its `info`, and `host` if it shows the code. A member tells who is in the group |
| `welcome` | `secret`, `members`, `left` | From the host: you are in |
| `members` | `members`, `left` | The group changed. `members` is a list of `[id, info]` |
| `look` | `id`, `from` | `from` looks for `id`, which it had given up. Passed on once, by a device linked to both |
| `start` | `n`, `meta`, `size` | Message `n` begins |
| (binary) | | At most 16 KiB each, `size` in all |
| `end` | `n` | It is complete |
| `ok` | `n` | The receiver has dealt with it |
| `sdp`, `ice`, `renew` | `type` and `sdp`, `candidate`, none | A new path when a network changed. The lower id makes the offers |
| `bye` | | Leaving for good, or refused |

- One message is under way at a time in each direction, numbered from 1. Without its `ok` it is sent again after a reconnect. The receiver drops a number it has had and says `ok` again.
- If `run` changed, the other app started anew: both count from 1 again, and what was waiting for it is given back as `restarted`.
- A wrong number, too many bytes or an unknown shape puts that device aside.

### Who is in

- Each device keeps two lists that only grow: who came and who left. Two that meet join their lists and tell the others what is new, so all of them end up with the same.
- An id that left never comes back. The device joins again with a new one.
- To take a device out of a group, start a new group without it. It keeps what it already received.

### When it drops

- It counts as dropped when the connection fails or closes, is interrupted for five seconds, or carries nothing for two minutes in the middle of a message.
- A device is in the group's room exactly while it misses another one, so nothing stays open at the server while all are linked. It tries again after 1, 2, 4 and up to 30 seconds, with some chance in it, and at once when the network or the person comes back.
- One that doesn't come back in time is `lost`. It is still welcome when it does.

import { test } from "node:test";
import assert from "node:assert/strict";
import { CallSession } from "../app/session";
import { reminder } from "../lib/calendar";
import { example } from "../lib/demo";
import { turn, fresh } from "../lib/business";

test("IST calendar reminder is tentative, has an alert and rolls across midnight", () => {
  const event = reminder("aa01", "2027-02-12T01:00");
  assert.match(event, /DTSTART:20270211T193000Z/);
  assert.match(event, /STATUS:TENTATIVE/);
  assert.match(event, /TRIGGER:-PT10M/);
});
test("One socket serves two voice turns and a local interruption with no audio while muted", async (t) => {
  const track = {
    enabled: false,
    stopped: false,
    stop() {
      this.stopped = true;
    },
  };
  let opens = 0,
    issued = 0,
    closed = 0,
    frames = 0,
    ctx = 0;
  let push: (n: number) => void, receive: (event: string, text: string) => void;
  class Socket {
    readyState = 1;
    onopen?: () => void;
    onmessage?: (m: { data: string }) => void;
    constructor() {
      opens++;
      queueMicrotask(() => this.onopen?.());
      receive = (event, text) =>
        this.onmessage?.({ data: JSON.stringify({ event, text }) });
    }
    send() {
      frames++;
    }
    close() {
      closed++;
      this.readyState = 3;
    }
  }
  class Context {
    audioWorklet = { addModule: async () => {} };
    async resume() {}
    async close() {
      ctx++;
    }
    createMediaStreamSource() {
      return { connect() {} };
    }
  }
  class Worklet {
    port = {
      onmessage: undefined as
        | undefined
        | ((msg: { data: ArrayBuffer }) => void),
    };
    constructor() {
      push = (n) =>
        this.port.onmessage?.({ data: new Int16Array(640).fill(n).buffer });
    }
    connect() {}
    disconnect() {}
  }
  let now = 100000;
  t.mock.method(Date, "now", () => now);
  for (const [name, value] of Object.entries({
    AudioContext: Context,
    AudioWorkletNode: Worklet,
    WebSocket: Socket,
    window: globalThis,
    location: { origin: "https://test.local" },
    navigator: {
      mediaDevices: {
        getUserMedia: async () => ({ getTracks: () => [track] }),
      },
    },
  })) {
    const prev = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (prev) Object.defineProperty(globalThis, name, prev);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  const link = new CallSession(async <T>() => {
    issued++;
    return { token: "abc" } as T;
  }, "sample");
  t.after(() => {
    if (!closed) link.close();
  });
  const text: string[] = [],
    partials: string[] = [];
  const round = {
    result: (s: string) => text.push(s),
    partial: (s: string) => partials.push(s),
    fail: (s: string) => assert.fail(s),
  };
  await link.connect();
  assert.ok(link.ready);
  link.listen(round);
  push!(2100);
  receive!("transcript.partial", "when");
  receive!("transcript.final", "when are you open");
  assert.equal(track.enabled, false);
  push!(2200);
  assert.equal(frames, 1);
  link.listen(round);
  push!(2000);
  receive!("transcript.final", "where are you");
  link.watch(() => link.listen(round));
  now += 520;
  for (let n = 0; n < 3; n++) push!(3000);
  assert.equal(frames, 2);
  push!(3000);
  assert.equal(frames, 6);
  receive!("transcript.final", "hold on");
  assert.deepEqual(text, ["when are you open", "where are you", "hold on"]);
  assert.deepEqual(partials, ["when"]);
  assert.equal(issued, 1);
  assert.equal(opens, 1);
  link.close();
  assert.equal(link.ready, false);
  assert.ok(track.stopped && ctx === 1 && closed === 1);
});
for (const [key, q, ok, avoid] of [
  ["forma", "what all do you have?", /Luna/, /unclear/],
  ["forma", "How much is delivery?", /Free delivery/, /sofa/],
  ["forma", "Can you suggest a sofa for 3 people?", /Aria/, /Luna|1,10,700/],
  ["forma", "I need a two-seater sofa", /Luna/, /Aria/],
  ["forma", "delivery to 500072?", /can’t confirm/, /sofa/],
  ["forma", "Can I get your phone number?", /Request callback/, /catalogue/],
  ["forma", "Hi telugu lo cheppu", /తప్పకుండా/, /clarify/],
  ["cafe", "What is the price of Cappuccino?", /180/, /145/],
  ["cafe", "do you have oat milk?", /40/, /180/],
  ["cafe", "do you deliver?", /Pickup only/, /Free delivery/],
  ["salon", "Can I book a haircut?", /Signature haircut/, /confirmed/],
  ["salon", "how long is a haircut?", /45 minutes/, /60 minutes/],
] as const)
  test(key + " • " + q, async () => {
    const c = await turn(fresh("foo"), example(key), q);
    assert.match(c.history.at(-1)!.text, ok);
    assert.doesNotMatch(c.history.at(-1)!.text, avoid);
  });
test("Spoken style stays set across follow-ups and can be switched again", async () => {
  const b = example("forma");
  let c = await turn(fresh("foo"), b, "please reply in hindi");
  c = await turn(c, b, "what is the price of Luna?");
  assert.equal(c.lang, "हिन्दी");
  c = await turn(c, b, "speak English");
  assert.equal(c.lang, "English");
});

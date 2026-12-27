import type { Api } from "./client";
type Turn = {
  result: (s: string) => void;
  partial: (s: string) => void;
  fail: (s: string) => void;
};
// Only transmit while the user is listening. A short circular buffer stays on-device for optional interruption.
export class CallSession {
  private mic?: MediaStream;
  private ctx?: AudioContext;
  private node?: AudioWorkletNode;
  private ws?: WebSocket;
  private closed = false;
  private started = 0;
  private frames = 0;
  private round?: Turn;
  private interim = "";
  private timer?: number;
  private interrupt?: () => void;
  private pre: ArrayBuffer[] = [];
  private loud = 0;
  private ignoreUntil = 0;
  constructor(
    private api: Api,
    private shop: string,
  ) {}
  get ready() {
    return (
      !this.closed &&
      this.ws?.readyState === 1 &&
      Date.now() - this.started < 57000 &&
      this.frames < 410
    );
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.pause();
    this.node?.disconnect();
    this.ws?.close();
    this.mic?.getTracks().forEach((t) => t.stop());
    if (this.ctx && this.ctx.state !== "closed") void this.ctx.close();
  }
  pause() {
    clearTimeout(this.timer);
    this.interrupt = undefined;
    this.loud = 0;
    this.pre = [];
    this.round = undefined;
    this.interim = "";
    this.mic?.getTracks().forEach((t) => (t.enabled = false));
  }
  watch(f: () => void) {
    if (!this.ready) return;
    this.interrupt = f;
    this.ignoreUntil = Date.now() + 480;
    this.mic?.getTracks().forEach((t) => (t.enabled = true));
  }
  async connect() {
    if (!window.AudioWorkletNode || !navigator.mediaDevices?.getUserMedia)
      throw Error("Recording mode");
    const context = (this.ctx = new AudioContext());
    const stream = navigator.mediaDevices
      .getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          autoGainControl: true,
          noiseSuppression: true,
        },
      })
      .then((m) => {
        if (this.closed) {
          m.getTracks().forEach((t) => t.stop());
          throw Error("Ended");
        }
        this.mic = m;
        m.getTracks().forEach((t) => (t.enabled = false));
        return m;
      });
    const [media, { token }] = await Promise.all([
      stream,
      stream.then(() =>
        this.api<{ token: string }>({ op: "stream", shop: this.shop }),
      ),
      context.resume(),
      context.audioWorklet.addModule("/pcm.js"),
    ]);
    if (this.closed || !token) throw Error("Recording mode");
    const socket = (this.ws = new WebSocket(
      location.origin.replace(/^http/, "ws") + "/api/listen",
      token,
    ));
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(Error("Audio connection timed out")),
        5500,
      );
      socket.onopen = () => {
        clearTimeout(timeout);
        resolve();
      };
      socket.onerror = socket.onclose = () => {
        clearTimeout(timeout);
        reject(Error("Recording mode"));
      };
    });
    if (this.closed) throw Error("Ended");
    this.started = Date.now();
    socket.onmessage = (m) => {
      if (this.closed || !this.round) return;
      const d = JSON.parse(m.data);
      if (d.event === "transcript.partial") {
        this.interim = d.text;
        this.round.partial(d.text);
      }
      if (d.event === "transcript.final" && d.text.trim()) {
        const f = this.round.result;
        this.pause();
        f(d.text);
      }
    };
    socket.onerror = socket.onclose = () => {
      if (!this.closed) {
        const f = this.round?.fail;
        this.close();
        f?.("Connection interrupted. Tap the mic to retry.");
      }
    };
    const node = (this.node = new AudioWorkletNode(context, "vayra-pcm"));
    node.port.onmessage = ({ data }) => {
      if (this.closed || socket.readyState !== 1) return;
      if (this.interrupt && Date.now() > this.ignoreUntil) {
        this.pre.push(data);
        if (this.pre.length > 7) this.pre.shift();
        const a = new Int16Array(data);
        let sum = 0;
        for (const x of a) sum += x * x;
        this.loud = sum / a.length > 1700 ** 2 ? this.loud + 1 : 0;
        if (this.loud >= 4) {
          const before = this.pre.slice();
          this.interrupt();
          if (this.round) {
            for (const f of before) {
              socket.send(f);
              this.frames++;
            }
          }
        }
        return;
      }
      if (this.round) {
        socket.send(data);
        this.frames++;
      }
    };
    context.createMediaStreamSource(media).connect(node);
    node.connect(context.destination);
  }
  listen(round: Turn) {
    this.pause();
    this.round = round;
    this.mic?.getTracks().forEach((t) => (t.enabled = true));
    this.timer = window.setTimeout(
      () => {
        this.close();
        round.fail("No complete turn heard. Tap the mic to try again.");
      },
      Math.min(24000, (735 - this.frames) * 40),
    );
    return (cancel = false) => {
      if (this.round !== round) return;
      const txt = this.interim.trim();
      this.pause();
      if (!cancel) {
        this.close();
        if (txt) round.result(txt);
        else round.fail("No words heard yet. Tap the mic to retry.");
      }
    };
  }
}

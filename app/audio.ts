import { type Lang, languages, codes } from "../lib/business";
export function say(
  text: string,
  l: Lang,
  done: () => void,
  unavailable: () => void,
) {
  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    unavailable();
    return false;
  }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang =
    l === "Hinglish" || l === "Tenglish"
      ? "en-IN"
      : codes[languages.indexOf(l)];
  u.rate = 0.96;
  u.onend = done;
  u.onerror = unavailable;
  speechSynthesis.speak(u);
  return true;
}
type Rec = {
  lang: string;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
export async function listen(
  ai: boolean,
  l: Lang,
  result: (t: string | File) => void,
  error: (s: string) => void,
) {
  let active = true;
  const fail = (s: string) => {
    if (active) error(s);
    active = false;
  };
  const finish = (s: string | File) => {
    if (active) result(s);
    active = false;
  };
  if (!ai) {
    const w = window as unknown as {
      SpeechRecognition?: new () => Rec;
      webkitSpeechRecognition?: new () => Rec;
    };
    const R = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!R)
      throw Error(
        "Browser dictation unavailable. Use keyboard dictation or connect Sarvam.",
      );
    const rec = new R();
    rec.lang = codes[languages.indexOf(l)];
    rec.onresult = (e) => finish(e.results[0][0].transcript);
    rec.onerror = (e) =>
      fail(
        e.error === "not-allowed"
          ? "Microphone blocked. Allow access or use keyboard dictation."
          : "Speech unavailable. Try keyboard dictation or connect Sarvam.",
      );
    rec.onend = () => fail("No speech heard. Tap the microphone to retry.");
    rec.start();
    return (cancel = false) => {
      if (cancel) {
        active = false;
        rec.abort();
      } else if (active) rec.stop();
    };
  }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
    throw Error("Recording unavailable. Try uploading an audio note.");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  let analyser: AudioContext | undefined,
    watch: ReturnType<typeof setInterval> | undefined;
  const stop = () => {
    clearInterval(watch);
    stream.getTracks().forEach((t) => t.stop());
    if (analyser && analyser.state !== "closed") void analyser.close();
    analyser = undefined;
  };
  try {
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    const timer = setTimeout(() => {
      if (recorder.state === "recording") recorder.stop();
    }, 29000);
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.onstop = () => {
      clearTimeout(timer);
      stop();
      const type = recorder.mimeType.split(";")[0] || "audio/webm";
      if (chunks.length)
        finish(new File(chunks, "speech." + type.split("/")[1], { type }));
      else fail("No audio recorded.");
    };
    recorder.onerror = () => {
      stop();
      fail("Recording failed. Please retry.");
    };
    recorder.start();
    // End the utterance after a pause, with a hard recording limit for noisy environments.
    try {
      analyser = new AudioContext();
      const input = analyser.createMediaStreamSource(stream);
      const meter = analyser.createAnalyser();
      meter.fftSize = 1024;
      input.connect(meter);
      const raw = new Float32Array(meter.fftSize);
      let lastVoice = 0,
        loud = 0;
      const start = performance.now();
      watch = setInterval(() => {
        if (recorder.state !== "recording" || analyser?.state !== "running")
          return;
        meter.getFloatTimeDomainData(raw);
        const rms = Math.sqrt(raw.reduce((s, x) => s + x * x, 0) / raw.length);
        const now = performance.now();
        if (rms > 0.018) {
          lastVoice = now;
          loud++;
        }
        if (loud >= 3 && now - lastVoice > 640) recorder.stop();
        else if (loud < 3 && now - start > 8000) {
          fail("No voice detected. Please try again.");
          recorder.stop();
        }
      }, 80);
    } catch {
      /* manual stop and maximum duration remain available */
    }
    return (cancel = false) => {
      if (cancel) active = false;
      if (recorder.state === "recording") recorder.stop();
      stop();
    };
  } catch (e) {
    stop();
    throw e;
  }
}

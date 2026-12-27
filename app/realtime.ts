// Decode as MP3 frames arrive where supported. Other browsers play the full clip.
export async function streamReply(
  res: Response,
  sound: HTMLAudioElement,
  valid: () => boolean,
  keep?: (blob: Blob) => void,
) {
  if (!res.body) throw Error("Missing voice audio");
  const streaming = window.MediaSource?.isTypeSupported("audio/mpeg");
  const media = streaming ? new MediaSource() : null;
  const source = media || (await res.blob());
  const url = URL.createObjectURL(source);
  if (!valid()) {
    URL.revokeObjectURL(url);
    return;
  }
  const cleanup = () => URL.revokeObjectURL(url);
  sound.addEventListener("ended", cleanup, { once: true });
  sound.addEventListener("error", cleanup, { once: true });
  sound.addEventListener("emptied", cleanup, { once: true });
  if (!media) {
    sound.src = url;
    await sound.play();
    if (valid() && source instanceof Blob && source.size <= 1048576)
      keep?.(source);
    return;
  }
  const ready = new Promise<void>((ok, err) => {
    media.onsourceopen = () => ok();
    media.onsourceclose = () => err(Error("Stopped"));
  });
  sound.src = url;
  await ready;
  const buf = media.addSourceBuffer("audio/mpeg");
  const reader = res.body.getReader();
  const parts: ArrayBuffer[] = [];
  let size = 0;
  let playing = false;
  while (valid()) {
    const { value, done } = await reader.read();
    if (done) break;
    if (!valid()) break;
    if (keep) {
      size += value.byteLength;
      if (size <= 1048576) parts.push(value.slice().buffer);
      else parts.length = 0;
    }
    await new Promise<void>((ok, err) => {
      buf.onupdateend = () => ok();
      buf.onerror = () => err(Error("Decode error"));
      buf.appendBuffer(value.slice().buffer);
    });
    if (!playing) {
      playing = true;
      void sound.play().catch(() => {
        if (valid()) sound.onerror?.(new Event("error"));
      });
    }
  }
  if (!valid()) {
    cleanup();
    await reader.cancel();
    return;
  }
  if (media.readyState === "open") media.endOfStream();
  if (!playing) throw Error("Empty reply");
  if (parts.length && valid()) keep?.(new Blob(parts, { type: "audio/mpeg" }));
}

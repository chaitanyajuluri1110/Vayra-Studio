(() => {
  const tag = document.currentScript;
  if (!tag?.dataset.shop || document.getElementById("vayra-launcher")) return;
  const base = new URL(tag.src).origin;
  function mount() {
    const host = document.createElement("div");
    host.id = "vayra-launcher";
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML =
      '<style>:host{all:initial}button,iframe{position:fixed;z-index:2147483620;right:20px;bottom:max(20px,env(safe-area-inset-bottom));border:0;background:#181720;color:white;box-shadow:0 14px 52px #10072c40}button{display:flex;align-items:center;gap:10px;font:600 15px system-ui;border-radius:40px;padding:17px 22px;cursor:pointer}button:hover{background:#392f65}iframe{width:min(405px,100vw - 32px);height:min(680px,100dvh - 40px);border-radius:24px} [hidden]{display:none}@media(max-width:540px){iframe{inset:0;width:100vw;height:100dvh;border-radius:0}}</style><button type="button" aria-expanded="false"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#c0aeff" stroke-width="2.5" stroke-linecap="round"><path d="M2 10v4m5-9v14m5-17v20m5-15v10m5-7v4"/></svg>Chat or talk</button>';
    document.body.append(host);
    let frame;
    const button = shadow.querySelector("button");
    function toggle(on, draft = "") {
      if (!frame) {
        frame = document.createElement("iframe");
        frame.title = "Business AI assistant";
        frame.allow = "microphone " + base + "; autoplay " + base;
        frame.src =
          base +
          "/widget?shop=" +
          encodeURIComponent(tag.dataset.shop) +
          (draft ? "&item=" + encodeURIComponent(draft) : "");
        shadow.append(frame);
      }
      frame.hidden = !on;
      button.hidden = on;
      button.setAttribute("aria-expanded", String(on));
      if (!on) button.focus();
    }
    if (tag.dataset.sample === "true" && location.origin === base) {
      document.addEventListener("vayra:open", (e) => {
        if (!host.isConnected) return;
        const question = e.detail
          ? "What is the price of " + String(e.detail).slice(0, 80) + "?"
          : "";
        const mounted = !!frame;
        toggle(true, question);
        const prefill = () =>
          frame.contentWindow.postMessage({ draft: question }, base);
        if (mounted) prefill();
      });
    }
    button.onclick = () => toggle(true);
    window.addEventListener("message", (e) => {
      if (
        frame &&
        e.origin === base &&
        e.source === frame.contentWindow &&
        e.data === "vayra-close"
      )
        toggle(false);
    });
    if (tag.dataset.open === "true") toggle(true);
  }
  if (document.body) mount();
  else document.addEventListener("DOMContentLoaded", mount, { once: true });
})();

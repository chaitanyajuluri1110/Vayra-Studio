import { useEffect, useRef } from "react";
// Parametric filaments layered in additive light. No video or external assets.
export function Orb({ talk }: { talk: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!,
      ctx = cv.getContext("2d")!;
    const { sin, cos, PI } = Math;
    let frame = 0,
      last = 0;
    const start = performance.now();
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const grad = ctx.createLinearGradient(-270, 160, 245, -190);
    ["#39c3ff", "#3e5bff", "#752fff", "#bd53ff", "#ff9dad", "#ffdfba"].forEach(
      (v, i) => grad.addColorStop(i / 5, v),
    );
    const points = Array.from({ length: 201 }, (_, i) => {
      const a = i * PI * 0.01;
      return { a, x: cos(a), y: sin(a) };
    });
    function draw(now: number) {
      if (!calm) frame = requestAnimationFrame(draw);
      if (document.hidden || (now - last < (talk ? 33 : 58) && last)) return;
      last = now;
      const t = calm ? 1.9 : (now - start) * (talk ? 0.0016 : 0.00042) + 1.9;
      ctx.setTransform(1, 0, 0, 1, 350, 350);
      ctx.clearRect(-350, -350, 700, 700);
      ctx.globalCompositeOperation = "lighter";
      ctx.strokeStyle = grad;
      for (let n = 0; n < 190; n++) {
        const f = n / 189,
          b = f * PI * 2,
          w = b + t * 0.4;
        ctx.beginPath();
        for (const { a, x, y } of points) {
          const r =
            202 +
            36 * cos(b) +
            18 * sin(a * 3 + t) +
            29 * cos(a * 2 - w) +
            31 * sin(3 * a + b - t) +
            12 * sin(5 * a + 2 * b + t * 0.4);
          const X = x * r + 36 * cos(a * 2 + b + t) + 14 * sin(4 * a - w);
          const Y = y * r + 28 * sin(b - a * 2 + t) + 19 * cos(a * 3 + b - t);
          ctx.lineTo(X, Y);
        }
        ctx.closePath();
        ctx.lineWidth = 1.3;
        ctx.globalAlpha = 0.18 + 0.13 * cos(3 * b + t);
        ctx.stroke();
        ctx.globalAlpha = 0.019;
        ctx.lineWidth = 8;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    }
    draw(performance.now());
    return () => cancelAnimationFrame(frame);
  }, [talk]);
  return (
    <div className={"orb " + (talk ? "talk" : "")} aria-hidden>
      <div className="core" />
      <canvas width="700" height="700" ref={ref} />
    </div>
  );
}

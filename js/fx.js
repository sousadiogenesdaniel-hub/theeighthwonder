// Animação do ouro, a mesma ideia do app O Sistema: ganho pequeno sobe em brilhos até o contador; grande vira chuva de moedas.
const calmo = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let ctx;
function tilinta(n) {
  try {
    ctx ||= new AudioContext(); ctx.resume();
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + .04 + i * .07 + Math.random() * .04;
      o.type = "triangle"; o.frequency.value = 1900 + Math.random() * 900;
      g.gain.setValueAtTime(.06, t); g.gain.exponentialRampToValueAtTime(.0001, t + .1);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + .12);
    }
  } catch { /* sem som */ }
}
export function ganhar(q) {
  tilinta(Math.min(14, 2 + Math.round(q / 15))); navigator.vibrate?.(q >= 50 ? [30, 40, 30, 40, 30] : 30);
  const c = document.createElement("div"); c.className = "fx"; c.setAttribute("aria-hidden", "true"); document.body.append(c);
  setTimeout(() => c.remove(), 2600);
  const n = document.createElement("b"); n.textContent = `+${q} de ouro`; c.append(n);
  if (calmo()) return;
  const moeda = () => { const i = document.createElement("i"); c.append(i); return i; };
  if (q >= 50) {
    for (let k = 0; k < Math.min(34, 12 + q / 8); k++) {
      const i = moeda(), z = 14 + Math.random() * 12;
      i.style.cssText = `left:${Math.random() * 96}%;top:-40px;width:${z}px;height:${z}px`;
      i.animate([{ transform: "translateY(0) rotateY(0)", opacity: 1 }, { opacity: 1, offset: .85 }, { transform: `translateY(${innerHeight + 60}px) rotateY(900deg)`, opacity: 0 }], { duration: 1300 + Math.random() * 800, delay: Math.random() * 700, easing: "ease-in", fill: "both" });
    }
    return;
  }
  const r = document.querySelector(".ouro")?.getBoundingClientRect(), fx = r?.width ? r.left + 10 : innerWidth / 2, fy = r?.width ? Math.max(0, r.top + 12) : 20, x0 = innerWidth / 2, y0 = innerHeight * .75;
  for (let k = 0; k < 8; k++) {
    const i = moeda(), dx = (Math.random() - .5) * 150, dy = (Math.random() - .5) * 60;
    i.style.cssText = "left:0;top:0;width:13px;height:13px";
    i.animate([{ transform: `translate(${x0 + dx}px,${y0 + dy}px) scale(.4)`, opacity: 0 }, { transform: `translate(${x0 + dx * .6}px,${y0 + dy - 40}px)`, opacity: 1, offset: .25 }, { transform: `translate(${fx}px,${fy}px) scale(.5)`, opacity: .2 }], { duration: 850 + k * 45, easing: "cubic-bezier(.5,0,.6,1)", fill: "both" });
  }
}

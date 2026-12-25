import { Monitor, Moon, Sun } from "lucide-react";
import { AnimatePresence, animate, motion, MotionConfig, useMotionValue, useReducedMotion } from "motion/react";
import { memo, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { SPRING_PANEL } from "../beui/ease";
import { Tabs, TabsList, TabsTrigger } from "../beui/tabs";
import type { Claim } from "../claims";
import { engine, LABS, usePick } from "../engine";
import { store } from "../store";
import { IconButton } from "./bits";
import { Claims, picture } from "./Claims";
import { Panel } from "./Panel";
import { Stage } from "./Stage";

const useMedia = (q: string) => useSyncExternalStore((f) => { const m = matchMedia(q); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, () => matchMedia(q).matches);

type Theme = "system" | "light" | "dark";
const THEMES = { system: ["Theme: same as your device", Monitor], light: ["Theme: light", Sun], dark: ["Theme: dark", Moon] } as const;
function ThemeButton() {
  const [theme, setTheme] = useState(() => store.get<Theme>("theme", "system")), night = useMedia("(prefers-color-scheme: dark)");
  useLayoutEffect(() => { document.documentElement.classList.toggle("dark", theme === "dark" || (theme === "system" && night)); }, [theme, night]);
  // one press always changes what you see, then goes back to following the device
  const next: Theme = theme === "system" ? (night ? "light" : "dark") : "system", [label, Icon] = THEMES[theme];
  return <IconButton label={label} onClick={() => { setTheme(next); store.set("theme", next); }}><span key={theme} className="swap-in"><Icon /></span></IconButton>;
}

const Nav = memo(function Nav() {
  const tab = usePick((e) => (e.page === "claims" || e.claim || !LABS.includes(e.lab) ? "claims" : e.lab.id));
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const later = setTimeout(() => { // once the list has finished its own scrolling
      const on = box.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]'), row = on?.closest<HTMLElement>(".overflow-x-auto");
      if (on && row) row.scrollTo({ left: row.scrollLeft + on.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
    }, 150);
    return () => clearTimeout(later);
  }, [tab]);
  return (
    <nav ref={box} aria-label="Simulations" className="flex min-w-0 items-center gap-2">
      <span className="hidden shrink-0 pl-2 pr-3 text-[17px] font-semibold tracking-tight lg:block">Round Earth Lab</span>
      <div className="min-w-0 flex-1">
        <Tabs value={tab} onValueChange={(v) => { if (v !== tab) engine.openTab(v); }}>
          <TabsList aria-label="Simulations">
            <TabsTrigger value="claims">Check a claim</TabsTrigger>
            {LABS.map((l) => <TabsTrigger key={l.id} value={l.id}>{l.tab}</TabsTrigger>)}
          </TabsList>
        </Tabs>
      </div>
      <ThemeButton />
    </nav>
  );
});

/** On a phone the controls sit in a sheet. Drag its handle, or tap it, to give the picture more or less room. */
function Sheet() {
  const box = useRef<HTMLDivElement>(null), height = useMotionValue(0), [stop, setStop] = useState(1), reduce = useReducedMotion(), from = useRef({ y: 0, h: 0, moved: false });
  const stops = () => { const all = box.current!.parentElement!.clientHeight; return [152, all * 0.52, all - 190]; };
  const go = (i: number) => { setStop(i); animate(height, stops()[i], reduce ? { duration: 0 } : SPRING_PANEL); };
  useLayoutEffect(() => { height.set(stops()[1]); }, []);
  useEffect(() => { const fit = () => height.set(stops()[stop]); addEventListener("resize", fit); return () => removeEventListener("resize", fit); }, [stop]);
  return (
    <motion.div ref={box} style={{ height }} className="flex shrink-0 flex-col overflow-hidden rounded-t-[24px] bg-card">
      <button type="button" aria-label={stop === 2 ? "Show less" : "Show more"} aria-expanded={stop === 2} className="grid h-8 w-full shrink-0 touch-none place-items-center outline-offset-[-4px]"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { y: e.clientY, h: height.get(), moved: false }; }}
        onPointerMove={(e) => { if (!e.currentTarget.hasPointerCapture(e.pointerId)) return; const dy = from.current.y - e.clientY; if (Math.abs(dy) > 4) from.current.moved = true; const s = stops(); if (from.current.moved) height.set(Math.max(s[0], Math.min(s[2], from.current.h + dy))); }}
        onPointerUp={() => { if (!from.current.moved) return; const h = height.get(), s = stops(); go(s.indexOf([...s].sort((a, b) => Math.abs(a - h) - Math.abs(b - h))[0])); }}
        onClick={() => { if (from.current.moved) from.current.moved = false; else go(stop === 2 ? 0 : stop + 1); }}>
        <i className="h-1 w-10 rounded-full bg-foreground/25" />
      </button>
      <div className="min-h-0 flex-1 [&_.panel]:pt-1"><Panel /></div>
    </motion.div>
  );
}

interface Flight { claim: Claim; from: DOMRect; to?: DOMRect }
/** The chosen picture grows into the simulation, which fades in underneath. */
function Growing({ flight, done }: { flight: Flight; done: () => void }) {
  const { from, to, claim } = flight, flat = picture(claim, "flat"), box = (r: DOMRect, borderRadius: number) => ({ left: r.left, top: r.top, width: r.width, height: r.height, borderRadius });
  useEffect(() => { const t = setTimeout(done, 480); return () => clearTimeout(t); }, [done]);
  return (
    <motion.div className="pointer-events-none fixed z-40 overflow-hidden" initial={box(from, 17)} animate={to && box(to, 24)} exit={{ opacity: 0, transition: { duration: 0.3 } }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
      <img src={picture(claim, "globe")} alt="" className="absolute inset-0 size-full object-cover" />
      {flat && <img src={flat} alt="" className="absolute inset-0 size-full object-cover [clip-path:inset(0_0_0_50%)]" />}
    </motion.div>
  );
}

export function App() {
  const page = usePick((e) => e.page), phone = useMedia("(max-width: 760px) and (orientation: portrait)"), [wide, setWide] = useState(false), [flight, setFlight] = useState<Flight | null>(null), reduce = useReducedMotion();
  const open = (claim: Claim, from: DOMRect) => { if (!reduce) setFlight({ claim, from }); engine.openClaim(claim); };
  // the simulation has to be on the page before we know where the picture should grow to
  useLayoutEffect(() => { if (flight && !flight.to) { const to = document.querySelector(".stage")?.getBoundingClientRect(); if (to) setFlight({ ...flight, to }); } }, [flight, page]);
  return (
    <MotionConfig reducedMotion="user">
      <div className={`grid h-dvh grid-rows-[auto_minmax(0,1fr)] gap-3 p-3 ${phone ? "pb-0" : ""}`}>
        <Nav />
        {page === "claims" ? <Claims onOpen={open} /> : phone ? (
          <div className="flex min-h-0 flex-col gap-3"><div className="min-h-0 flex-1"><Stage wide={false} /></div><Sheet /></div>
        ) : (
          <div className="flex min-h-0">
            <div className="min-w-0 flex-1"><Stage wide={wide} onWide={() => setWide(!wide)} /></div>
            <motion.aside aria-label="Controls and measurements" inert={wide} initial={false} animate={{ width: wide ? 0 : "auto", opacity: wide ? 0 : 1 }} transition={reduce ? { duration: 0 } : { duration: wide ? 0.25 : 0.35, ease: [0.22, 1, 0.36, 1] }} className="min-h-0 shrink-0 overflow-hidden">
              <div className="ml-3 h-full w-[clamp(300px,31vw,392px)] overflow-hidden rounded-[24px] bg-card"><Panel /></div>
            </motion.aside>
          </div>
        )}
      </div>
      <AnimatePresence>{flight && <Growing key={flight.claim.says} flight={flight} done={() => setFlight(null)} />}</AnimatePresence>
    </MotionConfig>
  );
}

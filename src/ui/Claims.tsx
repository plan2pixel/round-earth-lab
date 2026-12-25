import { ArrowUpRight, ImagePlus } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type PointerEvent, useState } from "react";
import { SPRING_LAYOUT } from "../beui/ease";
import { CLAIMS, type Claim } from "../claims";
import { engine } from "../engine";
import { Segment } from "./bits";

const pictures = import.meta.glob<string>("../assets/claims/*.webp", { eager: true, import: "default" });
export const picture = (c: Claim, model: "globe" | "flat") => pictures[`../assets/claims/${CLAIMS.indexOf(c)}-${model}.webp`];

/** Both predictions in one thumbnail. Moving across the card slides the line between them. */
function Card({ c, onOpen }: { c: Claim; onOpen: (c: Claim, from: DOMRect) => void }) {
  const flat = picture(c, "flat");
  const slide = (e: PointerEvent<HTMLButtonElement>) => { if (e.pointerType === "touch") return; const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty("--cut", `${((e.clientX - r.left) / r.width) * 100}%`); };
  return (
    <button type="button" onPointerMove={slide} onPointerLeave={(e) => e.currentTarget.style.setProperty("--cut", "50%")}
      onClick={(e) => onOpen(c, e.currentTarget.firstElementChild!.getBoundingClientRect())}
      className="claim group press grid h-full w-full content-start gap-3 rounded-[24px] bg-card p-2 pb-4 text-left shadow-[0_1px_2px_rgb(0_0_0/0.05)] hover:shadow-[0_10px_30px_rgb(0_0_0/0.13)] dark:hover:bg-muted">
      <span className="relative block aspect-[16/10] w-full overflow-hidden rounded-[17px] bg-[#0a1216]">
        <img src={picture(c, "globe")} alt="" className="absolute inset-0 size-full object-cover" />
        {flat && <>
          <img src={flat} alt="" className="absolute inset-0 size-full object-cover [clip-path:inset(0_0_0_var(--cut))]" />
          <i className="absolute inset-y-0 left-[var(--cut)] w-0.5 -translate-x-1/2 bg-white" />
        </>}
        <span className="absolute bottom-2.5 right-2.5 grid size-10 place-items-center rounded-full bg-white text-[#15171a] transition-transform duration-200 ease-[var(--smooth)] group-hover:scale-110"><ArrowUpRight className="size-5" aria-hidden="true" /></span>
      </span>
      <span className="grid gap-1 px-3">
        <b className="text-balance text-[18px] font-semibold leading-[1.2] tracking-tight">“{c.says}”</b>
        <span className="text-[15px] leading-snug text-muted-foreground">{c.test}</span>
      </span>
    </button>
  );
}

const TOPICS = ["All", ...new Set(CLAIMS.map((c) => c.topic))];
export function Claims({ onOpen }: { onOpen: (c: Claim, from: DOMRect) => void }) {
  const [topic, setTopic] = useState("All"), reduce = useReducedMotion();
  return (
    <motion.section layoutScroll aria-label="Claims" className="claims h-full overflow-y-auto overscroll-contain rounded-[24px]" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); engine.addPhoto(e.dataTransfer.files[0]); }}>
      <div className="mx-auto grid max-w-[1240px] gap-6 px-2 pb-10 pt-4 sm:px-4 sm:pt-8">
        <header className="grid items-end gap-5 md:grid-cols-[minmax(0,1fr)_auto]">
          <div className="reveal grid gap-2">
            <h1 className="text-[clamp(32px,4.4vw,52px)] font-semibold leading-[1.02] tracking-[-0.025em]">Check a claim</h1>
            <p className="max-w-[54ch] text-pretty text-[17px] leading-snug text-muted-foreground">Pick something you've heard. The simulation opens already set up to test it, on a round Earth and a flat one.</p>
          </div>
          <button type="button" onClick={engine.openChecker} className="reveal press flex h-14 items-center justify-center gap-3 justify-self-start rounded-full bg-primary px-6 text-base font-semibold text-primary-foreground hover:opacity-90" style={{ "--i": 1 } as React.CSSProperties}><ImagePlus className="size-5" aria-hidden="true" />Check your own photo</button>
        </header>
        <div className="reveal -mx-2 overflow-x-auto px-2 [scrollbar-width:none]" style={{ "--i": 2 } as React.CSSProperties}><Segment name="Topic" value={topic} onChange={setTopic} options={TOPICS.map((t) => ({ label: t, value: t }))} className="w-max bg-foreground/7" /></div>
        <ul className="reveal grid grid-cols-[repeat(auto-fill,minmax(min(100%,290px),1fr))] gap-3" style={{ "--i": 3 } as React.CSSProperties}>
          <AnimatePresence mode="popLayout" initial={false}>
            {CLAIMS.filter((c) => topic === "All" || c.topic === topic).map((c) => (
              <motion.li key={c.says} layout={reduce ? false : "position"} initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15 } }} transition={SPRING_LAYOUT}><Card c={c} onOpen={onOpen} /></motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </div>
    </motion.section>
  );
}

import { ChevronsLeftRight, Hand, ImagePlus, Maximize2, Minimize2, RotateCcw } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type DragEvent, type KeyboardEvent, type PointerEvent, useLayoutEffect, useRef, useState } from "react";
import { attach, engine, useEngine } from "../engine";
import type { Mode } from "../labs/types";
import { IconButton, Segment } from "./bits";

/** The line between the two models. Drag it, or use the arrow keys. */
function Divider() {
  const { cut, mode, divided } = useEngine();
  if (!divided || cut < 0.012 || cut > 0.988) return null;
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.parentElement!.getBoundingClientRect();
    engine.setSplit((e.clientX - r.left) / r.width);
  };
  const key = (e: KeyboardEvent) => { const d = e.key === "ArrowLeft" ? -0.03 : e.key === "ArrowRight" ? 0.03 : 0; if (d) { engine.setSplit(cut + d); e.preventDefault(); } };
  return (
    <div role="slider" tabIndex={0} aria-label="Divider between the two models" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(cut * 100)} style={{ left: `${cut * 100}%`, opacity: mode === "split" ? 1 : 0.5 }}
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={move} onKeyDown={key}
      className="group absolute inset-y-0 z-10 w-12 -translate-x-1/2 cursor-ew-resize touch-none outline-none">
      <i className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.18)]" />
      <span className="absolute left-1/2 top-[74%] grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-[#15171a] shadow-[0_4px_16px_rgb(0_0_0/0.35)] transition-transform duration-200 ease-[var(--smooth)] group-hover:scale-110 group-active:scale-95 group-focus-visible:ring-4 group-focus-visible:ring-[#74bcff]"><ChevronsLeftRight className="size-5" aria-hidden="true" /></span>
    </div>
  );
}

export function Stage({ wide, onWide }: { wide: boolean; onWide?: () => void }) {
  const { lab, mode, names, divided, error, touched, state } = useEngine(), box = useRef<HTMLElement>(null), [over, setOver] = useState(false);
  useLayoutEffect(() => { attach(box.current); return () => attach(null); }, []);
  const files = (e: DragEvent) => e.dataTransfer.types.includes("Files"), noModels = lab.noWipe?.(state) && !lab.sideBySide;
  const wheel = lab.controls.some((c) => c.kind === "range" && c.id === lab.wheel && (!c.show || c.show(state)));
  const hint = lab.drag && (!noModels || state.photo) && lab.drag.hint || (wheel && `${matchMedia("(pointer: coarse)").matches ? "Pinch" : "Scroll"} to ${lab.wheelDoes}`);
  return (
    <main ref={box} className="stage relative h-full min-h-0 overflow-hidden rounded-[24px] bg-[#0a1216]"
      onDragOver={(e) => { if (files(e)) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
      onDrop={(e) => { if (files(e)) { e.preventDefault(); setOver(false); engine.addPhoto(e.dataTransfer.files[0]); } }}>
      <Divider />
      <div className="absolute right-3 top-3 z-20 flex items-center gap-2">
        {hint && !touched && <p className="swap-in pointer-events-none flex h-10 items-center gap-2 rounded-full bg-glass px-4 text-[13px] font-medium text-white backdrop-blur-md"><Hand className="size-4" aria-hidden="true" />{hint}</p>}
        <IconButton glass label="Start again" onClick={engine.reset}><RotateCcw /></IconButton>
        {onWide && <IconButton glass label={wide ? "Show the controls" : "Hide the controls"} onClick={onWide}>{wide ? <Minimize2 /> : <Maximize2 />}</IconButton>}
      </div>
      {!noModels && (
        <Segment<Mode> glass name="Model" value={mode} onChange={engine.setMode} className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2"
          options={[{ label: names[0], value: "globe", dot: "#4aa3f5" }, { label: divided ? "Split" : "Both", value: "split" }, { label: names[1], value: "flat", dot: "#f58a3c" }]} />
      )}
      <AnimatePresence>
        {over && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="pointer-events-none absolute inset-3 z-30 grid place-content-center justify-items-center gap-3 rounded-[16px] border-2 border-dashed border-white/70 bg-black/70 text-lg font-semibold text-white"><ImagePlus className="size-8" aria-hidden="true" />Drop your photo to check it</motion.div>}
      </AnimatePresence>
      {error && <p className="absolute inset-0 z-30 grid place-content-center bg-[#0a1216] p-6 text-center text-white">{error}</p>}
    </main>
  );
}

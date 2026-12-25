import { ImagePlus, Play, Square, X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { FluidSlider } from "../beui/range-slider-fluid";
import { cn } from "../beui/utils";
import { engine, useEngine, usePick } from "../engine";
import type { Control } from "../labs/types";
import { Chips, Segment } from "./bits";

type Of<K extends Control["kind"]> = Extract<Control, { kind: K }>;

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid gap-2"><span className="px-1 text-[13px] font-medium text-muted-foreground">{label}</span>{children}</div>
);

function Range({ c }: { c: Of<"range"> }) {
  const v = engine.state[c.id];
  // long scales, such as hill to Space Station, move in equal ratios
  const to = (x: number) => (c.log ? (Math.log(x / c.min) / Math.log(c.max / c.min)) * 1000 : x);
  const from = (x: number) => (c.log ? c.min * (c.max / c.min) ** (x / 1000) : x);
  const hold = () => {
    engine.hold(true);
    const done = () => { engine.hold(false); removeEventListener("pointerup", done); removeEventListener("pointercancel", done); };
    addEventListener("pointerup", done); addEventListener("pointercancel", done);
  };
  return (
    <div className="grid gap-2" onPointerDownCapture={(e) => { if ((e.target as Element).closest('[role="slider"], .touch-none')) hold(); }}>
      <FluidSlider label={c.label} aria-label={c.label} value={to(v)} min={c.log ? 0 : c.min} max={c.log ? 1000 : c.max} step={c.log ? 1 : c.step ?? 1}
        format={() => c.fmt(v)} onValueChange={(x) => engine.set(c.id, from(x))} />
      {c.marks && <Chips name={`${c.label} presets`} value={v} options={c.marks.map(([label, value]) => ({ label, value }))} onChange={(x) => engine.glide(c, x)} />}
    </div>
  );
}

function Choice({ c }: { c: Of<"choice"> }) {
  const options = c.options.map(([label, value]) => ({ label, value })), props = { name: c.label, value: engine.state[c.id], options, onChange: (v: number) => engine.set(c.id, v) };
  return <Field label={c.label}>{options.length <= 4 && c.options.map((o) => o[0]).join("").length <= 34 ? <Segment {...props} /> : <Chips {...props} />}</Field>;
}

function NumberBox({ c }: { c: Of<"number"> }) {
  const s = engine.state, [unit, per] = s.imperial && c.per ? c.per : [c.unit, c.base], [text, setText] = useState<string | null>(null);
  const good = (t: string) => t !== "" && Number(t) * per >= c.min * c.base && Number(t) * per <= c.max * c.base;
  const bad = text !== null && !good(text);
  return (
    <label className="grid min-w-0 gap-2">
      <span className="px-1 text-[13px] font-medium text-muted-foreground">{c.label}</span>
      <span className={cn("flex h-11 items-center rounded-full bg-muted pl-4 pr-4 ring-inset focus-within:ring-2 focus-within:ring-globe", bad && "ring-2 ring-red-600 focus-within:ring-red-600")}>
        <input type="number" inputMode="decimal" step="any" aria-invalid={bad} value={text ?? String(Number((s[c.id] / per).toPrecision(5)))}
          onChange={(e) => { setText(e.target.value); if (good(e.target.value)) engine.set(c.id, Number(e.target.value) * per); }} onBlur={() => setText(null)}
          className="w-0 min-w-0 flex-1 bg-transparent text-base font-semibold tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
        <span className="text-sm text-muted-foreground">{unit}</span>
      </span>
    </label>
  );
}

function PhotoButton({ c }: { c: Of<"photo"> }) {
  const note = usePick((e) => e.photoNote), has = !!engine.state.photo;
  return (
    <div className="grid gap-2">
      <label className={cn("press relative flex cursor-pointer items-center justify-center gap-2.5 font-semibold focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-globe", has ? "h-11 rounded-full bg-muted hover:bg-foreground/12" : "h-24 flex-col rounded-[20px] border-2 border-dashed border-foreground/20 hover:border-foreground/50 hover:bg-muted")}>
        <ImagePlus className="size-5" aria-hidden="true" />{has ? "Change photo" : c.label}
        <input type="file" accept="image/*" aria-label={c.label} className="absolute inset-0 w-full cursor-pointer opacity-0" onChange={(e) => { engine.addPhoto(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      <p role="status" className={cn("px-1 text-[13px]", note ? "font-medium text-red-700 dark:text-red-300" : "text-muted-foreground")}>{note || "Choose one or drop it on the picture. It stays on your device."}</p>
    </div>
  );
}

function Action({ c }: { c: Of<"action"> }) {
  const run = c.id === "run" && !!engine.state.run, off = c.id === "remove", Icon = run ? Square : off ? X : Play;
  return (
    <button type="button" onClick={() => engine.act(c.id)} className={cn("press flex h-12 w-full items-center justify-center gap-2.5 rounded-full text-[15px] font-semibold", off ? "h-11 bg-muted hover:bg-foreground/12" : "bg-primary text-primary-foreground hover:opacity-90")}>
      <Icon className={cn("size-4", !off && "fill-current")} aria-hidden="true" /><span key={String(run)} className="swap-in">{run ? "Stop" : c.label}</span>
    </button>
  );
}

export function Controls() {
  const { lab, state } = useEngine(), box = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = box.current, f = (e: DragEvent) => e.preventDefault(); el?.addEventListener("dragover", f); return () => el?.removeEventListener("dragover", f); }, []);
  const shown = lab.controls.filter((c) => !c.show || c.show(state)), numbers = shown.filter((c) => c.kind === "number");
  const acts = lab.controls[0].kind === "photo" ? [] : shown.filter((c) => c.kind === "action"); // the main button comes first
  return (
    <div ref={box} className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {acts.map((c) => <Action key={c.id} c={c as Of<"action">} />)}
      {shown.map((c) => {
        if (c.kind === "range") return <Range key={c.id} c={c} />;
        if (c.kind === "choice") return <Choice key={c.id} c={c} />;
        if (c.kind === "photo") return <PhotoButton key="photo" c={c} />;
        if (c.kind === "number") return c === numbers[0] ? <div key="numbers" className="grid grid-cols-2 gap-3">{numbers.map((n) => <NumberBox key={n.id} c={n as Of<"number">} />)}</div> : null;
        return acts.includes(c) ? null : <Action key={c.id} c={c} />;
      })}
    </div>
  );
}

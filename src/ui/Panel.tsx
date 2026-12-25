import { ArrowLeft, ArrowRight } from "lucide-react";
import { motion } from "motion/react";
import { memo, useEffect, useRef } from "react";
import { BouncyAccordion } from "../beui/bouncy-accordion";
import { cn } from "../beui/utils";
import { engine, useEngine, usePick } from "../engine";
import { IconButton, Pop } from "./bits";
import { Controls } from "./Controls";
import { Graph } from "./Graph";

/** The main measurement as two big numbers. */
function Readings() {
  const { lab, state, names, live } = useEngine(), [main] = lab.readings(state);
  const long = Math.max(main[1].length, main[2].length), size = long <= 8 ? "text-[30px]" : long <= 14 ? "text-xl" : "text-base"; // both the same, so they compare fairly
  return (
    <section aria-label="Measurements" className="grid gap-3">
      <h2 className="px-1 text-[13px] font-medium text-muted-foreground">{main[0]}</h2>
      <div className="grid grid-cols-2 gap-2">
        {([["globe", 0], ["flat", 1]] as const).map(([k, i]) => (
          <div key={k} data-main={k} className="grid min-h-[92px] content-between gap-2 rounded-[20px] p-4" style={{ background: `color-mix(in oklab, var(--${k}) 11%, var(--card))` }}>
            <span className="flex items-center gap-2 text-[13px] font-medium"><i className="size-2 rounded-full" style={{ background: `var(--${k})` }} />{names[i]}</span>
            <b className={cn("font-semibold leading-[1.08] tracking-tight tabular-nums", size)} style={{ color: `var(--${k})` }}><Pop text={main[i + 1]} live={live} /></b>
          </div>
        ))}
      </div>
    </section>
  );
}

function MoreReadings() {
  const { lab, state, live } = useEngine(), rest = lab.readings(state).slice(1);
  return rest.length > 0 && (
    <section aria-label="More measurements">
        <dl className="grid gap-1.5 px-1">
          {rest.map((r) => (
            <div key={r[0]} data-row className="grid grid-cols-2 gap-x-4 gap-y-0.5 border-t border-border pt-2 first:border-t-0">
              <dt className="col-span-2 text-[13px] text-muted-foreground">{r[0]}</dt>
              {([["globe", 1], ["flat", 2]] as const).map(([k, i]) => <dd key={k} className="flex items-baseline gap-2 text-[15px] font-semibold leading-snug tabular-nums"><i className="size-1.5 shrink-0 -translate-y-0.5 rounded-full" style={{ background: `var(--${k})` }} /><Pop text={r[i]} live={live} /></dd>)}
            </div>
          ))}
        </dl>
    </section>
  );
}

const Notes = memo(function Notes() {
  const lab = usePick((e) => e.lab);
  return <BouncyAccordion key={lab.id} classNames={{ item: "bg-muted", title: "text-[15px] font-semibold", description: "grid gap-2.5 text-foreground/85" }} items={[{ id: "notes", title: "What this shows and doesn't", description: lab.notes.map((n) => <p key={n}>{n}</p>) }]} />;
});

export const Panel = memo(function Panel() {
  const lab = usePick((e) => e.lab), claim = usePick((e) => e.claim), box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollTo(0, 0); }, [lab, claim]);
  return (
    <motion.div layoutScroll ref={box} className="panel h-full overflow-y-auto overscroll-contain p-5 [scrollbar-width:thin]">
      <div key={claim?.says ?? lab.id} className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <header className="reveal grid gap-2">
          {claim && (
            <div className="-ml-1 mb-1 flex items-center gap-2">
              <button type="button" onClick={engine.openClaims} className="press flex min-h-10 items-center gap-2 rounded-full bg-muted pl-3 pr-4 text-sm font-medium hover:bg-foreground/12"><ArrowLeft className="size-4" aria-hidden="true" />All claims</button>
              <span className="flex-1" />
              <IconButton label="Previous claim" className="bg-muted hover:bg-foreground/12" onClick={() => engine.step(-1)}><ArrowLeft /></IconButton>
              <IconButton label="Next claim" className="bg-muted hover:bg-foreground/12" onClick={() => engine.step(1)}><ArrowRight /></IconButton>
            </div>
          )}
          <h1 className="text-balance text-2xl font-semibold leading-[1.12] tracking-tight">{claim ? `“${claim.says}”` : lab.title}</h1>
          <p className="text-[15px] leading-snug text-muted-foreground">{claim ? claim.answer : lab.lead}</p>
        </header>
        <div className="reveal" style={{ "--i": 1 } as React.CSSProperties}><Readings /></div>
        <div className="reveal" style={{ "--i": 2 } as React.CSSProperties}><Controls /></div>
        <div className="reveal" style={{ "--i": 3 } as React.CSSProperties}><Graph /></div>
        <MoreReadings />
        <Notes />
      </div>
    </motion.div>
  );
});

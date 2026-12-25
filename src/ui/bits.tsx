import { motion, useReducedMotion } from "motion/react";
import { type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode, useId, useRef } from "react";
import { SPRING_LAYOUT } from "../beui/ease";
import { cn } from "../beui/utils";

/** Text whose digits spring in as they change. While a value is being dragged it just updates. */
export function Pop({ text, live }: { text: string; live: boolean }) {
  const slots = useRef<{ ch: string; id: number; pop: boolean }[]>([]);
  const old = slots.current, first = old.length === 0;
  // lined up from the right, so 9.9 to 10.1 keeps its units in place
  slots.current = [...text].map((ch, i) => {
    const was = old[old.length - text.length + i];
    return was?.ch === ch ? was : { ch, id: (was?.id ?? 0) + 1, pop: !first && !live && /\d/.test(ch) };
  });
  return (
    <span>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" className="whitespace-pre-wrap">{slots.current.map((s, i) => <span key={`${text.length - i}:${s.id}`} className={s.pop ? "digit-in" : undefined}>{s.ch}</span>)}</span>
    </span>
  );
}

/** Round icon button. "glass" is for buttons on top of the picture. */
export function IconButton({ label, glass, className, children, ...rest }: { label: string; glass?: boolean; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} title={label} {...rest}
      className={cn("press grid size-10 shrink-0 place-items-center rounded-full [&_svg]:size-[18px]", glass ? "bg-glass text-white backdrop-blur-md hover:bg-black" : "bg-card text-foreground hover:bg-muted", className)}>
      {children}
    </button>
  );
}

const arrows: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
/** Arrow keys for a row of options, as in any radio group. */
function onArrows(e: KeyboardEvent<HTMLElement>) {
  const by = arrows[e.key];
  if (!by) return;
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')], at = all.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  e.preventDefault();
  const next = all[(at + by + all.length) % all.length];
  next.focus(); next.click();
}

interface Options<T> { name: string; value: T; options: { label: string; value: T; dot?: string }[]; onChange: (v: T) => void }

/** Options in one pill, with a marker that slides to the chosen one. */
export function Segment<T extends string | number>({ name, value, options, onChange, glass, className }: Options<T> & { glass?: boolean; className?: string }) {
  const id = useId(), reduce = useReducedMotion(), any = options.some((o) => o.value === value);
  return (
    <div role="radiogroup" aria-label={name} onKeyDown={onArrows} className={cn("flex rounded-full p-1", glass ? "bg-glass text-white backdrop-blur-md" : "bg-muted", className)}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button key={o.label} type="button" role="radio" aria-checked={on} tabIndex={on || (!any && i === 0) ? 0 : -1} onClick={() => onChange(o.value)}
            className={cn("press relative flex min-h-9 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full px-3.5 text-sm font-medium", glass ? (on ? "text-[#15171a]" : "text-white/85 hover:text-white") : on ? "text-foreground" : "text-muted-foreground hover:text-foreground")}>
            {on && <motion.span layoutId={id} transition={reduce ? { duration: 0 } : SPRING_LAYOUT} className={cn("absolute inset-0 rounded-full", glass ? "bg-white" : "bg-card shadow-[0_1px_3px_rgb(0_0_0/0.14)] dark:bg-white/15")} />}
            {o.dot && <span className="relative size-2 rounded-full" style={{ background: o.dot }} />}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Separate pills, for longer lists and presets. */
export function Chips<T extends string | number>({ name, value, options, onChange }: Options<T>) {
  const any = options.some((o) => o.value === value);
  return (
    <div role="radiogroup" aria-label={name} onKeyDown={onArrows} className="flex flex-wrap gap-1.5">
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <button key={o.label} type="button" role="radio" aria-checked={on} tabIndex={on || (!any && i === 0) ? 0 : -1} onClick={() => onChange(o.value)}
            className={cn("press min-h-8 rounded-full px-3 text-[13px] font-medium pointer-coarse:min-h-10", on ? "bg-primary text-primary-foreground" : "bg-muted text-foreground hover:bg-foreground/12")}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

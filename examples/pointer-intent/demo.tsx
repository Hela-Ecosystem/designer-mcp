import type { IntentMode } from "./intent.js";
import { createHoverController } from "./intent.js";

// React and ReactDOM are the local, lockfile-resolved React 18 UMD builds.
const { useEffect, useId, useLayoutEffect, useRef, useState } = React;
const ROOT_ITEMS = [
  { label: "Design", commands: ["Typography", "Colour", "Spacing"] },
  { label: "Build", commands: ["Components", "Tokens", "Templates"] },
  { label: "Review", commands: ["Contrast", "Keyboard", "Motion"] },
];

function MenuDemo({ mode, label, side }: { mode: IntentMode; label: string; side: "left" | "right" }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const [selected, setSelected] = useState("No command yet");
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const parents = useRef<HTMLDivElement>(null);
  const submenu = useRef<HTMLDivElement>(null);
  const rows = useRef<(HTMLButtonElement | null)[]>([]);
  const children = useRef<(HTMLButtonElement | null)[]>([]);
  const current = useRef<number | null>(null);
  const focusChild = useRef(false);
  const controller = useRef<ReturnType<typeof createHoverController> | null>(null);

  function activate(row: number | null, focus = false) {
    // Don't remove the currently focused submenu item without returning focus.
    if (current.current !== row && submenu.current?.contains(document.activeElement)) {
      rows.current[current.current ?? 0]?.focus();
    }
    current.current = row;
    focusChild.current = focus;
    setActive(row);
    if (focus && row !== null && submenu.current?.dataset.row === String(row)) {
      children.current[0]?.focus();
      focusChild.current = false;
    }
  }

  useLayoutEffect(() => {
    if (focusChild.current) {
      children.current[0]?.focus();
      focusChild.current = false;
    }
  }, [active]);

  useEffect(() => {
    const c = createHoverController({
      mode,
      geometry: () => submenu.current && parents.current
        ? { panel: submenu.current.getBoundingClientRect(), parent: parents.current.getBoundingClientRect() }
        : null,
      activate: row => activate(row),
    });
    controller.current = c;
    return () => { c.reset(); controller.current = null; };
  }, [mode, side]);

  function close(returnFocus: boolean) {
    controller.current?.reset();
    current.current = null;
    focusChild.current = false;
    setActive(null);
    setOpen(false);
    if (returnFocus) trigger.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    function outside(e: PointerEvent) {
      if (e.target instanceof Node && !root.current?.contains(e.target)) close(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  function show(last = false) {
    controller.current?.reset();
    setOpen(true);
    requestAnimationFrame(() => rows.current[last ? ROOT_ITEMS.length - 1 : 0]?.focus());
  }

  function move(items: (HTMLButtonElement | null)[], index: number, key: string) {
    const n = items.length;
    const next = key === "Home" ? 0 : key === "End" ? n - 1 :
      (index + (key === "ArrowDown" ? 1 : -1) + n) % n;
    items[next]?.focus();
  }

  function select(command: string) { setSelected(command); close(true); }
  const verticalKeys = ["ArrowUp", "ArrowDown", "Home", "End"];

  return (
    <section className="card" data-mode={mode}>
      <h2>{label}</h2>
      <p className="caption">{mode === "immediate" ? "Switch on entry" : mode === "fixed" ? "Every switch waits 250 ms" : "Delay only while moving toward the flyout"}</p>
      <div ref={root} className={`workspace ${side}`}
        onPointerLeave={e => { if (e.pointerType === "mouse") controller.current?.reset(); }}
        onBlur={e => {
          if (e.relatedTarget instanceof Node && !root.current?.contains(e.relatedTarget)) close(false);
        }}>
        <button ref={trigger} className="trigger" aria-haspopup="menu" aria-expanded={open}
          aria-controls={open ? `${id}-parents` : undefined}
          onClick={() => open ? close(true) : show()}
          onKeyDown={e => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); show(e.key === "ArrowUp"); }
            if (e.key === "Escape" && open) { e.preventDefault(); close(true); }
          }}>Commands <span aria-hidden="true">▾</span></button>
        {open && (
          <div className="menu-layout" onPointerMoveCapture={e => { if (e.pointerType === "mouse") controller.current?.point(e.clientX, e.clientY); }}>
            <div ref={parents} id={`${id}-parents`} className="menu parent-menu" role="menu" aria-label="Commands">
              {ROOT_ITEMS.map((item, i) => (
                <div className="menu-row" role="none" key={item.label}>
                  <button ref={el => { rows.current[i] = el; }} className="row" role="menuitem" tabIndex={-1}
                    aria-haspopup="menu" aria-expanded={active === i}
                    aria-controls={active === i ? `${id}-submenu` : undefined}
                    onPointerEnter={e => {
                      if (e.pointerType !== "mouse") return;
                      controller.current?.point(e.clientX, e.clientY);
                      controller.current?.enter(i, current.current);
                    }}
                    onPointerLeave={e => {
                      if (e.pointerType === "mouse") controller.current?.cancel();
                    }}
                    onClick={() => { controller.current?.reset(); activate(i, true); }}
                    onKeyDown={e => {
                      controller.current?.reset();
                      if (verticalKeys.includes(e.key)) {
                        e.preventDefault(); activate(null); move(rows.current, i, e.key);
                      } else if (e.key === "ArrowRight" || e.key === "Enter" || e.key === " ") {
                        e.preventDefault(); activate(i, true);
                      } else if (e.key === "Escape") { e.preventDefault(); close(true); }
                      else if (e.key === "Tab") { close(false); trigger.current?.focus(); }
                    }}>
                    {item.label}<span aria-hidden="true">{side === "left" ? "‹" : "›"}</span>
                  </button>
                  {active === i && (
                    <div ref={submenu} data-row={i} id={`${id}-submenu`} className="menu submenu" role="menu" aria-label={item.label}
                      onPointerEnter={e => { if (e.pointerType === "mouse") controller.current?.reset(); }}>
                      {item.commands.map((command, j) => (
                        <button key={command} ref={el => { children.current[j] = el; }} className="row" role="menuitem" tabIndex={-1}
                          onClick={() => select(command)}
                          onKeyDown={e => {
                            controller.current?.reset();
                            if (verticalKeys.includes(e.key)) { e.preventDefault(); move(children.current, j, e.key); }
                            else if (e.key === "ArrowLeft" || e.key === "Escape") {
                              e.preventDefault(); rows.current[i]?.focus(); activate(null);
                            } else if (e.key === "Tab") { close(false); trigger.current?.focus(); }
                          }}>{command}</button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <p className="result" aria-live="polite">{selected}</p>
    </section>
  );
}

function Demo() {
  const [side, setSide] = useState<"left" | "right">("right");
  const [mounted, setMounted] = useState(true);
  return (
    <main>
      <header><p className="eyebrow">HeLa Phenotype / interaction recipe</p><h1>Pointer-intent submenus</h1>
        <p>Open Commands, hover Design, then move diagonally down toward Spacing across Build. Compare all three menus. Pause on Build to switch; click or use the keyboard on any mode.</p>
      </header>
      <div className="toolbar">
        <label>Flyout direction <select value={side} onChange={e => setSide(e.target.value as "left" | "right")}><option value="right">Right</option><option value="left">Left</option></select></label>
        <button onClick={() => setMounted(v => !v)}>{mounted ? "Unmount demos" : "Mount demos"}</button>
      </div>
      {mounted && <div className="grid" key={side}>
        <MenuDemo mode="immediate" label="01 / Immediate" side={side} />
        <MenuDemo mode="fixed" label="02 / Fixed delay" side={side} />
        <MenuDemo mode="intent" label="03 / Pointer intent" side={side} />
      </div>}
      <small>Keyboard: menu button or ↓, then ↑ / ↓, Home / End, → to open, ← or Escape to return, Enter to activate. Touch: tap to open and select.</small>
    </main>
  );
}
(ReactDOM as unknown as typeof import("react-dom/client")).createRoot(document.getElementById("root")!).render(<Demo />);

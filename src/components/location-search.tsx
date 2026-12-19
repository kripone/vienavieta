"use client";
// Meklējama vietas izvēle (pilsētas, rajoni, novadi, vietas): rakstot filtrē
// variantus, diakritiskās zīmes nav svarīgas ("jurmala" atrod "Jūrmala",
// "riga" — "Rīga"). Koplieto ātrie īpašumu filtri un pilnais filtru panelis,
// lai abās vietās meklēšana uzvestos vienādi. Vērtības ("r:id", "p:id",
// "g:pieriga") ir tieši tās pašas, ko filtri lietoja līdz šim, tāpēc
// meklēšanas loģika nemainās — mainās tikai izvēles veids.
import { useEffect, useMemo, useRef, useState } from "react";
import { useT } from "@/i18n/client";

/** "Jūrmala" → "jurmala", "Rīga" → "riga": salīdzināšanai bez garumzīmēm. */
export function normLoc(s: string): string {
  return s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Vai nosaukums atbilst vaicājumam (jebkurā vietā, ne tikai no sākuma). */
export function locMatches(name: string, query: string): boolean {
  const q = normLoc(query.trim());
  if (!q) return true;
  return normLoc(name).includes(q);
}

export type LocChoice = { value: string; label: string; group?: string };

/** Viena izvēle (combobox): teksta lauks + nolaižamais saraksts ar grupām.
    Ar tukšu ievadi rāda pilnu sarakstu kā līdz šim; rakstot — tikai
    atbilstošos variantus. Bultiņas/Enter/Escape atbalstīti. */
export function LocationCombobox({
  value,
  choices,
  onChange,
  label,
  placeholder,
}: {
  value: string;
  choices: LocChoice[];
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
}) {
  const { t } = useT();
  const selected = choices.find((c) => c.value === value);
  const [text, setText] = useState(selected?.label ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);

  // ja vērtība mainās citur (URL, filtru panelis, "Notīrīt filtrus"), rādi tās nosaukumu
  useEffect(() => { setText(choices.find((c) => c.value === value)?.label ?? ""); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = useMemo(() => {
    const q = normLoc(text.trim());
    if (!q) return choices;
    return choices.filter((c) => normLoc(c.label).includes(q) || (c.group ? normLoc(c.group).includes(q) : false));
  }, [choices, text]);

  useEffect(() => { setActive(0); }, [text]);

  // klikšķis ārpusē aizver sarakstu un atjauno izvēlētās vietas nosaukumu
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
        setText(choices.find((c) => c.value === value)?.label ?? "");
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open, choices, value]);

  function pick(c: LocChoice) {
    onChange(c.value);
    setText(c.label);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") { e.preventDefault(); if (!open) setOpen(true); else setActive((a) => Math.min(a + 1, filtered.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") { if (open && filtered[active]) { e.preventDefault(); pick(filtered[active]); } }
    else if (e.key === "Escape") { setOpen(false); setText(choices.find((c) => c.value === value)?.label ?? ""); }
  }

  let lastGroup: string | undefined;
  return (
    <div className="loc-combo" ref={boxRef}>
      <input
        type="text"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls="loc-combo-list"
        aria-activedescendant={open && filtered[active] ? `loc-opt-${filtered[active].value || "all"}` : undefined}
        autoComplete="off"
        placeholder={placeholder}
        value={text}
        onFocus={() => setOpen(true)}
        onChange={(e) => { setText(e.target.value); setOpen(true); }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <div className="loc-combo-list" id="loc-combo-list" role="listbox" aria-label={label}>
          {filtered.length === 0 && <div className="loc-combo-empty">{t("Neviena vieta nav atrasta")}</div>}
          {filtered.map((c, i) => {
            const head = c.group !== lastGroup ? c.group : undefined;
            lastGroup = c.group;
            return (
              <div key={c.value || "all"}>
                {head && <div className="loc-combo-group">{head}</div>}
                <button
                  type="button"
                  role="option"
                  id={`loc-opt-${c.value || "all"}`}
                  aria-selected={c.value === value}
                  className={`loc-combo-item${i === active ? " active" : ""}`}
                  onMouseDown={(e) => { e.preventDefault(); pick(c); }}
                  onMouseEnter={() => setActive(i)}
                >
                  {c.label}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

import type {
  CuisineLevel,
  CuisinePref,
  PreferenceOptions,
} from "../../api/preferences";
import "./PreferencePickers.css";

const LEVELS: { value: CuisineLevel | "okay"; label: string }[] = [
  { value: "love", label: "Love" },
  { value: "okay", label: "Okay" },
  { value: "never", label: "Never" },
];

/** One Love / Okay / Never row per cuisine. Okay means no entry. */
export default function CuisinePicker({
  options,
  value,
  onChange,
}: {
  options: PreferenceOptions["cuisines"];
  value: CuisinePref[];
  onChange: (next: CuisinePref[]) => void;
}) {
  const levelOf = (cuisine: CuisinePref["cuisine"]) =>
    value.find((p) => p.cuisine === cuisine)?.level ?? "okay";

  const choose = (
    cuisine: CuisinePref["cuisine"],
    level: CuisineLevel | "okay",
  ) => {
    const rest = value.filter((p) => p.cuisine !== cuisine);
    onChange(level === "okay" ? rest : [...rest, { cuisine, level }]);
  };

  return (
    <div className="pref-cuisines">
      {options.map((c) => {
        const current = levelOf(c.value);
        return (
          <div key={c.value} className="pref-cuisine">
            <span className="pref-cuisine-name" aria-hidden="true">
              {c.emoji} {c.label}
            </span>
            <div className="pref-seg" role="radiogroup" aria-label={c.label}>
              {LEVELS.map((l) => (
                <button
                  key={l.value}
                  type="button"
                  role="radio"
                  aria-checked={current === l.value}
                  className={`pref-seg-item${current === l.value ? " sel" : ""}`}
                  onClick={() => choose(c.value, l.value)}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

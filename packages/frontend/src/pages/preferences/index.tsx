import { useEffect, useRef, useState } from "react";
import {
  fetchMine,
  savePreferences,
  unhideMeal,
  type CuisinePref,
  type DietType,
  type FoodTag,
  type PreferencesDraft,
  type PreferencesView,
} from "../../api/preferences";
import { usePreferencesStore } from "../../store/usePreferencesStore";
import { createSerialSaver } from "../../utils/preferences";
import { useToast } from "../../hooks/useToast";
import AppToast from "../../components/AppToast";
import PageTitle from "../../components/ui/PageTitle";
import Button from "../../components/ui/Button";
import DishPhoto from "../../components/ui/DishPhoto";
import DietPicker from "../../components/preferences/DietPicker";
import AvoidPicker from "../../components/preferences/AvoidPicker";
import CuisinePicker from "../../components/preferences/CuisinePicker";
import "../../styles/pages/preferences.css";

type Draft = {
  dietType: DietType;
  avoidTags: FoodTag[];
  cuisines: CuisinePref[];
};

const SAVE_ERROR = "Couldn't save your preferences. Please try again.";

const fromPrefs = (p: PreferencesView): Draft => ({
  dietType: p.dietType,
  avoidTags: p.avoidTags,
  // `?? []`: during a deploy the new web app can briefly read the old API
  cuisines: p.cuisines ?? [],
});

export default function Preferences() {
  const { options, prefs, loaded, load, setPrefs } = usePreferencesStore();
  const { toast, success, error } = useToast();

  // Initialised once from the store when prefs first become available.
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState(false);
  const [unhiding, setUnhiding] = useState<number[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (loaded) return;
    load().catch(() => setLoadFailed(true));
  }, [loaded, load]);

  useEffect(() => {
    if (draft === null && prefs) setDraft(fromPrefs(prefs));
  }, [draft, prefs]);

  // Handlers change identity every render; the saver is created once and
  // reaches the latest ones through this ref.
  const handlers = useRef({
    onResult: (
      _r: Awaited<ReturnType<typeof savePreferences>>,
      _pending: boolean,
    ) => {},
    onError: () => {},
  });
  handlers.current = {
    onResult: (res, pending) => {
      // Every success is a committed server state, applied in click order
      setPrefs(res.preferences);
      if (!pending) setSaved(true);
      const n = res.sync.replacedPlans + res.sync.removedPlans;
      if (n > 0) {
        success(
          `Updated ${n} meals in your saved plans to match your preferences.`,
        );
      }
    },
    onError: () => {
      setSaved(false);
      error(SAVE_ERROR);
      // Show what the server actually has (not a pre-burst snapshot)
      const show = (p: PreferencesView | null) => {
        if (!p) return;
        setPrefs(p);
        // A newer change started meanwhile: its own result decides
        if (saver.isIdle()) setDraft(fromPrefs(p));
      };
      fetchMine().then(show, (e) => {
        console.warn("Failed to reload preferences", e);
        show(usePreferencesStore.getState().prefs);
      });
    },
  };
  const saver = useRef(
    createSerialSaver(
      (d: PreferencesDraft) => savePreferences(d),
      (r, pending) => handlers.current.onResult(r, pending),
      () => handlers.current.onError(),
    ),
  ).current;

  const change = (patch: Partial<Draft>) => {
    if (!draft) return;
    const next = { ...draft, ...patch };
    setDraft(next);
    setSaved(false);
    saver({
      dietType: next.dietType,
      avoidTags: next.avoidTags,
      cuisines: next.cuisines,
    });
  };

  const showAgain = async (id: number) => {
    setUnhiding((s) => [...s, id]);
    try {
      const res = await unhideMeal(id);
      setPrefs(res.preferences);
    } catch {
      error(SAVE_ERROR);
    } finally {
      setUnhiding((s) => s.filter((x) => x !== id));
    }
  };

  if (!loaded || !options || !prefs || !draft) {
    return (
      <div className="pref-page">
        <div className="pref-loading">
          {loadFailed ? "Couldn't load preferences." : "Loading…"}
        </div>
      </div>
    );
  }

  return (
    <div className="pref-page">
      <PageTitle
        title="Preferences"
        status={saved ? <span className="pref-saved">✓ Saved</span> : undefined}
      />
      <p className="pref-sub">
        Every suggestion — random, shuffle and AI — follows these.
      </p>

      <section className="pref-sec">
        <h2>Diet</h2>
        <p>Pick the one that fits you best.</p>
        <DietPicker
          layout="segmented"
          options={options.dietTypes}
          value={draft.dietType}
          onChange={(dietType) => change({ dietType })}
        />
      </section>

      <section className="pref-sec">
        <h2>Avoid</h2>
        <p>Allergies, religion, or just “not for me”.</p>
        <AvoidPicker
          tagOptions={options.tags}
          avoidTags={draft.avoidTags}
          onTagsChange={(avoidTags) => change({ avoidTags })}
        />
      </section>

      <section className="pref-sec">
        <h2>Cuisines</h2>
        <p>More of what you love, none of what you don't.</p>
        <CuisinePicker
          options={options.cuisines ?? []}
          value={draft.cuisines}
          onChange={(cuisines) => change({ cuisines })}
        />
      </section>

      <section className="pref-sec">
        <h2>Hidden meals ({prefs.hiddenMeals.length})</h2>
        <p>Meals you marked “not for me”. We won't suggest them.</p>
        {prefs.hiddenMeals.length === 0 ? (
          <div className="pref-empty">No hidden meals.</div>
        ) : (
          prefs.hiddenMeals.map((m) => (
            <div key={m.id} className="pref-hidden">
              <DishPhoto
                className="pref-hidden-th"
                url={m.imageUrl}
                name={m.name}
              />
              <span className="pref-hidden-name">{m.name}</span>
              <Button
                variant="quiet"
                className="pref-hidden-undo"
                disabled={unhiding.includes(m.id)}
                onClick={() => showAgain(m.id)}
              >
                Show again
              </Button>
            </div>
          ))
        )}
      </section>

      <AppToast {...toast} />
    </div>
  );
}

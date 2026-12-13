import { create } from 'zustand';
import {
  fetchMine,
  fetchOptions,
  PreferenceOptions,
  PreferencesView,
} from '../api/preferences';

type PreferencesState = {
  options: PreferenceOptions | null;
  prefs: PreferencesView | null;
  loaded: boolean;
  load: () => Promise<void>;
  setPrefs: (p: PreferencesView) => void;
  /** Forget the signed-in user's preferences (call on logout). */
  reset: () => void;
};

// Bumped by reset(), so a load that started for the previous user is ignored
let generation = 0;

export const usePreferencesStore = create<PreferencesState>((set) => ({
  options: null,
  prefs: null,
  loaded: false,
  load: async () => {
    const started = generation;
    const [options, prefs] = await Promise.all([fetchOptions(), fetchMine()]);
    if (started !== generation) return;
    set({ options, prefs, loaded: true });
  },
  setPrefs: (p) => set({ prefs: p }),
  reset: () => {
    generation++;
    set({ options: null, prefs: null, loaded: false });
  },
}));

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
};

export const usePreferencesStore = create<PreferencesState>((set) => ({
  options: null,
  prefs: null,
  loaded: false,
  load: async () => {
    const [options, prefs] = await Promise.all([fetchOptions(), fetchMine()]);
    set({ options, prefs, loaded: true });
  },
  setPrefs: (p) => set({ prefs: p }),
}));

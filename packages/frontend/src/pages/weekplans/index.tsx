import '../../styles/pages/weekplans.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import dayjs from 'dayjs';
import axios from '../../utils/axios';
import AppToast from '../../components/AppToast';
import UndoToast from '../../components/UndoToast';
import FilterPill from '../../components/FilterPill';
import GroceryListModal from '../../components/GroceryListModal';
import VideoPreviewModal from '../../components/VideoPreviewModal';
import PlanAroundDialog from '../../components/PlanAroundDialog';
import WeekGrid from '../../components/WeekGrid';
import Button from '../../components/ui/Button';
import PageTitle from '../../components/ui/PageTitle';
import PlanStamp from '../../components/ui/PlanStamp';
import MealDetail from '../../components/ui/MealDetail';
import { useToast } from '../../hooks/useToast';
import { useHideMeal } from '../../hooks/useHideMeal';
import { useWeekPlan } from '../../hooks/useWeekPlan';
import { useSyncCountToast } from '../../hooks/useSyncCountToast';
import { useAiMealPlan, type AiDay } from '../../hooks/useAiMealPlan';
import { slotKey, type MealCardPlan } from '../../types/plan';
import { localToday } from '../../utils/date';
import { buildSkeletonPlans, getMealType } from '../../utils/mealPlan';
import { commitPayload } from '../../utils/planState';
import { datesInRange, formatRangeLabel, rangeTitle } from '../../utils/week';

const plural = (n: number) => `${n} change${n === 1 ? '' : 's'}`;

export default function WeekPlans() {
  const today = localToday();
  const { toast, success, error } = useToast();
  const week = useWeekPlan(today, { onError: error });
  const { slots, setSlots, status, dirtyKeys, editable } = week;
  useSyncCountToast(success);

  const [searchParams, setSearchParams] = useSearchParams();
  const [showPlanAround, setShowPlanAround] = useState(
    () => searchParams.get('ai') === 'true',
  );
  useEffect(() => {
    if (searchParams.get('ai') === 'true')
      setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  const [openKey, setOpenKey] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [showGrocery, setShowGrocery] = useState(false);
  /** the wish the current AI draft was planned around ('' = none) */
  const [preference, setPreference] = useState<string | null>(null);
  const [planning, setPlanning] = useState<{ daysReady: number } | null>(null);
  const [aiBusyKey, setAiBusyKey] = useState<string | null>(null);
  /** days the current "Plan around…" run has delivered */
  const aiDays = useRef<Set<string>>(new Set());

  // ── AI: "Plan around…" ──
  const { startGeneration, isConnecting } = useAiMealPlan({
    onDay: (day: AiDay) => {
      aiDays.current.add(day.date);
      setPlanning((p) => (p ? { daysReady: p.daysReady + 1 } : p));
      setSlots((prev) => {
        const meals: MealCardPlan[] = (day.meals ?? []).map((m) => ({
          date: day.date,
          typeId: m.typeId,
          mealId: m.mealId,
          mealName: m.mealId === null ? m.suggestion?.name : m.mealName,
          mealImageUrl: m.mealImageUrl ?? undefined,
          mealVideoUrl: m.mealVideoUrl ?? undefined,
          mealIngredients: m.mealIngredients,
          isOwnMeal: m.isOwnMeal,
          isAiSuggestion: m.mealId === null,
          reason: m.reason,
          suggestionIngredients: m.suggestion?.ingredients,
        }));
        return [...prev.filter((p) => p.date !== day.date), ...meals].sort(
          (a, b) => a.date.localeCompare(b.date) || a.typeId - b.typeId,
        );
      });
    },
    onDone: () => {
      setPlanning(null);
      // a run cut short leaves days undelivered: turn them into empty slots
      const missing = datesInRange(editable).filter(
        (d) => !aiDays.current.has(d),
      );
      if (missing.length === 0) return;
      setSlots((prev) =>
        prev.map((p) =>
          p.isSkeleton ? { date: p.date, typeId: p.typeId, mealId: null } : p,
        ),
      );
      const day = (d: string) => dayjs(d).format('ddd');
      const first = day(missing[0]);
      const last = day(missing[missing.length - 1]);
      error(
        `Couldn't plan ${missing.length === 1 ? first : `${first}–${last}`} · shuffle those meals or try again`,
      );
    },
    onError: (msg: string) => {
      setPlanning(null);
      error(msg);
      void week.reload();
    },
  });

  const planAround = async (wish: string) => {
    setShowPlanAround(false);
    setPreference(wish);
    setPlanning({ daysReady: 0 });
    aiDays.current = new Set();
    setSlots((prev) => [
      ...prev.filter((p) => p.date < today),
      ...buildSkeletonPlans(editable.start, editable.days),
    ]);
    await startGeneration(wish, editable.start, editable.days);
  };

  const aiRegenerate = async (p: MealCardPlan) => {
    const key = slotKey(p);
    setAiBusyKey(key);
    try {
      const res = await axios.post('/ai/regenerate-meal', {
        typeId: p.typeId,
        date: p.date,
        preference,
      });
      setSlots((prev) =>
        prev.map((s) =>
          slotKey(s) === key
            ? {
                ...s,
                mealId: res.data.mealId,
                mealName: res.data.mealName,
                mealImageUrl: res.data.mealImageUrl,
                mealVideoUrl: res.data.mealVideoUrl,
                mealIngredients: res.data.mealIngredients,
                isOwnMeal: res.data.isOwnMeal,
                isAiSuggestion: res.data.isAiSuggestion ?? true,
                reason: res.data.reason,
                suggestionIngredients: res.data.suggestion?.ingredients,
              }
            : s,
        ),
      );
    } catch {
      error('Failed to find another idea');
    } finally {
      setAiBusyKey(null);
    }
  };

  const saveToLibrary = async (p: MealCardPlan) => {
    if (!p.mealName) return;
    try {
      const res = await axios.post<{
        id: number;
        name: string;
        imageUrl: string;
      }>('/meals/me/save-ai', {
        typeId: p.typeId,
        name: p.mealName,
        ingredientNames: p.suggestionIngredients ?? [],
      });
      setSlots((prev) =>
        prev.map((s) =>
          slotKey(s) === slotKey(p)
            ? {
                ...s,
                mealId: res.data.id,
                isAiSuggestion: false,
                isOwnMeal: true,
                mealImageUrl: res.data.imageUrl || undefined,
                mealVideoUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(`how to cook ${p.mealName ?? ''}`)}`,
                mealIngredients: (p.suggestionIngredients ?? []).map(
                  (name, idx) => ({
                    id: idx,
                    name,
                  }),
                ),
              }
            : s,
        ),
      );
      success('Added to my dishes');
    } catch {
      error('Failed to add to my dishes');
    }
  };

  // ── "Don't suggest again" ──
  const hide = useHideMeal({
    plans: slots,
    // On a saved week the server already swapped the meal: keep the snapshot in step
    setPlans: status === 'planned' ? week.setSynced : setSlots,
    isSaved: status === 'planned',
    reloadSaved: week.reload,
    onError: error,
  });

  const save = useCallback(async () => {
    const blocked = await week.save();
    if (blocked.length > 0) {
      setOpenKey(slotKey(blocked[0]));
      error('Add or replace the new ideas before saving');
    }
  }, [week, error]);

  const reshuffleAll = () => {
    hide.dismissUndo();
    setPreference(null);
    void week.reshuffleAll();
  };

  // ── title row ──
  const label = formatRangeLabel(week.range);
  const n = dirtyKeys.size;
  const title =
    status === 'draft'
      ? `Draft · ${formatRangeLabel(editable)}`
      : `${rangeTitle(today)} · ${label}`;
  const statusLine = planning ? (
    <div>
      {`${preference ? `Planning around “${preference}”` : 'Planning your week'} · ${planning.daysReady} of ${editable.days} days`}
    </div>
  ) : (
    <div className='plan-status'>
      <PlanStamp state={status === 'draft' ? 'draft' : 'planned'} />
      {status === 'edited' && (
        <span className='plan-status-unsaved'>
          {`${n} unsaved ${n === 1 ? 'change' : 'changes'}`}
        </span>
      )}
    </div>
  );
  const canSave = commitPayload(slots, today).length > 0;

  const showPrimary = !planning && status !== 'planned';
  const actions = planning ? null : (
    <>
      {status === 'edited' ? (
        <Button variant='quiet' onClick={week.discard}>
          Discard
        </Button>
      ) : (
        <>
          <Button variant='quiet' onClick={reshuffleAll}>
            ↻ Reshuffle all
          </Button>
          <Button variant='quiet' onClick={() => setShowPlanAround(true)}>
            Plan around…
          </Button>
        </>
      )}
      <Button variant='quiet' onClick={() => setShowGrocery(true)}>
        Grocery list
      </Button>
      {showPrimary && (
        <Button
          variant='primary'
          className='wk-primary'
          onClick={save}
          busy={week.saving}
          disabled={!canSave}
        >
          {status === 'draft' ? 'Save week' : `Save ${plural(n)}`}
        </Button>
      )}
    </>
  );

  const openSlot = openKey
    ? (slots.find((p) => slotKey(p) === openKey) ?? null)
    : null;
  const busyKeys = aiBusyKey
    ? new Set([...Array.from(week.busyKeys), aiBusyKey])
    : week.busyKeys;
  const shuffleSlot = (p: MealCardPlan) =>
    p.isAiSuggestion && preference ? aiRegenerate(p) : week.shuffle(p);
  const onHide = openSlot ? hide.onHideFor(openSlot) : undefined;

  if (week.loading && slots.length === 0) {
    return <p className='wk-loading'>Loading your week…</p>;
  }

  return (
    <div className={`wk-page${showPrimary ? ' wk-page--primary' : ''}`}>
      <PageTitle
        title={title}
        italic={status === 'draft'}
        status={
          <>
            {statusLine}
            <FilterPill />
          </>
        }
        actions={actions}
      />

      <WeekGrid
        dates={datesInRange(week.range)}
        slots={slots}
        today={today}
        dirtyKeys={dirtyKeys}
        busyKeys={busyKeys}
        scratch={status === 'draft'}
        onOpen={(p) => setOpenKey(slotKey(p))}
        onShuffle={(p) => void shuffleSlot(p)}
      />

      <MealDetail
        plan={openSlot}
        typeLabel={openSlot ? getMealType(openSlot.typeId).label : ''}
        dateLabel={openSlot ? dayjs(openSlot.date).format('ddd MMM D') : ''}
        onClose={() => setOpenKey(null)}
        onVideo={setVideoUrl}
        onShuffle={openSlot ? () => void shuffleSlot(openSlot) : undefined}
        onHide={
          onHide
            ? () => {
                setOpenKey(null);
                onHide();
              }
            : undefined
        }
        hideDisabledReason={
          status === 'edited' ? 'Save or discard your changes first' : undefined
        }
        onSaveToLibrary={
          openSlot ? () => void saveToLibrary(openSlot) : undefined
        }
      />

      {showPlanAround && (
        <PlanAroundDialog
          isLoading={isConnecting}
          onGenerate={planAround}
          onClose={() => setShowPlanAround(false)}
        />
      )}
      {showGrocery && (
        <GroceryListModal
          plans={slots.filter((p) => p.date >= today)}
          onClose={() => setShowGrocery(false)}
        />
      )}
      <VideoPreviewModal url={videoUrl} onClose={() => setVideoUrl(null)} />
      <AppToast {...toast} />
      <UndoToast {...hide.undoToast} />
    </div>
  );
}

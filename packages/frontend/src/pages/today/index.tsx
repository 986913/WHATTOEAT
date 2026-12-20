import '../../styles/pages/today.css';
import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import dayjs from 'dayjs';
import axios from '../../utils/axios';
import AppToast from '../../components/AppToast';
import UndoToast from '../../components/UndoToast';
import FilterPill from '../../components/FilterPill';
import VideoPreviewModal from '../../components/VideoPreviewModal';
import PageTitle from '../../components/ui/PageTitle';
import PlanStamp from '../../components/ui/PlanStamp';
import MealTile from '../../components/ui/MealTile';
import MealDetail from '../../components/ui/MealDetail';
import Button from '../../components/ui/Button';
import { useToast } from '../../hooks/useToast';
import { useIsAdmin } from '../../hooks/useIsAdmin';
import { useHideMeal } from '../../hooks/useHideMeal';
import { useSyncCountToast } from '../../hooks/useSyncCountToast';
import { getPrepWeek } from '../../api/mealPrep';
import { slotKey, type MealCardPlan } from '../../types/plan';
import { localToday } from '../../utils/date';
import { getMealType, planRowToSlot } from '../../utils/mealPlan';
import { datesInRange, planRange, weekStartOf } from '../../utils/week';

const TYPES = [1, 2, 3];

/** "Fri–Sun not planned · Plan them →" for the later days with nothing saved. */
function unplannedNote(missing: string[]): string | null {
  if (missing.length === 0) return null;
  const first = dayjs(missing[0]).format('ddd');
  if (missing.length === 1) return `${first} not planned · Plan it →`;
  const last = dayjs(missing[missing.length - 1]).format('ddd');
  return `${first}–${last} not planned · Plan them →`;
}

/** Today: a read-only view of today's column of the saved week. */
export default function Today() {
  const today = localToday();
  const location = useLocation();
  const { toast, success, error } = useToast();
  const isAdmin = useIsAdmin();

  const [slots, setSlots] = useState<MealCardPlan[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [prepOn, setPrepOn] = useState(false);
  const [prepHasDish, setPrepHasDish] = useState(false);

  // Meal prep only applies to an admin on a Mon–Fri; any failure means "off"
  const prepDay = isAdmin && ![0, 6].includes(dayjs(today).day());

  const load = useCallback(async () => {
    try {
      const [res, prep] = await Promise.all([
        axios.get('/plans/me', {
          params: { from: today, to: planRange(today).end, sort: 'ASC' },
        }),
        prepDay
          ? getPrepWeek(weekStartOf(today)).catch(() => null)
          : Promise.resolve(null),
      ]);
      setSlots((Array.isArray(res.data) ? res.data : []).map(planRowToSlot));
      setPrepOn(prep?.enabled === true);
      setPrepHasDish(prep?.meal != null);
    } catch {
      error("Couldn't load today's meals");
    } finally {
      setLoaded(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today, prepDay]);

  useEffect(() => {
    void load();
  }, [load]);

  const todays = slots.filter((p) => p.date === today && p.mealId != null);
  useSyncCountToast(success, loaded && todays.length > 0);

  const hide = useHideMeal({
    plans: slots,
    setPlans: setSlots,
    isSaved: true,
    reloadSaved: load,
    onError: error,
  });

  if (!loaded) return <p className='td-loading'>Loading today…</p>;

  if (todays.length === 0) {
    // Nothing planned today: the week grid rolls a draft (keep onboarding's state)
    return <Navigate to='/home/wkplans' replace state={location.state} />;
  }

  const tomorrow = dayjs(today).add(1, 'day').format('YYYY-MM-DD');
  const tomorrows = slots
    .filter((p) => p.date === tomorrow && p.mealName)
    .sort((a, b) => a.typeId - b.typeId);
  const later = datesInRange(planRange(today)).slice(1);
  const note = unplannedNote(
    later.filter(
      (d) =>
        !slots.some(
          (p) =>
            p.date === d &&
            p.mealId != null &&
            !(prepOn && p.prep === 'locked'),
        ),
    ),
  );

  const openSlot = openKey
    ? (slots.find((p) => slotKey(p) === openKey) ?? null)
    : null;
  const onHide = openSlot ? hide.onHideFor(openSlot) : undefined;

  return (
    <div className='td-page'>
      <PageTitle
        title={dayjs(today).format('dddd, MMM D')}
        status={
          <>
            <div className='plan-status'>
              <PlanStamp state='planned' />
              <Link to='/home/wkplans'>see the week →</Link>
            </div>
            <FilterPill />
          </>
        }
      />

      <div className='td-meals'>
        {TYPES.map((typeId) => {
          const plan = todays.find((p) => p.typeId === typeId) ??
            slots.find((p) => p.date === today && p.typeId === typeId) ?? {
              date: today,
              typeId,
              mealId: null,
            };
          if (prepOn && typeId === 1) {
            return (
              <section key={typeId} className='td-meal'>
                <div className='td-type'>{getMealType(typeId).label}</div>
                <p className='td-ingredients'>— No breakfast · meal prep</p>
              </section>
            );
          }
          const hasMeal = plan.mealId != null;
          const prepPick = prepOn && typeId === 2 && !hasMeal && !prepHasDish;
          const locked = hasMeal && plan.prep === 'locked';
          const ingredients = plan.mealIngredients?.map((i) => i.name) ?? [];
          return (
            <section key={typeId} className='td-meal'>
              <div className='td-type'>{getMealType(typeId).label}</div>
              {prepPick ? (
                <Link to='/home/wkplans'>
                  <MealTile plan={{ ...plan, prep: 'pending' }} size='large' />
                </Link>
              ) : (
                <MealTile
                  plan={plan}
                  size='large'
                  onOpen={hasMeal ? () => setOpenKey(slotKey(plan)) : undefined}
                />
              )}
              {hasMeal && ingredients.length > 0 && (
                <p className='td-ingredients'>{ingredients.join(' · ')}</p>
              )}
              {locked && plan.mealVideoUrl && (
                <a
                  className='td-plan-link'
                  href={plan.mealVideoUrl}
                  target='_blank'
                  rel='noopener noreferrer'
                >
                  🔗 Recipe
                </a>
              )}
              {hasMeal && !locked && plan.mealVideoUrl && (
                <Button
                  variant='quiet'
                  className='td-video'
                  onClick={() => setVideoUrl(plan.mealVideoUrl!)}
                >
                  <i className='fa-solid fa-play' aria-hidden='true' /> Video
                </Button>
              )}
              {!hasMeal && !prepPick && (
                <Link className='td-plan-link' to='/home/wkplans'>
                  Plan it →
                </Link>
              )}
            </section>
          );
        })}
      </div>

      <div className='td-after'>
        {tomorrows.length > 0 && (
          <p>Tomorrow: {tomorrows.map((p) => p.mealName).join(' · ')}</p>
        )}
        {note && (
          <p>
            <Link to='/home/wkplans'>{note}</Link>
          </p>
        )}
      </div>

      <MealDetail
        plan={openSlot}
        typeLabel={openSlot ? getMealType(openSlot.typeId).label : ''}
        dateLabel={dayjs(today).format('ddd MMM D')}
        onClose={() => setOpenKey(null)}
        onVideo={setVideoUrl}
        onHide={
          onHide
            ? () => {
                setOpenKey(null);
                onHide();
              }
            : undefined
        }
        extraAction={<Link to='/home/wkplans'>Swap in week view →</Link>}
      />

      <VideoPreviewModal url={videoUrl} onClose={() => setVideoUrl(null)} />
      <AppToast {...toast} />
      <UndoToast {...hide.undoToast} />
    </div>
  );
}

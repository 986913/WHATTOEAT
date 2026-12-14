import '../../styles/pages/userplans.css';
import { useState } from 'react';
import dayjs from 'dayjs';
import AppToast from '../../components/AppToast';
import HistoryWeekView from '../../components/HistoryWeekView';
import VideoPreviewModal from '../../components/VideoPreviewModal';
import Button from '../../components/ui/Button';
import MealDetail from '../../components/ui/MealDetail';
import PageTitle from '../../components/ui/PageTitle';
import { useHistory } from '../../hooks/useHistory';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useToast } from '../../hooks/useToast';
import type { MealCardPlan } from '../../types/plan';
import { localToday } from '../../utils/date';
import { getMealType } from '../../utils/mealPlan';

/** History: what we ate recently, as text, newest week first. */
export default function UserPlans() {
  const today = localToday();
  const { toast, error } = useToast();
  const isMobile = useIsMobile();
  const history = useHistory(today, { onError: error });
  const [open, setOpen] = useState<MealCardPlan | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  return (
    <div className='hist-page'>
      <PageTitle title='History' />

      {history.loading ? (
        <p className='hist-note'>Loading…</p>
      ) : history.empty ? (
        <p className='hist-note'>
          Meals you've planned show up here once the day has passed.
        </p>
      ) : (
        <>
          {history.groups.map((g) => (
            <HistoryWeekView
              key={g.week.key}
              group={g}
              isMobile={isMobile}
              onOpen={setOpen}
            />
          ))}
          {history.hasMore && (
            <div className='hist-more'>
              <Button
                variant='quiet'
                busy={history.loadingMore}
                onClick={() => void history.loadMore()}
              >
                Show earlier weeks
              </Button>
            </div>
          )}
        </>
      )}

      <MealDetail
        plan={open}
        typeLabel={open ? getMealType(open.typeId).label : ''}
        dateLabel={open ? dayjs(open.date).format('ddd MMM D') : ''}
        onClose={() => setOpen(null)}
        onVideo={setVideoUrl}
      />
      <VideoPreviewModal url={videoUrl} onClose={() => setVideoUrl(null)} />
      <AppToast {...toast} />
    </div>
  );
}

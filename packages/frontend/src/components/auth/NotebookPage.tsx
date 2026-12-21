import '../../styles/notebook.css';
import { localToday } from '../../utils/date';
import { notebookWeekLabel } from '../../utils/week';

export type NotebookVariant = 'signin' | 'signup' | 'recover';

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

function Photo({ n, src, caption }: { n: 1 | 2; src: string; caption: string }) {
  return (
    <div className={`nb-photo nb-photo--${n}`}>
      <div className='nb-tape' />
      <div className='nb-photo-img'>
        {/* if it fails, hide the browser's broken-image glyph; the beige frame stays */}
        <img
          src={src}
          alt=''
          onError={(e) => {
            e.currentTarget.style.visibility = 'hidden';
          }}
        />
      </div>
      <div className='nb-photo-cap'>{caption}</div>
    </div>
  );
}

/** A die showing five: the centre and corner pips, with the diagonal in accent. */
function Die() {
  const pips = [1, 0, 1, 0, 1, 0, 1, 0, 1];
  const accent = [2, 4, 6];
  return (
    <div className='nb-die'>
      {pips.map((on, i) => (
        <i
          key={i}
          className={on ? (accent.includes(i) ? 'nb-pip nb-pip--accent' : 'nb-pip') : ''}
        />
      ))}
    </div>
  );
}

function WeekHead({ today }: { today: string }) {
  return (
    <div className='nb-head'>
      <span className='nb-head-title'>this week</span>
      <span className='nb-head-date'>{notebookWeekLabel(today)}</span>
    </div>
  );
}

function PlannedWeek({ today }: { today: string }) {
  return (
    <>
      <WeekHead today={today} />
      <ul className='nb-days'>
        <li><span className='nb-dn'>mon</span>ramen</li>
        <li><span className='nb-dn'>tue</span><s>pasta again</s> <span className='nb-fix'>mapo tofu</span></li>
        <li><span className='nb-dn'>wed</span>chicken tinga tacos</li>
        <li><span className='nb-dn'>thu</span><s>takeout?</s> <span className='nb-fix'>shakshuka</span> <span className='nb-ast'>✱</span></li>
        <li><span className='nb-dn'>fri</span>leftovers :)</li>
        <li><span className='nb-dn'>sat</span>pad see ew</li>
        <li><span className='nb-dn'>sun</span>meal prep → chili</li>
      </ul>

      <Photo n={1} src='/auth/ramen.webp' caption='mon ✓' />
      <Photo n={2} src='/auth/tacos.webp' caption='taco wednesday' />

      <div className='nb-grocery'>
        <span className='nb-grocery-title'>groceries</span>
        <s>tofu</s>
        <span>doubanjiang</span>
        <s>eggs ×6</s>
        <span>tortillas</span>
      </div>

      <Die />
      <div className='nb-anno nb-rolled'>
        rolled!
        <svg width='60' height='26' viewBox='0 0 60 26'>
          <path d='M56 4 C40 22 20 24 4 14' />
          <path d='M4 14 l9 -2 M4 14 l5 8' />
        </svg>
      </div>

      <div className='nb-stamp'>✓ PLANNED</div>
    </>
  );
}

function EmptyWeek({ today }: { today: string }) {
  return (
    <>
      <WeekHead today={today} />
      <ul className='nb-days nb-days--empty'>
        {DAYS.map((d) => (
          <li key={d}>
            <span className='nb-dn'>{d}</span>
            <span className='nb-blank' />
          </li>
        ))}
      </ul>
      <div className='nb-sticky'>
        your week starts here →<br />🎲
      </div>
      <Die />
    </>
  );
}

function QuietPage() {
  return (
    <>
      <div className='nb-ring' />
      <div className='nb-anno nb-quiet'>happens to the best of us</div>
      <Die />
    </>
  );
}

/** The decorative left page of the auth notebook spread. Purely visual: hidden from screen readers. */
export default function NotebookPage({
  variant,
  today = localToday(),
}: {
  variant: NotebookVariant;
  today?: string;
}) {
  return (
    <div className={`nb-page nb-page--${variant}`} aria-hidden='true'>
      {variant === 'signin' && <PlannedWeek today={today} />}
      {variant === 'signup' && <EmptyWeek today={today} />}
      {variant === 'recover' && <QuietPage />}
    </div>
  );
}

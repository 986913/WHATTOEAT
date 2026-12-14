import "../../styles/components/meal.css";
import type { MealCardPlan } from "../../types/plan";

export const PLACEHOLDER_IMG =
  "https://thetac.tech/wp-content/uploads/2024/09/placeholder-288.png";

interface MealTileProps {
  plan: MealCardPlan;
  size: "grid" | "large";
  /** past day — quietest layer, read-only */
  dimmed?: boolean;
  /** changed since the last save */
  dirty?: boolean;
  /** a shuffle is in flight */
  busy?: boolean;
  onOpen?: () => void;
  /** hover/focus-only control (hidden on touch devices) */
  onShuffle?: () => void;
}

export default function MealTile({
  plan,
  size,
  dimmed,
  dirty,
  busy,
  onOpen,
  onShuffle,
}: MealTileProps) {
  const cls = [
    "tile",
    `tile--${size}`,
    dimmed && "is-dimmed",
    busy && "is-busy",
  ]
    .filter(Boolean)
    .join(" ");

  if (plan.isSkeleton) {
    return (
      <div className={cls} aria-busy="true">
        <div className="tile-photo tile-photo--blank" />
      </div>
    );
  }

  const empty = plan.mealId === null && !plan.isAiSuggestion;
  const body = (
    <>
      {empty ? (
        <div className="tile-photo tile-photo--blank">
          <span className="tile-empty-text">
            {plan.noMatch ? "No dish fits your preferences" : "Not planned"}
          </span>
        </div>
      ) : (
        <img
          className="tile-photo"
          src={plan.mealImageUrl || PLACEHOLDER_IMG}
          alt=""
          loading="lazy"
        />
      )}
      {!empty && <span className="tile-name">{plan.mealName}</span>}
      {plan.isAiSuggestion && <span className="tile-caption">New idea</span>}
    </>
  );

  return (
    <div className={cls}>
      {onOpen ? (
        <button type="button" className="tile-open" onClick={onOpen}>
          {body}
        </button>
      ) : (
        <div className="tile-open">{body}</div>
      )}
      {dirty && <span className="tile-dirty-dot" aria-label="Changed" />}
      {onShuffle && (
        <button
          type="button"
          className="tile-shuffle"
          aria-label={`Shuffle ${plan.mealName ?? "this meal"}`}
          onClick={onShuffle}
        >
          <i className="fa-solid fa-shuffle" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

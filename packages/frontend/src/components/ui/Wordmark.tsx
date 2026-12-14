import "../../styles/components/ui.css";

/** "MealDice" set in Fraunces; the dot of the i is a die pip. */
export default function Wordmark({
  size = "md",
}: {
  size?: "sm" | "md" | "lg";
}) {
  return (
    <span
      className={`wordmark wordmark--${size}`}
      aria-label="MealDice"
      role="img"
    >
      <span aria-hidden="true">
        MealD
        <span className="wm-i">
          ı<span className="wm-pip" aria-hidden="true" />
        </span>
        ce
      </span>
    </span>
  );
}

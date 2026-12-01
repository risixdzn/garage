import { extent, linearScale, linePath, type ChartSeries } from "./scale";
import { useWidth } from "./use-width";

/** Room for the stroke at the edges, in pixels. */
const PAD = 2;

/** A small line chart for a glance: as wide as its container, no axes, no touch. Hidden from screen readers without `ariaLabel`. */
export function Sparkline({ height = 40, ...props }: { series: ChartSeries[]; height?: number; ariaLabel?: string }) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const points = props.series.flatMap((line) => line.points);
  const sx = linearScale(extent(points.map((point) => point.x)), [PAD, width - PAD]);
  const sy = linearScale(extent(points.map((point) => point.y)), [height - PAD, PAD]);
  return (
    <div
      ref={ref}
      role={props.ariaLabel ? "img" : undefined}
      aria-label={props.ariaLabel}
      aria-hidden={!props.ariaLabel}
      style={{ height }}
    >
      {width > 0 && (
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden>
          {props.series.map((line) => (
            <path
              key={line.key}
              d={linePath(line.points.map((point) => ({ x: sx(point.x), y: sy(point.y) })))}
              fill="none"
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={line.style === "dashed" ? "3 3" : undefined}
              className={line.style === "dashed" ? "stroke-foreground/60" : "stroke-foreground"}
            />
          ))}
        </svg>
      )}
    </div>
  );
}

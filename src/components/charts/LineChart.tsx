import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { extent, linearScale, linePath, nearestIndex, niceTicks, type ChartPoint, type ChartSeries } from "./scale";
import { useWidth } from "./use-width";

/** Room around the plot, in pixels: above for a label on the top line, below for the month names, at the sides for the dots. */
const PAD = { top: 14, right: 6, bottom: 20, left: 6 };
/** An x label closer than this to an edge is aligned to it, so it is not cut off. */
const EDGE = 24;

type Props = {
  series: ChartSeries[];
  /** Horizontal dotted lines, labelled at the right edge (e.g. the next service, an average). */
  refLines?: { y: number; label: string }[];
  /** Hollow rings with a short label (e.g. the day a projection reaches the next service); only those within the series' days are drawn. */
  markers?: { x: number; y: number; label: string }[];
  xTicks: { x: number; label: string }[];
  yTickCount?: number;
  /** Used for the touched point and, for y, the axis labels. */
  formatX: (x: number) => string;
  formatY: (y: number) => string;
  /** What the chart shows, for screen readers. */
  ariaLabel: string;
  caption?: ReactNode;
  height?: number;
};

type Point = ChartPoint & { label?: string };

/** Every point of every series in order of x, once (a projection usually starts on the last reading). */
function pointsOf(series: ChartSeries[]): Point[] {
  const points = series.flatMap((line) => line.points.map((point) => ({ ...point, label: line.label })));
  points.sort((a, b) => a.x - b.x);
  return points.filter((point, index) => index === 0 || point.x !== points[index - 1].x || point.y !== points[index - 1].y);
}

/**
 * Lines over time, as wide as their container. Touching (or hovering, or the arrow keys) shows the nearest point's
 * values above the chart until the finger lifts; vertical scrolling keeps working over it.
 */
export function LineChart({ refLines = [], markers: allMarkers = [], yTickCount = 3, height = 180, ...props }: Props) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const points = pointsOf(props.series);
  const xDomain = extent(points.map((point) => point.x));
  const markers = allMarkers.filter((marker) => marker.x >= xDomain[0] && marker.x <= xDomain[1]);
  // the data may have changed under a touch
  const activeIndex = active !== null && active < points.length ? active : null;
  const current = activeIndex === null ? null : points[activeIndex];

  const [yMin, yMax] = extent([...points, ...refLines, ...markers].map((point) => point.y));
  const yTicks = niceTicks(yMin, yMax, yTickCount);
  const sx = linearScale(xDomain, [PAD.left, width - PAD.right]);
  const sy = linearScale([yTicks[0], yTicks[yTicks.length - 1]], [height - PAD.bottom, PAD.top]);
  // whole pixels plus a half, so 1px lines stay sharp
  const crisp = (y: number) => Math.round(y) + 0.5;
  // Labels of reference lines and markers keep clear of where the data ends up: a reference line's label (at the right edge)
  // goes on the side away from the last point, and a marker's label on its side and before it, where a line that reaches it
  // came from the other side. Only drawn when there are points.
  const last = points[points.length - 1];
  const refLabelY = (y: number) => (last.y > y ? sy(y) + 12 : sy(y) - 4);
  const markerLabelY = (y: number) => (last.y > y ? sy(y) - 8 : sy(y) + 16);
  const anchorAt = (x: number) => (x < EDGE ? "start" : x > width - EDGE ? "end" : "middle");

  function pick(event: PointerEvent<HTMLDivElement>) {
    const index = nearestIndex(
      points.map((point) => sx(point.x)),
      event.clientX - event.currentTarget.getBoundingClientRect().left,
    );
    setActive(index === -1 ? null : index);
  }

  function step(event: KeyboardEvent<HTMLDivElement>) {
    const last = points.length - 1;
    if (last < 0) return;
    if (event.key === "ArrowRight") setActive(activeIndex === null ? 0 : Math.min(last, activeIndex + 1));
    else if (event.key === "ArrowLeft") setActive(activeIndex === null ? last : Math.max(0, activeIndex - 1));
    else if (event.key === "Escape") setActive(null);
    else return;
    event.preventDefault();
  }

  return (
    <figure>
      <div className="flex">
        {/* the axis labels take the width they need; ticks are evenly spaced, so spreading them over the plot's height
            (below the h-5 row of the touched point) puts each on its line */}
        {points.length > 0 && (
          <ol
            aria-hidden
            className="mt-5 flex shrink-0 flex-col-reverse justify-between pr-2 text-right text-[10px] leading-3 tabular-nums text-muted-foreground"
            style={{ paddingTop: PAD.top - 6, paddingBottom: PAD.bottom - 6 }}
          >
            {yTicks.map((tick) => (
              <li key={tick}>{props.formatY(tick)}</li>
            ))}
          </ol>
        )}
        <div className="min-w-0 flex-1">
          {/* the touched point, over it and kept inside the chart: at the left edge it hangs right, at the right edge left */}
          <p aria-live="polite" className="relative h-5 text-xs font-medium tabular-nums">
            {current && width > 0 && (
              <span
                className="absolute top-0 whitespace-nowrap"
                style={{ left: sx(current.x), transform: `translateX(-${(sx(current.x) / width) * 100}%)` }}
              >
                {[current.label, props.formatX(current.x), props.formatY(current.y)].filter(Boolean).join(" · ")}
              </span>
            )}
          </p>
          <div
            ref={ref}
            role="img"
            aria-label={props.ariaLabel}
            tabIndex={0}
            className="touch-pan-y select-none rounded-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            style={{ height }}
            onPointerDown={pick}
            onPointerMove={(event) => {
              // a mouse shows points as it hovers; a finger only while it touches
              if (event.pointerType === "mouse" || event.buttons > 0) pick(event);
            }}
            onPointerUp={(event) => {
              if (event.pointerType !== "mouse") setActive(null);
            }}
            onPointerCancel={() => setActive(null)}
            onPointerLeave={() => setActive(null)}
            onKeyDown={step}
            onBlur={() => setActive(null)}
          >
            {width > 0 && points.length > 0 && (
              <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="overflow-visible">
                {yTicks.map((tick) => (
                  <line key={tick} x1={0} x2={width} y1={crisp(sy(tick))} y2={crisp(sy(tick))} className="stroke-border" />
                ))}
                {refLines.map((line, index) => (
                  <line
                    key={index}
                    x1={0}
                    x2={width}
                    y1={crisp(sy(line.y))}
                    y2={crisp(sy(line.y))}
                    strokeDasharray="2 3"
                    className="stroke-muted-foreground"
                  />
                ))}
                {props.series.map((line) => (
                  <g key={line.key}>
                    <path
                      d={linePath(line.points.map((point) => ({ x: sx(point.x), y: sy(point.y) })))}
                      fill="none"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={line.style === "dashed" ? "5 4" : undefined}
                      className={line.style === "dashed" ? "stroke-foreground/70" : "stroke-foreground"}
                    />
                    {line.dots &&
                      line.points.map((point, index) => (
                        <circle key={index} cx={sx(point.x)} cy={sy(point.y)} r={2.5} className="fill-foreground" />
                      ))}
                  </g>
                ))}
                {/* labels go over the lines, with a halo of the background so they stay readable */}
                <g className="text-[10px] [&_text]:stroke-background [&_text]:[paint-order:stroke] [&_text]:[stroke-width:3px]">
                  {props.xTicks
                    .filter((tick) => tick.x >= xDomain[0] && tick.x <= xDomain[1])
                    .map((tick) => (
                      <text key={tick.x} x={sx(tick.x)} y={height - 5} textAnchor={anchorAt(sx(tick.x))} className="fill-muted-foreground">
                        {tick.label}
                      </text>
                    ))}
                  {refLines.map((line, index) => (
                    <text key={index} x={width} y={refLabelY(line.y)} textAnchor="end" className="fill-muted-foreground">
                      {line.label}
                    </text>
                  ))}
                  {markers.map((marker, index) => (
                    <g key={index}>
                      <circle cx={sx(marker.x)} cy={sy(marker.y)} r={4} strokeWidth={2} className="fill-background stroke-foreground" />
                      <text
                        x={sx(marker.x)}
                        y={markerLabelY(marker.y)}
                        textAnchor={sx(marker.x) < width / 4 ? "start" : "end"}
                        className="fill-foreground font-medium"
                      >
                        {marker.label}
                      </text>
                    </g>
                  ))}
                </g>
                {current && (
                  <g>
                    <line
                      x1={crisp(sx(current.x))}
                      x2={crisp(sx(current.x))}
                      y1={PAD.top}
                      y2={height - PAD.bottom}
                      className="stroke-foreground/40"
                    />
                    <circle cx={sx(current.x)} cy={sy(current.y)} r={4.5} strokeWidth={2} className="fill-foreground stroke-background" />
                  </g>
                )}
              </svg>
            )}
          </div>
        </div>
      </div>
      {props.caption && <figcaption className="mt-2 text-xs text-muted-foreground">{props.caption}</figcaption>}
    </figure>
  );
}

/**
 * @fileoverview Shared Recharts styling so every dashboard chart uses the same
 * palette, axis and tooltip treatment. All values are module-level constants,
 * which also keeps their identity stable across renders.
 */

/**
 * Brand palette for chart series, grid lines and axes.
 * @readonly
 */
export const CHART_COLORS = Object.freeze({
  navy: '#1e3a5f',
  /** Mid blue for line series: stays distinct from the warning/danger hues. */
  blue: '#2b62a8',
  accent: '#22b8cf',
  success: '#2f9e44',
  warning: '#f59f00',
  danger: '#fa5252',
  grid: '#e5e7eb',
  axis: '#6b7280',
  /** Tick-label ink: dark enough to read at 12px. */
  tick: '#4b5563',
});

/** Dash pattern for `<CartesianGrid>`. */
export const CHART_GRID_DASH = '3 3';

/** Default tick style for `<XAxis>` / `<YAxis>`. */
export const CHART_AXIS_TICK = Object.freeze({ fontSize: 12, fill: CHART_COLORS.tick });

/** Smaller tick style for axes with long category labels. */
export const CHART_AXIS_TICK_COMPACT = Object.freeze({ fontSize: 11, fill: CHART_COLORS.tick });

/** `contentStyle` for `<Tooltip>`. */
export const CHART_TOOLTIP_STYLE = Object.freeze({
  borderRadius: '12px',
  border: `1px solid ${CHART_COLORS.grid}`,
  boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.08)',
});

/** Default chart margin; the negative left offset tucks the Y axis against the card edge. */
export const CHART_MARGIN = Object.freeze({ top: 5, right: 10, left: -20, bottom: 0 });

/** Corner radius for bars in multi-series bar charts. */
export const CHART_BAR_RADIUS = Object.freeze([6, 6, 0, 0]);

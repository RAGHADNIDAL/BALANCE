import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  AdminApiError,
  downloadOrdersCsv,
  getReport,
  type ReportData,
  type ReportKpis,
} from "../../services/adminApi";
import AdminSidebar, { type AdminPageName } from "./AdminSidebar";

type Props = {
  token: string;
  onLogout: (reason?: string) => void;
  onNavigate: (page: AdminPageName) => void;
};

// ---- dates -----------------------------------------------------------
// "2026-12-05" (the day on this computer, which is Jordan time for us)
function dayText(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function daysAgo(count: number): Date {
  const date = new Date();
  date.setDate(date.getDate() - count);
  return date;
}

const PRESETS: {
  key: string;
  label: string;
  range: () => { start: string; end: string };
}[] = [
  {
    key: "today",
    label: "Today",
    range: () => ({ start: dayText(new Date()), end: dayText(new Date()) }),
  },
  {
    key: "7d",
    label: "Last 7 days",
    range: () => ({ start: dayText(daysAgo(6)), end: dayText(new Date()) }),
  },
  {
    key: "30d",
    label: "Last 30 days",
    range: () => ({ start: dayText(daysAgo(29)), end: dayText(new Date()) }),
  },
  {
    key: "month",
    label: "This month",
    range: () => {
      const now = new Date();
      return {
        start: dayText(new Date(now.getFullYear(), now.getMonth(), 1)),
        end: dayText(now),
      };
    },
  },
];

// "5 Dec 2026"
function prettyDay(text: string): string {
  const [y, m, d] = text.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const money = (value: number) => `${value.toFixed(2)} JOD`;

// ---- comparison with the previous period -------------------------------
type Delta = { text: string; tone: "good" | "bad" | "flat"; arrow: "up" | "down" | "none" };

// For sales, orders and average: more is better.
// For the cancelled rate (lowerIsBetter): less is better.
function compare(
  current: number,
  previous: number,
  lowerIsBetter = false,
  points = false
): Delta {
  if (points) {
    const diff = Math.round((current - previous) * 10) / 10;
    if (diff === 0) return { text: "Same as before", tone: "flat", arrow: "none" };
    const better = lowerIsBetter ? diff < 0 : diff > 0;
    return {
      text: `${Math.abs(diff)} points vs before`,
      tone: better ? "good" : "bad",
      arrow: diff > 0 ? "up" : "down",
    };
  }
  if (previous === 0) {
    return current > 0
      ? { text: "New (nothing before)", tone: "good", arrow: "up" }
      : { text: "No data before", tone: "flat", arrow: "none" };
  }
  const percent = Math.round(((current - previous) / previous) * 100);
  if (percent === 0) return { text: "Same as before", tone: "flat", arrow: "none" };
  const better = lowerIsBetter ? percent < 0 : percent > 0;
  return {
    text: `${Math.abs(percent)}% vs before`,
    tone: better ? "good" : "bad",
    arrow: percent > 0 ? "up" : "down",
  };
}

const svgProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

function StatCard({
  label,
  value,
  icon,
  tone,
  delta,
}: {
  label: string;
  value: string | number;
  icon: ReactNode;
  tone: "green" | "sand" | "sage" | "dark";
  delta: Delta;
}) {
  return (
    <article className="adm-stat">
      <span className={`adm-stat-icon ${tone}`}>
        <svg {...svgProps}>{icon}</svg>
      </span>
      <div className="adm-stat-body">
        <span className="adm-stat-label">{label}</span>
        <strong className="adm-stat-value">{value}</strong>
        <span
          className={`adm-delta ${
            delta.tone === "good" ? "up" : delta.tone === "bad" ? "down" : "flat"
          }`}
        >
          {delta.arrow !== "none" && (
            <svg {...svgProps} strokeWidth={2.4}>
              {delta.arrow === "up" ? (
                <path d="M7 17L17 7M9 7h8v8" />
              ) : (
                <path d="M7 7l10 10M17 9v8H9" />
              )}
            </svg>
          )}
          {delta.text}
        </span>
      </div>
    </article>
  );
}

// ---- the sales chart (plain SVG, works for 1 to 366 days) -----------------
function ReportChart({
  series,
  metric,
}: {
  series: ReportData["series"];
  metric: "revenue" | "orders";
}) {
  const W = 760;
  const H = 260;
  const left = 46;
  const right = 16;
  const top = 16;
  const bottom = 34;

  const values = series.map((d) => d[metric]);
  const max = Math.max(...values, 1) * 1.15;
  const innerW = W - left - right;
  const innerH = H - top - bottom;
  const step = series.length > 1 ? innerW / (series.length - 1) : 0;

  const points = series.map((d, i) => ({
    // one single day is drawn in the middle
    x: series.length > 1 ? left + i * step : left + innerW / 2,
    y: top + innerH - (d[metric] / max) * innerH,
    day: d,
  }));

  let line = "";
  points.forEach((p, i) => {
    if (i === 0) {
      line = `M ${p.x} ${p.y}`;
    } else {
      const prev = points[i - 1];
      const mid = (prev.x + p.x) / 2;
      line += ` C ${mid} ${prev.y}, ${mid} ${p.y}, ${p.x} ${p.y}`;
    }
  });
  const baseY = top + innerH;
  const last = points[points.length - 1];
  const area =
    points.length > 1
      ? `${line} L ${last.x} ${baseY} L ${points[0].x} ${baseY} Z`
      : "";

  // never more than about 8 labels under the chart
  const every = Math.max(1, Math.ceil(series.length / 8));
  const showDots = series.length <= 31;

  return (
    <svg
      className="adm-chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Sales over time"
    >
      <defs>
        <linearGradient id="admReportArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2f6b4f" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#2f6b4f" stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = top + innerH - t * innerH;
        return (
          <g key={t}>
            <line className="adm-grid" x1={left} x2={W - right} y1={y} y2={y} />
            <text className="adm-axis" x={left - 8} y={y + 4} textAnchor="end">
              {Math.round(t * max)}
            </text>
          </g>
        );
      })}

      {area && <path d={area} fill="url(#admReportArea)" />}
      {points.length > 1 && <path className="adm-line" d={line} />}

      {points.map((p, i) => (
        <g key={p.day.date}>
          <title>{`${p.day.label}: ${p.day.orders} orders, ${money(
            p.day.revenue
          )}`}</title>
          {(showDots || points.length === 1) && (
            <circle
              className={i === points.length - 1 ? "adm-dot today" : "adm-dot"}
              cx={p.x}
              cy={p.y}
              r={i === points.length - 1 ? 5 : 3.5}
            />
          )}
          {i % every === 0 && (
            <text className="adm-axis" x={p.x} y={H - 10} textAnchor="middle">
              {p.day.label}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

// ---- the category donut -----------------------------------------------------
const CATEGORY_COLORS = ["#1b382b", "#2f6b4f", "#8a9d8b", "#d49a6a", "#5f9c7a", "#c97b6f"];

function CategoryDonut({ items }: { items: ReportData["by_category"] }) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const total = items.reduce((sum, item) => sum + item.revenue, 0);

  let offset = 0;
  return (
    <svg className="adm-donut" viewBox="0 0 140 140" role="img" aria-label="Sales by category">
      <circle className="adm-donut-track" cx="70" cy="70" r={radius} fill="none" strokeWidth="16" />
      {total > 0 &&
        items.map((item, index) => {
          const length = (item.revenue / total) * circumference;
          const circle = (
            <circle
              key={item.name}
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              strokeWidth="16"
              stroke={CATEGORY_COLORS[index % CATEGORY_COLORS.length]}
              strokeDasharray={`${length} ${circumference - length}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 70 70)"
            />
          );
          offset += length;
          return circle;
        })}
      <text x="70" y="68" textAnchor="middle" className="adm-donut-number">
        {Math.round(total)}
      </text>
      <text x="70" y="86" textAnchor="middle" className="adm-donut-label">
        JOD
      </text>
    </svg>
  );
}

// A list of meals with a bar showing how much each one sold
function MealBars({ meals }: { meals: ReportData["top_meals"] }) {
  const max = Math.max(...meals.map((m) => m.quantity), 1);
  return (
    <ul className="adm-list">
      {meals.map((meal) => (
        <li key={meal.name} className="adm-meal adm-report-meal">
          <span className="adm-row-main">
            <span className="adm-meal-top">
              <span className="adm-row-title">{meal.name}</span>
              <span className="adm-meal-qty">
                {meal.quantity} sold · {money(meal.revenue)}
              </span>
            </span>
            <span className="adm-progress">
              <span style={{ width: `${(meal.quantity / max) * 100}%` }} />
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

// ---- the page --------------------------------------------------------
function AdminReports({ token, onLogout, onNavigate }: Props) {
  const [preset, setPreset] = useState("7d");
  const [range, setRange] = useState(PRESETS[1].range());
  // the two date boxes (they only apply when both are valid)
  const [fromText, setFromText] = useState(range.start);
  const [toText, setToText] = useState(range.end);
  const [metric, setMetric] = useState<"revenue" | "orders">("revenue");

  const [data, setData] = useState<ReportData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  // Only the newest answer may update the screen
  const lastRequest = useRef(0);

  const handleFailure = useCallback(
    (err: unknown, fallback: string): string | null => {
      if (err instanceof AdminApiError && err.status === 401) {
        onLogout("Your session expired. Please log in again.");
        return null;
      }
      if (err instanceof AdminApiError && err.status === 403) {
        onLogout("This account is not an admin.");
        return null;
      }
      return err instanceof Error ? err.message : fallback;
    },
    [onLogout]
  );

  const load = useCallback(async () => {
    const requestId = ++lastRequest.current;
    setLoading(true);
    try {
      const result = await getReport(token, range.start, range.end);
      if (requestId !== lastRequest.current) return;
      setData(result);
      setError("");
    } catch (err) {
      if (requestId !== lastRequest.current) return;
      const message = handleFailure(err, "Could not load the report.");
      if (message) setError(message);
    } finally {
      if (requestId === lastRequest.current) setLoading(false);
    }
  }, [token, range, handleFailure]);

  useEffect(() => {
    load();
  }, [load]);

  const choosePreset = (key: string) => {
    const found = PRESETS.find((p) => p.key === key);
    if (!found) return;
    const next = found.range();
    setPreset(key);
    setRange(next);
    setFromText(next.start);
    setToText(next.end);
  };

  // a date box changed: use the dates when they make sense
  const chooseDates = (from: string, to: string) => {
    setFromText(from);
    setToText(to);
    if (from && to && from <= to) {
      setPreset("custom");
      setRange({ start: from, end: to });
    }
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadOrdersCsv(token, range.start, range.end);
    } catch (err) {
      const message = handleFailure(err, "Could not export the orders.");
      if (message) setError(message);
    } finally {
      setExporting(false);
    }
  };

  const invalidDates = Boolean(fromText && toText && fromText > toText);
  const kpis: ReportKpis | undefined = data?.kpis;
  const before = data?.previous;
  const hasSales = Boolean(data && data.kpis.orders > 0);

  return (
    <div className="adm-shell">
      <AdminSidebar current="reports" onNavigate={onNavigate} onLogout={onLogout} />

      <main className="adm-main">
        <header className="adm-topbar">
          <div>
            <h1>Reports</h1>
            {data && (
              <p className="adm-sub">
                {prettyDay(data.range.start)}
                {data.range.days > 1 ? ` to ${prettyDay(data.range.end)}` : ""} ·{" "}
                {data.range.days} {data.range.days === 1 ? "day" : "days"}
              </p>
            )}
          </div>
          <div className="adm-topbar-right">
            <button
              className="adm-ghost"
              type="button"
              disabled={exporting || invalidDates}
              onClick={exportCsv}
            >
              {exporting ? "Preparing..." : "Export orders (CSV)"}
            </button>
          </div>
        </header>

        {/* the period */}
        <div className="adm-period">
          <div className="adm-tabs" role="tablist">
            {PRESETS.map((p) => (
              <button
                key={p.key}
                type="button"
                role="tab"
                aria-selected={preset === p.key}
                className={`adm-tab${preset === p.key ? " active" : ""}`}
                onClick={() => choosePreset(p.key)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="adm-dates">
            <label>
              From
              <input
                className="adm-input"
                type="date"
                value={fromText}
                max={toText || undefined}
                onChange={(event) => chooseDates(event.target.value, toText)}
              />
            </label>
            <label>
              To
              <input
                className="adm-input"
                type="date"
                value={toText}
                min={fromText || undefined}
                onChange={(event) => chooseDates(fromText, event.target.value)}
              />
            </label>
          </div>
        </div>

        {invalidDates && (
          <div className="adm-error" role="alert">
            <span>The start date must be before the end date.</span>
          </div>
        )}

        {error && (
          <div className="adm-error" role="alert">
            <span>{error}</span>
            <button className="adm-ghost" type="button" onClick={load}>
              Try again
            </button>
          </div>
        )}

        {loading && !data && <p className="adm-muted">Loading...</p>}

        {data && kpis && before && (
          <div className={loading ? "adm-fade" : undefined}>
            {/* four numbers, each compared with the period before */}
            <section className="adm-stats">
              <StatCard
                label="Sales"
                value={money(kpis.sales)}
                tone="sand"
                delta={compare(kpis.sales, before.sales)}
                icon={
                  <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v10M9.5 9.5C9.5 8.5 10.6 8 12 8s2.5.6 2.5 1.6c0 2.2-5 1.2-5 3.6 0 1 1.1 1.6 2.5 1.6s2.5-.5 2.5-1.5" />
                  </>
                }
              />
              <StatCard
                label="Orders"
                value={kpis.orders}
                tone="green"
                delta={compare(kpis.orders, before.orders)}
                icon={
                  <>
                    <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
                    <path d="M9 8h6M9 12h6" />
                  </>
                }
              />
              <StatCard
                label="Average order"
                value={money(kpis.average)}
                tone="sage"
                delta={compare(kpis.average, before.average)}
                icon={
                  <>
                    <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
                  </>
                }
              />
              <StatCard
                label="Cancelled orders"
                value={`${kpis.cancel_rate}%`}
                tone="dark"
                delta={compare(kpis.cancel_rate, before.cancel_rate, true, true)}
                icon={
                  <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M9 9l6 6M15 9l-6 6" />
                  </>
                }
              />
            </section>

            <p className="adm-muted adm-note adm-compare-note">
              "Before" means the {data.range.days}{" "}
              {data.range.days === 1 ? "day" : "days"} before this period (
              {prettyDay(before.start)}
              {before.start !== before.end ? ` to ${prettyDay(before.end)}` : ""}
              ). Cancelled orders are not counted as sales.
            </p>

            {/* sales over time */}
            <section className="adm-card adm-report-block">
              <div className="adm-card-head">
                <h3>Sales over time</h3>
                <div className="adm-tabs adm-tabs-tight" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={metric === "revenue"}
                    className={`adm-tab${metric === "revenue" ? " active" : ""}`}
                    onClick={() => setMetric("revenue")}
                  >
                    Sales (JOD)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={metric === "orders"}
                    className={`adm-tab${metric === "orders" ? " active" : ""}`}
                    onClick={() => setMetric("orders")}
                  >
                    Orders
                  </button>
                </div>
              </div>
              {hasSales ? (
                <ReportChart series={data.series} metric={metric} />
              ) : (
                <p className="adm-muted adm-empty">
                  No orders in this period.
                </p>
              )}
            </section>

            <div className="adm-two-wide">
              <section className="adm-card">
                <div className="adm-card-head">
                  <h3>Top selling meals</h3>
                  <span className="adm-pill">{data.top_meals.length} meals</span>
                </div>
                {data.top_meals.length === 0 ? (
                  <p className="adm-muted adm-empty">No sales in this period.</p>
                ) : (
                  <MealBars meals={data.top_meals} />
                )}
              </section>

              <section className="adm-card">
                <div className="adm-card-head">
                  <h3>Sales by category</h3>
                </div>
                {data.by_category.length === 0 ? (
                  <p className="adm-muted adm-empty">No sales in this period.</p>
                ) : (
                  <div className="adm-donut-row adm-donut-short">
                    <CategoryDonut items={data.by_category} />
                    <ul className="adm-legend">
                      {data.by_category.map((item, index) => (
                        <li key={item.name}>
                          <i
                            style={{
                              background:
                                CATEGORY_COLORS[index % CATEGORY_COLORS.length],
                            }}
                          />{" "}
                          {item.name} <b>{item.percent}%</b>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            </div>

            <div className="adm-two-wide adm-two-even">
              <section className="adm-card">
                <div className="adm-card-head">
                  <h3>Selling the least</h3>
                  <span className="adm-pill">Consider hiding or discounting</span>
                </div>
                {data.lowest_meals.length === 0 ? (
                  <p className="adm-muted adm-empty">
                    Shown when more than 10 different meals were sold.
                  </p>
                ) : (
                  <MealBars meals={data.lowest_meals} />
                )}
              </section>

              <section className="adm-card">
                <div className="adm-card-head">
                  <h3>Payment methods</h3>
                </div>
                {data.payment.length === 0 ? (
                  <p className="adm-muted adm-empty">No sales in this period.</p>
                ) : (
                  <ul className="adm-recent">
                    {data.payment.map((item) => (
                      <li key={item.method}>
                        <span className="adm-cap">
                          <strong>{item.method}</strong>
                        </span>
                        <span className="adm-muted">
                          {item.orders} {item.orders === 1 ? "order" : "orders"}
                        </span>
                        <span>{money(item.revenue)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default AdminReports;
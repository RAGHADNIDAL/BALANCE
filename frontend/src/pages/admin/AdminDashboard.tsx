import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  AdminApiError,
  getOverview,
  getReport,
  type OverviewData,
} from "../../services/adminApi";
import AdminSidebar, { type AdminPageName } from "./AdminSidebar";

type Props = {
  token: string;
  onLogout: (reason?: string) => void;
  onNavigate: (page: AdminPageName) => void;
};

type Sale = OverviewData["sales_week"][number];

const REFRESH_MS = 30_000;
// How many days the sales chart shows
const PERIODS = [
  { days: 7, label: "7 days" },
  { days: 14, label: "14 days" },
  { days: 30, label: "30 days" },
];

// "2026-12-05" from a date on this computer
function dayText(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

// ---- small helpers ---------------------------------------------------
const money = (value: number) => `${value.toFixed(2)} JOD`;

// "Saturday, 5 December"
function todayLabel(): string {
  return new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

// Percent change against yesterday, with a direction for the arrow
type Delta = { text: string; dir: "up" | "down" | "flat" };

function compare(today: number, yesterday: number): Delta {
  if (yesterday === 0) {
    return today > 0
      ? { text: "New today", dir: "up" }
      : { text: "Same as yesterday", dir: "flat" };
  }
  const percent = Math.round(((today - yesterday) / yesterday) * 100);
  if (percent === 0) return { text: "Same as yesterday", dir: "flat" };
  return {
    text: `${Math.abs(percent)}% vs yesterday`,
    dir: percent > 0 ? "up" : "down",
  };
}

function timeAgo(iso: string): string {
  const minutes = Math.max(
    0,
    Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  );
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

// Status text and chip color (same chips as the Orders page)
function statusInfo(status: string): { label: string; cls: string } {
  if (status === "delivered") return { label: "Delivered", cls: "done" };
  if (status === "cancelled") return { label: "Cancelled", cls: "cancelled" };
  return {
    label: status.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()),
    cls: "active",
  };
}

const AVATAR_COLORS = ["#2f6b4f", "#8a9d8b", "#d49a6a", "#1b382b", "#5f9c7a"];
const avatarColor = (seed: number) => AVATAR_COLORS[seed % AVATAR_COLORS.length];

// ---- small pieces ------------------------------------------------------
const svgProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

function Arrow({ dir }: { dir: Delta["dir"] }) {
  if (dir === "flat") return null;
  return (
    <svg {...svgProps} strokeWidth={2.4}>
      {dir === "up" ? (
        <path d="M7 17L17 7M9 7h8v8" />
      ) : (
        <path d="M7 7l10 10M17 9v8H9" />
      )}
    </svg>
  );
}

// One white stat card: round icon, label, big number, small note
function StatCard({
  label,
  value,
  icon,
  tone,
  delta,
  note,
}: {
  label: string;
  value: string | number;
  icon: ReactNode;
  tone: "green" | "sand" | "sage" | "dark";
  delta?: Delta;
  note?: string;
}) {
  return (
    <article className="adm-stat">
      <span className={`adm-stat-icon ${tone}`}>
        <svg {...svgProps}>{icon}</svg>
      </span>
      <div className="adm-stat-body">
        <span className="adm-stat-label">{label}</span>
        <strong className="adm-stat-value">{value}</strong>
        {delta ? (
          <span className={`adm-delta ${delta.dir}`}>
            <Arrow dir={delta.dir} />
            {delta.text}
          </span>
        ) : (
          <span className="adm-delta flat">{note}</span>
        )}
      </div>
    </article>
  );
}

// Smooth area chart of the revenue of the last 7 days (plain SVG)
function SalesChart({ week }: { week: Sale[] }) {
  const W = 640;
  const H = 240;
  const left = 44;
  const right = 16;
  const top = 16;
  const bottom = 34;

  const max = Math.max(...week.map((d) => d.revenue), 1) * 1.15;
  const innerW = W - left - right;
  const innerH = H - top - bottom;
  const step = week.length > 1 ? innerW / (week.length - 1) : 0;

  const points = week.map((d, i) => ({
    x: left + i * step,
    y: top + innerH - (d.revenue / max) * innerH,
    day: d,
  }));

  // smooth curve: control points sit halfway between two points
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
  const area = points.length
    ? `${line} L ${last.x} ${baseY} L ${points[0].x} ${baseY} Z`
    : "";

  const ticks = [0, 0.25, 0.5, 0.75, 1];
    // with many days: fewer labels, and no dots (the line is enough)
  const every = Math.max(1, Math.ceil(week.length / 8));
  const showDots = week.length <= 14;

  return (
    <svg
      className="adm-chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Revenue over time"
    >
      <defs>
        <linearGradient id="admArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2f6b4f" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#2f6b4f" stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {ticks.map((t) => {
        const y = top + innerH - t * innerH;
        return (
          <g key={t}>
            <line
              className="adm-grid"
              x1={left}
              x2={W - right}
              y1={y}
              y2={y}
            />
            <text className="adm-axis" x={left - 8} y={y + 4} textAnchor="end">
              {Math.round((t * max) / 1)}
            </text>
          </g>
        );
      })}

      {area && <path d={area} fill="url(#admArea)" />}
      {line && <path className="adm-line" d={line} />}

      {points.map((p, i) => (
        <g key={p.day.date}>
          <title>{`${p.day.label}: ${p.day.orders} orders, ${money(
            p.day.revenue
          )}`}</title>
                    {(showDots || i === points.length - 1) && (
            <circle
              className={i === points.length - 1 ? "adm-dot today" : "adm-dot"}
              cx={p.x}
              cy={p.y}
              r={i === points.length - 1 ? 5 : 3.5}
            />
          )}
          {i % every === 0 && (
            <text
              className="adm-axis"
              x={p.x}
              y={H - 10}
              textAnchor="middle"
            >
              {p.day.label}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

function Donut({
  delivered,
  inProgress,
  cancelled,
}: {
  delivered: number;
  inProgress: number;
  cancelled: number;
}) {
  const total = delivered + inProgress + cancelled;
  const radius = 54;
  const circumference = 2 * Math.PI * radius;

  const parts = [
    { key: "done", value: delivered },
    { key: "active", value: inProgress },
    { key: "cancelled", value: cancelled },
  ];

  let offset = 0;
  return (
    <svg
      className="adm-donut"
      viewBox="0 0 140 140"
      role="img"
      aria-label={`${total} orders in total`}
    >
      <circle
        className="adm-donut-track"
        cx="70"
        cy="70"
        r={radius}
        fill="none"
        strokeWidth="16"
      />
      {total > 0 &&
        parts.map((part) => {
          const length = (part.value / total) * circumference;
          const circle = (
            <circle
              key={part.key}
              className={`adm-seg-${part.key}`}
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              strokeWidth="16"
              strokeDasharray={`${length} ${circumference - length}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 70 70)"
            />
          );
          offset += length;
          return part.value > 0 ? circle : null;
        })}
      <text x="70" y="68" textAnchor="middle" className="adm-donut-number">
        {total}
      </text>
      <text x="70" y="86" textAnchor="middle" className="adm-donut-label">
        orders
      </text>
    </svg>
  );
}

// ---- the page --------------------------------------------------------
function AdminDashboard({ token, onLogout, onNavigate }: Props) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [chartDays, setChartDays] = useState(7);
  const [chartSeries, setChartSeries] = useState<Sale[] | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await getOverview(token));
      setError("");
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) {
        onLogout("Your session expired. Please log in again.");
      } else if (err instanceof AdminApiError && err.status === 403) {
        onLogout("This account is not an admin.");
      } else {
        setError(
          err instanceof Error ? err.message : "Could not load the dashboard."
        );
      }
    } finally {
      setLoading(false);
    }
  }, [token, onLogout]);

  // load once, then refresh every 30 seconds (live orders)
  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);
  

    // the chart: 7 days come from the overview, longer periods from the report
  useEffect(() => {
    if (chartDays === 7) {
      setChartSeries(null);
      return;
    }
    let current = true; // ignore the answer if the period changed meanwhile
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - (chartDays - 1));
    getReport(token, dayText(start), dayText(end))
      .then((report) => {
        if (current) setChartSeries(report.series);
      })
      .catch(() => {
        // the chart falls back to the 7 days of the overview
        if (current) setChartSeries(null);
      });
    return () => {
      current = false;
    };
  }, [token, chartDays]);

  const kpis = data?.kpis;
  const week = chartSeries ?? data?.sales_week ?? [];
  const status = data?.status_breakdown;
  const recent = data?.recent_orders ?? [];
  const topMeals = data?.top_meals ?? [];
  const maxQuantity = Math.max(...topMeals.map((m) => m.quantity), 1);

  return (
    <div className="adm-shell">
      <AdminSidebar
        current="dashboard"
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <main className="adm-main">
        <header className="adm-topbar">
          <div>
            <h1>Dashboard</h1>
            <p className="adm-sub">
              {todayLabel()}
              {kpis ? ` · ${kpis.in_progress} in progress` : ""}
            </p>
          </div>
          <div className="adm-topbar-right">
            <button
              className="adm-icon-btn"
              type="button"
              onClick={load}
              aria-label="Refresh"
              title="Refresh"
            >
              <svg {...svgProps}>
                <path d="M20 11a8 8 0 1 0-2.3 5.7" />
                <path d="M20 4v7h-7" />
              </svg>
            </button>
            <div className="adm-user">
              <span className="adm-avatar" aria-hidden="true">
                {(data?.admin.full_name ?? "A").charAt(0).toUpperCase()}
              </span>
              <span>
                <strong>{data?.admin.full_name ?? "Admin"}</strong>
                <small>Administrator</small>
              </span>
            </div>
          </div>
        </header>

        {loading && <p className="adm-muted">Loading...</p>}

        {error && (
          <div className="adm-error" role="alert">
            <span>{error}</span>
            <button className="adm-ghost" type="button" onClick={load}>
              Try again
            </button>
          </div>
        )}

        {data && kpis && status && (
          <>
            {/* four stat cards */}
            <section className="adm-stats">
              <StatCard
                label="Today's orders"
                value={kpis.today_orders}
                tone="green"
                delta={compare(kpis.today_orders, kpis.yesterday_orders)}
                icon={
                  <>
                    <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
                    <path d="M9 8h6M9 12h6" />
                  </>
                }
              />
              <StatCard
                label="Today's revenue"
                value={money(kpis.today_revenue)}
                tone="sand"
                delta={compare(kpis.today_revenue, kpis.yesterday_revenue)}
                icon={
                  <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v10M9.5 9.5C9.5 8.5 10.6 8 12 8s2.5.6 2.5 1.6c0 2.2-5 1.2-5 3.6 0 1 1.1 1.6 2.5 1.6s2.5-.5 2.5-1.5" />
                  </>
                }
              />
              <StatCard
                label="In progress"
                value={kpis.in_progress}
                tone="sage"
                note="Being prepared or delivered"
                icon={
                  <>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" />
                  </>
                }
              />
              <StatCard
                label="Customers"
                value={kpis.customers}
                tone="dark"
                note={`${kpis.new_customers_week} new in the last 7 days`}
                icon={
                  <>
                    <circle cx="9" cy="8" r="3.5" />
                    <path d="M2.5 20c.5-3.6 3-5.5 6.5-5.5s6 1.9 6.5 5.5" />
                    <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .6 3.2 2.3 3.5 5.2" />
                  </>
                }
              />
            </section>

            {/* sales chart + status donut */}
            <div className="adm-two-wide">
              <section className="adm-card">
                <div className="adm-card-head">
                  <h3>Sales overview</h3>
                    <div className="adm-tabs adm-tabs-tight" role="tablist">
                    {PERIODS.map((period) => (
                      <button
                        key={period.days}
                        type="button"
                        role="tab"
                        aria-selected={chartDays === period.days}
                        className={`adm-tab${
                          chartDays === period.days ? " active" : ""
                        }`}
                        onClick={() => setChartDays(period.days)}
                      >
                        {period.label}
                      </button>
                    ))}
                  </div>
                </div>
                <SalesChart week={week} />
                <p className="adm-muted adm-note">
                  Revenue in JOD. Cancelled orders are not counted.
                </p>
              </section>

              <section className="adm-card">
                <div className="adm-card-head">
                  <h3>Orders by status</h3>
                </div>
                <div className="adm-donut-row">
                  <Donut
                    delivered={status.delivered}
                    inProgress={status.in_progress}
                    cancelled={status.cancelled}
                  />
                  <ul className="adm-legend">
                    <li>
                      <i className="done" /> Delivered <b>{status.delivered}</b>
                    </li>
                    <li>
                      <i className="active" /> In progress{" "}
                      <b>{status.in_progress}</b>
                    </li>
                    <li>
                      <i className="cancelled" /> Cancelled{" "}
                      <b>{status.cancelled}</b>
                    </li>
                  </ul>
                </div>
              </section>
            </div>

            {/* recent orders + best sellers */}
            <div className="adm-two-wide">
              <section className="adm-card adm-table-card">
                <div className="adm-card-head adm-pad">
                  <h3>Recent orders</h3>
                  <button
                    className="adm-link"
                    type="button"
                    onClick={() => onNavigate("orders")}
                  >
                    View all
                  </button>
                </div>
                {recent.length === 0 ? (
                  <p className="adm-muted adm-empty adm-pad">No orders yet</p>
                ) : (
                  <div className="adm-table-wrap">
                    <table className="adm-table">
                      <thead>
                        <tr>
                          <th>Order</th>
                          <th>Customer</th>
                          <th>Total</th>
                          <th>Status</th>
                          <th>Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {recent.slice(0, 6).map((order) => {
                          const info = statusInfo(order.status);
                          return (
                            <tr
                              key={order.id}
                              onClick={() => onNavigate("orders")}
                            >
                              <td>
                                <strong>Order {order.id}</strong>
                                <small>
                                  {order.items_count} item
                                  {order.items_count === 1 ? "" : "s"}
                                </small>
                              </td>
                              <td>{order.customer}</td>
                              <td>{money(order.total)}</td>
                              <td>
                                <span className={`adm-chip ${info.cls}`}>
                                  {info.label}
                                </span>
                              </td>
                              <td className="adm-muted">
                                {timeAgo(order.created_at)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="adm-card">
                <div className="adm-card-head">
                  <h3>Top selling meals</h3>
                  <span className="adm-pill">Last 30 days</span>
                </div>
                {topMeals.length === 0 ? (
                  <p className="adm-muted adm-empty">No sales yet</p>
                ) : (
                  <ul className="adm-list">
                    {topMeals.slice(0, 5).map((meal, index) => (
                      <li key={meal.name} className="adm-meal">
                        <span
                          className="adm-av"
                          style={{ background: avatarColor(index + 1) }}
                        >
                          {meal.name.charAt(0).toUpperCase()}
                        </span>
                        <span className="adm-row-main">
                          <span className="adm-meal-top">
                            <span className="adm-row-title">{meal.name}</span>
                            <span className="adm-meal-qty">
                              {meal.quantity} sold
                            </span>
                          </span>
                          <span className="adm-progress">
                            <span
                              style={{
                                width: `${(meal.quantity / maxQuantity) * 100}%`,
                              }}
                            />
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default AdminDashboard;
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AdminApiError,
  getCustomerDetail,
  getCustomers,
  type CustomerDetail,
  type CustomersData,
} from "../../services/adminApi";
import AdminSidebar, { type AdminPageName } from "./AdminSidebar";

type Props = {
  token: string;
  onLogout: (reason?: string) => void;
  onNavigate: (page: AdminPageName) => void;
};

const REFRESH_MS = 30_000;

const money = (value: number | string) => `${Number(value).toFixed(2)} JOD`;

const STATUS_LABEL: Record<string, string> = {
  confirmed: "Confirmed",
  preparing: "Preparing",
  picked_up: "Picked up",
  on_the_way: "On the way",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const GOAL_LABEL: Record<string, string> = {
  lose_fat: "Lose fat",
  build_muscle: "Build muscle",
  maintain: "Maintain",
};

const OVERALL_LABEL: Record<string, string> = {
  improving: "Improving",
  steady: "Steady",
  needs_attention: "Needs attention",
};

const FAT_LABEL: Record<string, string> = {
  low: "Low",
  healthy: "Healthy",
  slightly_high: "Slightly high",
  high: "High",
};

function statusClass(status: string): string {
  if (status === "delivered") return "done";
  if (status === "cancelled") return "cancelled";
  return "active";
}

function overallClass(overall: string | null): string {
  if (overall === "improving") return "done";
  if (overall === "needs_attention") return "cancelled";
  return "active";
}

// "29 Nov 2026"
function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

// ---- the page --------------------------------------------------------
function AdminCustomers({ token, onLogout, onNavigate }: Props) {
  const [data, setData] = useState<CustomersData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState(""); // what she types
  const [query, setQuery] = useState(""); // what we send (after a pause)
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  // Only the newest answer may update the screen
  const lastRequest = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++lastRequest.current;
    try {
      const result = await getCustomers(token, { q: query, page });
      if (requestId !== lastRequest.current) return;
      setData(result);
      setError("");
    } catch (err) {
      if (requestId !== lastRequest.current) return;
      if (err instanceof AdminApiError && err.status === 401) {
        onLogout("Your session expired. Please log in again.");
      } else if (err instanceof AdminApiError && err.status === 403) {
        onLogout("This account is not an admin.");
      } else {
        setError(
          err instanceof Error ? err.message : "Could not load the customers."
        );
      }
    } finally {
      if (requestId === lastRequest.current) setLoading(false);
    }
  }, [token, query, page, onLogout]);

  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  // wait 0.4 s after she stops typing before searching
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  const summary = data?.summary;

  return (
    <div className="adm-shell">
      <AdminSidebar
        current="customers"
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <main className="adm-main">
        <header className="adm-topbar">
          <h1>Customers</h1>
          <div className="adm-topbar-right">
            <button className="adm-ghost" type="button" onClick={load}>
              Refresh
            </button>
          </div>
        </header>

        {error && (
          <div className="adm-error" role="alert">
            <span>{error}</span>
            <button className="adm-ghost" type="button" onClick={load}>
              Try again
            </button>
          </div>
        )}

        {/* three small numbers (all customers, not affected by the search) */}
        <section className="adm-summary">
          <article className="adm-mini">
            <span>Customers</span>
            <strong>{summary?.total ?? 0}</strong>
          </article>
          <article className="adm-mini">
            <span>Ordered at least once</span>
            <strong>{summary?.with_orders ?? 0}</strong>
          </article>
          <article className="adm-mini">
            <span>New in the last 7 days</span>
            <strong>{summary?.new_week ?? 0}</strong>
          </article>
        </section>

        <input
          className="adm-input adm-search"
          type="search"
          placeholder="Search by name or email"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />

        <section className="adm-card adm-table-card">
          {loading && <p className="adm-muted">Loading...</p>}

          {data && data.customers.length === 0 && !loading && (
            <p className="adm-muted">No customers found.</p>
          )}

          {data && data.customers.length > 0 && (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Orders</th>
                    <th>Spent</th>
                    <th>Last order</th>
                    <th>Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {data.customers.map((customer) => (
                    <tr
                      key={customer.id}
                      onClick={() => setSelectedId(customer.id)}
                    >
                      <td>
                        <strong>{customer.name}</strong>
                        <small>{customer.email}</small>
                      </td>
                      <td>{customer.orders}</td>
                      <td>{money(customer.spent)}</td>
                      <td className="adm-muted">
                        {customer.last_order
                          ? formatDate(customer.last_order)
                          : "No orders"}
                      </td>
                      <td className="adm-muted">
                        {formatDate(customer.joined)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data && data.pages > 1 && (
            <div className="adm-pager">
              <button
                className="adm-ghost"
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
              >
                ← Previous
              </button>
              <span className="adm-muted">
                Page {data.page} of {data.pages} · {data.total} customers
              </span>
              <button
                className="adm-ghost"
                type="button"
                disabled={page >= data.pages}
                onClick={() => setPage(page + 1)}
              >
                Next →
              </button>
            </div>
          )}
        </section>
      </main>

      {selectedId !== null && (
        <CustomerPanel
          token={token}
          customerId={selectedId}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}

// ---- the side panel with everything about one customer ----------------
function CustomerPanel({
  token,
  customerId,
  onClose,
}: {
  token: string;
  customerId: number;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    getCustomerDetail(token, customerId)
      .then((result) => {
        if (!cancelled) setDetail(result);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Could not load the customer."
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, customerId]);

  // Escape closes the panel
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const inbody = detail?.inbody;
  const latest = inbody?.latest ?? null;
  const progress = latest?.progress ?? null;

  return (
    <div className="adm-overlay" onClick={onClose}>
      <aside
        className="adm-panel"
        role="dialog"
        aria-label="Customer details"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="adm-panel-head">
          <h2>{detail ? detail.customer.name : "Customer"}</h2>
          <button
            className="adm-ghost"
            type="button"
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {error && <div className="adm-error">{error}</div>}
        {!detail && !error && <p className="adm-muted">Loading...</p>}

        {detail && (
          <>
            <p>
              {detail.customer.email}
              <small>
                Joined {formatDate(detail.customer.joined)}
                {detail.customer.auth_provider
                  ? ` · signed in with ${detail.customer.auth_provider}`
                  : ""}
              </small>
            </p>

            <div className="adm-kv">
              <div>
                <span>Orders</span>
                <strong>{detail.orders.count}</strong>
              </div>
              <div>
                <span>Spent</span>
                <strong>{money(detail.orders.spent)}</strong>
              </div>
              <div>
                <span>Average</span>
                <strong>{money(detail.orders.average)}</strong>
              </div>
            </div>

            <h4>Recent orders</h4>
            {detail.orders.recent.length === 0 ? (
              <p className="adm-muted">No orders yet.</p>
            ) : (
              <ul className="adm-recent">
                {detail.orders.recent.map((order) => (
                  <li key={order.id}>
                    <span>
                      <strong>Order {order.id}</strong>
                      <small>{formatDate(order.created_at)}</small>
                    </span>
                    <span className={`adm-chip ${statusClass(order.status)}`}>
                      {STATUS_LABEL[order.status] ?? order.status}
                    </span>
                    <span>{money(order.total)}</span>
                  </li>
                ))}
              </ul>
            )}

            <h4>InBody progress</h4>
            {!latest || !inbody ? (
              <p className="adm-muted">
                This customer has not saved an InBody scan yet.
              </p>
            ) : (
              <>
                <p className="adm-muted adm-body-meta">
                  {inbody.count} {inbody.count === 1 ? "scan" : "scans"} saved ·
                  last scan {formatDate(latest.created_at)} · goal:{" "}
                  {GOAL_LABEL[latest.goal] ?? latest.goal}
                </p>

                <div className="adm-kv">
                  <div>
                    <span>Weight</span>
                    <strong>{latest.values.weight_kg} kg</strong>
                  </div>
                  <div>
                    <span>Body fat</span>
                    <strong>{latest.values.fat_percent}%</strong>
                    {latest.fat_category && (
                      <small>
                        {FAT_LABEL[latest.fat_category] ?? latest.fat_category}
                      </small>
                    )}
                  </div>
                  <div>
                    <span>Muscle</span>
                    <strong>{latest.values.muscle_kg} kg</strong>
                  </div>
                </div>

                {progress ? (
                  <>
                    <div className="adm-coach">
                      <span
                        className={`adm-chip ${overallClass(progress.overall)}`}
                      >
                        {OVERALL_LABEL[progress.overall]}
                        {progress.days_between !== null
                          ? ` · ${progress.days_between} days since the scan before`
                          : ""}
                      </span>
                      <p>{progress.coach_note ?? progress.summary.join(" ")}</p>
                    </div>

                    <ul className="adm-changes">
                      {progress.changes.map((change) => (
                        <li key={change.key}>
                          <span>{change.label}</span>
                          <span className="adm-muted">
                            {change.previous} → {change.current} {change.unit}
                          </span>
                          <b className={`adm-verdict ${change.verdict}`}>
                            {change.change > 0 ? "+" : ""}
                            {change.change}
                          </b>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="adm-muted">
                    Only one scan so far, so there is nothing to compare yet.
                  </p>
                )}

                <h4>All scans</h4>
                <ul className="adm-recent">
                  {inbody.scans.map((scan) => (
                    <li key={scan.id}>
                      <span>
                        <strong>{formatDate(scan.created_at)}</strong>
                        <small>
                          {scan.weight_kg} kg · {scan.fat_percent}% fat
                        </small>
                      </span>
                      <span>
                        {scan.overall && (
                          <span
                            className={`adm-chip ${overallClass(scan.overall)}`}
                          >
                            {OVERALL_LABEL[scan.overall]}
                          </span>
                        )}
                      </span>
                      <span className="adm-muted">
                        {scan.muscle_kg !== null ? `${scan.muscle_kg} kg muscle` : ""}
                      </span>
                    </li>
                  ))}
                </ul>

                <p className="adm-muted adm-privacy">
                  Health data. Only admins can see it. Use it only to support
                  the customer.
                </p>
              </>
            )}
          </>
        )}
      </aside>
    </div>
  );
}

export default AdminCustomers;
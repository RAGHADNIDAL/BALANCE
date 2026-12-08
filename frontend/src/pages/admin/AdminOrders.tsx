import { useCallback, useEffect, useRef, useState } from "react";
import {
  AdminApiError,
  changeOrderStatus,
  getOrderDetail,
  getOrders,
  type OrderDetail,
  type OrdersData,
} from "../../services/adminApi";
import AdminSidebar, { type AdminPageName } from "./AdminSidebar";

type Props = {
  token: string;
  onLogout: (reason?: string) => void;
  onNavigate: (page: AdminPageName) => void;
};

const REFRESH_MS = 30_000;

const TABS: { key: string; label: string }[] = [
  { key: "", label: "All" },
  { key: "confirmed", label: "Confirmed" },
  { key: "preparing", label: "Preparing" },
  { key: "picked_up", label: "Picked up" },
  { key: "on_the_way", label: "On the way" },
  { key: "delivered", label: "Delivered" },
  { key: "cancelled", label: "Cancelled" },
];

const STATUS_LABEL: Record<string, string> = {
  confirmed: "Confirmed",
  preparing: "Preparing",
  picked_up: "Picked up",
  on_the_way: "On the way",
  delivered: "Delivered",
  cancelled: "Cancelled",
};
// The next step of an order (the admin moves it one step at a time)
const NEXT_STATUS: Record<string, string> = {
  confirmed: "preparing",
  preparing: "picked_up",
  picked_up: "on_the_way",
  on_the_way: "delivered",
};
function statusClass(status: string): string {
  if (status === "delivered") return "done";
  if (status === "cancelled") return "cancelled";
  return "active";
}

const money = (value: number | string) => `${Number(value).toFixed(2)} JOD`;

// "29 Nov, 14:05"
function formatTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// ---- the page --------------------------------------------------------
function AdminOrders({ token, onLogout, onNavigate }: Props) {
  const [data, setData] = useState<OrdersData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const [status, setStatus] = useState("");
  const [search, setSearch] = useState(""); // what she types
  const [query, setQuery] = useState(""); // what we send (after a pause)
  const [page, setPage] = useState(1);

  const [selectedId, setSelectedId] = useState<number | null>(null);

  // Only the newest answer may update the screen
  const lastRequest = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++lastRequest.current;
    try {
      const result = await getOrders(token, { status, q: query, page });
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
          err instanceof Error ? err.message : "Could not load the orders."
        );
      }
    } finally {
      if (requestId === lastRequest.current) setLoading(false);
    }
  }, [token, status, query, page, onLogout]);

  // load when the filter changes, then refresh every 30 seconds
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

  const chooseTab = (key: string) => {
    setStatus(key);
    setPage(1);
  };

  return (
    <div className="adm-shell">
      <AdminSidebar
        current="orders"
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <main className="adm-main">
        <header className="adm-topbar">
          <h1>Orders</h1>
          <div className="adm-topbar-right">
            <button className="adm-ghost" type="button" onClick={load}>
              ↻ Refresh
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

        {/* status tabs with the number of orders in each */}
        <div className="adm-tabs" role="tablist">
          {TABS.map((tab) => (
            <button
              key={tab.key || "all"}
              type="button"
              role="tab"
              aria-selected={status === tab.key}
              className={`adm-tab${status === tab.key ? " active" : ""}`}
              onClick={() => chooseTab(tab.key)}
            >
              {tab.label}
              <span>{data?.counts[tab.key || "all"] ?? 0}</span>
            </button>
          ))}
        </div>

        <input
          className="adm-input adm-search"
          type="search"
          placeholder="Search by customer name, email, phone or order number"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />

        <section className="adm-card adm-table-card">
          {loading && <p className="adm-muted">Loading...</p>}

          {data && data.orders.length === 0 && !loading && (
            <p className="adm-muted">No orders found.</p>
          )}

          {data && data.orders.length > 0 && (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Meals</th>
                    <th>Total</th>
                    <th>Payment</th>
                    <th>Status</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {data.orders.map((order) => (
                    <tr
                      key={order.id}
                      onClick={() => setSelectedId(order.id)}
                    >
                      <td>
                        <strong>#{order.id}</strong>
                      </td>
                      <td>
                        {order.customer.name}
                        <small>{order.customer.email}</small>
                      </td>
                      <td>
                        {order.first_item ?? "-"}
                        {order.item_count > 1 && (
                          <small>{order.item_count} items in total</small>
                        )}
                      </td>
                      <td>{money(order.total)}</td>
                      <td className="adm-cap">{order.payment_method}</td>
                      <td>
                        <span
                          className={`adm-chip ${statusClass(order.status)}`}
                        >
                          {STATUS_LABEL[order.status] ?? order.status}
                        </span>
                      </td>
                      <td>{formatTime(order.created_at)}</td>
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
                Page {data.page} of {data.pages} · {data.total} orders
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
                <OrderPanel
          token={token}
          orderId={selectedId}
          onChanged={load}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}

// ---- the side panel with everything about one order -------------------
function OrderPanel({
  token,
  orderId,
  onChanged,
  onClose,
}: {
  token: string;
  orderId: number;
  onChanged: () => void;
  onClose: () => void;
}) {
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);

  // Send the new status to the backend, then show the updated order
  const move = async (newStatus: string) => {
    setBusy(true);
    setActionError("");
    try {
      setOrder(await changeOrderStatus(token, orderId, newStatus));
      setConfirmCancel(false);
      onChanged(); // refresh the table behind the panel
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not change the status."
      );
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    let cancelled = false;
    getOrderDetail(token, orderId)
      .then((result) => {
        if (!cancelled) setOrder(result);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Could not load the order."
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, orderId]);

  // Escape closes the panel
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="adm-overlay" onClick={onClose}>
      <aside
        className="adm-panel"
        role="dialog"
        aria-label={`Order ${orderId}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="adm-panel-head">
          <h2>Order #{orderId}</h2>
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
        {!order && !error && <p className="adm-muted">Loading...</p>}

        {order && (
          <>
            <span className={`adm-chip ${statusClass(order.status)}`}>
              {STATUS_LABEL[order.status] ?? order.status}
            </span>
                        {order.status !== "delivered" && order.status !== "cancelled" && (
              <div className="adm-actions">
                {NEXT_STATUS[order.status] && (
                  <button
                    className="adm-primary adm-action"
                    type="button"
                    disabled={busy}
                    onClick={() => move(NEXT_STATUS[order.status])}
                  >
                    Mark as {STATUS_LABEL[NEXT_STATUS[order.status]]}
                  </button>
                )}

                {!confirmCancel ? (
                  <button
                    className="adm-danger"
                    type="button"
                    disabled={busy}
                    onClick={() => setConfirmCancel(true)}
                  >
                    Cancel order
                  </button>
                ) : (
                  <div className="adm-confirm">
                    <span>Cancel this order for good?</span>
                    <button
                      className="adm-danger solid"
                      type="button"
                      disabled={busy}
                      onClick={() => move("cancelled")}
                    >
                      Yes, cancel
                    </button>
                    <button
                      className="adm-ghost"
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmCancel(false)}
                    >
                      No
                    </button>
                  </div>
                )}

                {actionError && (
                  <div className="adm-form-error">{actionError}</div>
                )}
              </div>
            )}
            <h4>Customer</h4>
            <p>
              {order.customer.name}
              <small>{order.customer.email}</small>
              <small>{order.phone}</small>
            </p>

            <h4>Delivery address</h4>
            <p>{order.delivery_address}</p>
            {order.notes && (
              <>
                <h4>Notes</h4>
                <p>{order.notes}</p>
              </>
            )}

            <h4>Meals</h4>
            <ul className="adm-items">
              {order.items.map((item, index) => (
                <li key={index}>
                  <span>
                    {item.quantity} × {item.name}
                    {item.customized && (
                      <em className="adm-custom"> customized</em>
                    )}
                  </span>
                  <b>{money(Number(item.unit_price) * item.quantity)}</b>
                </li>
              ))}
            </ul>
            <div className="adm-sum">
              <span>Subtotal</span>
              <span>{money(order.subtotal)}</span>
            </div>
            <div className="adm-sum">
              <span>Delivery</span>
              <span>{money(order.delivery_fee)}</span>
            </div>
            <div className="adm-sum total">
              <span>
                Total ·{" "}
                <span className="adm-cap">{order.payment_method}</span>
              </span>
              <span>{money(order.total)}</span>
            </div>

            {order.driver && (
              <>
                <h4>Driver</h4>
                <p>
                  {order.driver.name}
                  <small>
                    {order.driver.vehicle} · {order.driver.plate}
                  </small>
                  <small>{order.driver.phone}</small>
                </p>
              </>
            )}

            <h4>Timeline</h4>
            <ol className="adm-timeline">
              {order.events.map((event, index) => (
                <li key={index}>
                  <i className={statusClass(event.status)} />
                  <span>{STATUS_LABEL[event.status] ?? event.status}</span>
                  <small>{formatTime(event.at)}</small>
                </li>
              ))}
            </ol>
          </>
        )}
      </aside>
    </div>
  );
}

export default AdminOrders;
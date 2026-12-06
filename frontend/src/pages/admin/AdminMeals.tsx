import { useCallback, useEffect, useRef, useState } from "react";
import {
  AdminApiError,
  getMeals,
  mealImageUrl,
  updateMeal,
  type MealRow,
  type MealsData,
} from "../../services/adminApi";
import AdminSidebar, { type AdminPageName } from "./AdminSidebar";

type Props = {
  token: string;
  onLogout: (reason?: string) => void;
  onNavigate: (page: AdminPageName) => void;
};

const TABS: { key: string; label: string }[] = [
  { key: "all", label: "All" },
  { key: "available", label: "Visible" },
  { key: "hidden", label: "Hidden" },
];

const money = (value: number) => `${value.toFixed(2)} JOD`;

// ---- the page --------------------------------------------------------
function AdminMeals({ token, onLogout, onNavigate }: Props) {
  const [data, setData] = useState<MealsData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const [visibility, setVisibility] = useState("all");
  const [search, setSearch] = useState(""); // what she types
  const [query, setQuery] = useState(""); // what we send (after a pause)
  const [page, setPage] = useState(1);

  // which meal is being saved, and which price is being edited
  const [busyId, setBusyId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [priceText, setPriceText] = useState("");
  const [rowError, setRowError] = useState("");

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
    try {
      const result = await getMeals(token, { visibility, q: query, page });
      if (requestId !== lastRequest.current) return;
      setData(result);
      setError("");
    } catch (err) {
      if (requestId !== lastRequest.current) return;
      const message = handleFailure(err, "Could not load the meals.");
      if (message) setError(message);
    } finally {
      if (requestId === lastRequest.current) setLoading(false);
    }
  }, [token, visibility, query, page, handleFailure]);

  // No auto-refresh here: it would erase a price while she is typing it
  useEffect(() => {
    load();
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
    setVisibility(key);
    setPage(1);
  };

  // Send one change to the backend, then show the fresh list
  const save = async (
    meal: MealRow,
    change: { price?: number; is_available?: boolean }
  ) => {
    setBusyId(meal.id);
    setRowError("");
    try {
      await updateMeal(token, meal.id, change);
      setEditingId(null);
      await load();
    } catch (err) {
      const message = handleFailure(err, "Could not save the change.");
      if (message) setRowError(`${meal.name}: ${message}`);
    } finally {
      setBusyId(null);
    }
  };

  const startEdit = (meal: MealRow) => {
    setEditingId(meal.id);
    setPriceText(meal.price.toFixed(2));
    setRowError("");
  };

  const savePrice = (meal: MealRow) => {
    const value = Number(priceText);
    if (!priceText.trim() || Number.isNaN(value) || value <= 0 || value > 500) {
      setRowError("Enter a price between 0.01 and 500 JOD.");
      return;
    }
    save(meal, { price: Math.round(value * 100) / 100 });
  };

  return (
    <div className="adm-shell">
      <AdminSidebar
        current="meals"
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <main className="adm-main">
        <header className="adm-topbar">
          <h1>Meals</h1>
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
        {rowError && (
          <div className="adm-error" role="alert">
            <span>{rowError}</span>
          </div>
        )}

        <div className="adm-tabs" role="tablist">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={visibility === tab.key}
              className={`adm-tab${visibility === tab.key ? " active" : ""}`}
              onClick={() => chooseTab(tab.key)}
            >
              {tab.label}
              <span>{data?.counts[tab.key as "all" | "available" | "hidden"] ?? 0}</span>
            </button>
          ))}
        </div>

        <input
          className="adm-input adm-search"
          type="search"
          placeholder="Search by meal name"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />

        <section className="adm-card adm-table-card">
          {loading && <p className="adm-muted">Loading...</p>}

          {data && data.meals.length === 0 && !loading && (
            <p className="adm-muted">No meals found.</p>
          )}

          {data && data.meals.length > 0 && (
            <div className="adm-table-wrap">
              <table className="adm-table adm-meals-table">
                <thead>
                  <tr>
                    <th>Meal</th>
                    <th>Calories</th>
                    <th>Protein</th>
                    <th>Price</th>
                    <th>Visible to customers</th>
                  </tr>
                </thead>
                <tbody>
                  {data.meals.map((meal) => {
                    const photo = mealImageUrl(meal.image_url);
                    const busy = busyId === meal.id;
                    return (
                      <tr key={meal.id} className="adm-static-row">
                        <td>
                          <div className="adm-meal-cell">
                            {photo ? (
                              <img src={photo} alt="" className="adm-thumb" />
                            ) : (
                              <span className="adm-thumb adm-thumb-empty" />
                            )}
                            <span>
                              <strong>{meal.name}</strong>
                              <small>{meal.category}</small>
                            </span>
                          </div>
                        </td>
                        <td>{meal.calories ?? "-"}</td>
                        <td>
                          {meal.protein_g !== null ? `${meal.protein_g} g` : "-"}
                        </td>
                        <td>
                          {editingId === meal.id ? (
                            <div className="adm-price-edit">
                              <input
                                className="adm-input adm-price-input"
                                type="number"
                                min="0.01"
                                max="500"
                                step="0.01"
                                autoFocus
                                value={priceText}
                                disabled={busy}
                                onChange={(event) =>
                                  setPriceText(event.target.value)
                                }
                                onKeyDown={(event) => {
                                  if (event.key === "Enter") savePrice(meal);
                                  if (event.key === "Escape") setEditingId(null);
                                }}
                              />
                              <button
                                className="adm-ghost"
                                type="button"
                                disabled={busy}
                                onClick={() => savePrice(meal)}
                              >
                                Save
                              </button>
                              <button
                                className="adm-ghost"
                                type="button"
                                disabled={busy}
                                onClick={() => setEditingId(null)}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              className="adm-link adm-price-link"
                              type="button"
                              disabled={busy}
                              onClick={() => startEdit(meal)}
                              title="Click to change the price"
                            >
                              {money(meal.price)}
                            </button>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={meal.is_available}
                            aria-label={`${meal.name} visible to customers`}
                            className={`adm-switch${
                              meal.is_available ? " on" : ""
                            }`}
                            disabled={busy}
                            onClick={() =>
                              save(meal, { is_available: !meal.is_available })
                            }
                          >
                            <i />
                          </button>
                          <span className="adm-switch-label">
                            {meal.is_available ? "Visible" : "Hidden"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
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
                Page {data.page} of {data.pages} · {data.total} meals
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

        <p className="adm-muted adm-note">
          A new price applies to new orders only. Old orders keep the price
          they were bought at.
        </p>
      </main>
    </div>
  );
}

export default AdminMeals;
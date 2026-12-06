import { createContext, useContext, type ReactNode } from "react";
import AdminBrand from "./AdminBrand";

export type AdminPageName =
  | "dashboard"
  | "orders"
  | "customers"
  | "meals"
  | "reports";
  // How many orders are new (waiting to be accepted). AdminPage fills it,
// so every page can show the badge without extra props.
export const NewOrdersContext = createContext(0);
type Props = {
  current: AdminPageName;
  onNavigate: (page: AdminPageName) => void;
  onLogout: (reason?: string) => void;
};

// Simple line icons (inline SVG, they take the text color)
const icon = (children: ReactNode) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const PAGES: { key: AdminPageName; label: string; icon: ReactNode }[] = [
  {
    key: "dashboard",
    label: "Dashboard",
    icon: icon(
      <>
        <rect x="3" y="3" width="7" height="9" rx="1.5" />
        <rect x="14" y="3" width="7" height="5" rx="1.5" />
        <rect x="14" y="12" width="7" height="9" rx="1.5" />
        <rect x="3" y="16" width="7" height="5" rx="1.5" />
      </>
    ),
  },
  {
    key: "orders",
    label: "Orders",
    icon: icon(
      <>
        <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
        <path d="M9 8h6M9 12h6" />
      </>
    ),
  },
    {
    key: "customers",
    label: "Customers",
    icon: icon(
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c.5-3.6 3-5.5 6.5-5.5s6 1.9 6.5 5.5" />
        <path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c2 .6 3.2 2.3 3.5 5.2" />
      </>
    ),
  },
    {
    key: "meals",
    label: "Meals",
    icon: icon(
      <>
        <path d="M4 12h16a8 8 0 0 1-16 0z" />
        <path d="M9 8c0-1.5 1-1.5 1-3M14 8c0-1.5 1-1.5 1-3" />
      </>
    ),
  },
    {
    key: "reports",
    label: "Reports",
    icon: icon(
      <>
        <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
      </>
    ),
  },
];

// The left menu, shared by every admin page.
// Pages that are not built yet are not shown.
function AdminSidebar({ current, onNavigate, onLogout }: Props) {
  const newOrders = useContext(NewOrdersContext);

  return (
    <aside className="adm-sidebar">
      <AdminBrand />

      <nav className="adm-nav" aria-label="Admin navigation">
        {PAGES.map((page) => (
          <button
            key={page.key}
            className={`adm-nav-item${current === page.key ? " active" : ""}`}
            type="button"
            onClick={() => onNavigate(page.key)}
          >
            {page.icon}
            {page.label}
            {page.key === "orders" && newOrders > 0 && (
              <span
                className="adm-badge"
                aria-label={`${newOrders} new orders`}
              >
                {newOrders > 99 ? "99+" : newOrders}
              </span>
            )}
          </button>
        ))}
      </nav>

      <button className="adm-logout" type="button" onClick={() => onLogout()}>
        {icon(
          <>
            <path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4" />
            <path d="M16 8l4 4-4 4M20 12H9" />
          </>
        )}
        Log out
      </button>
    </aside>
  );
}

export default AdminSidebar;
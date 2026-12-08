import { useCallback, useEffect, useState } from "react";
import {
  clearAdminToken,
  getAdminToken,
  getOrders,
  saveAdminToken,
} from "../../services/adminApi";
import AdminLogin from "./AdminLogin";
import AdminDashboard from "./AdminDashboard";
import AdminOrders from "./AdminOrders";
import AdminCustomers from "./AdminCustomers";
import AdminMeals from "./AdminMeals";
import AdminReports from "./AdminReports";
import { NewOrdersContext, type AdminPageName } from "./AdminSidebar";
import "./admin.css";

// /admin: shows the login form, or the admin pages when logged in
function AdminPage() {
  const [token, setToken] = useState<string | null>(getAdminToken());
  // a message for the login form (for example "not an admin")
  const [notice, setNotice] = useState("");
  // which admin page is open (there is no router, so we keep it here)
  const [page, setPage] = useState<AdminPageName>("dashboard");

  const handleLoggedIn = (newToken: string) => {
    saveAdminToken(newToken);
    setNotice("");
    setToken(newToken);
  };

  const handleLogout = useCallback((reason?: string) => {
    clearAdminToken();
    setNotice(reason ?? "");
    setToken(null);
    setPage("dashboard");
  }, []);

  // number of new orders (status "confirmed"), refreshed every 30 seconds
  const [newOrders, setNewOrders] = useState(0);
  useEffect(() => {
    if (!token) {
      setNewOrders(0);
      return;
    }
    let current = true;
    const check = () => {
      getOrders(token, { status: "confirmed", q: "", page: 1 })
        .then((data) => {
          if (current) setNewOrders(data.counts.confirmed ?? 0);
        })
        .catch(() => {
          // the badge is only a hint: ignore errors (the pages handle login)
        });
    };
    check();
    const timer = setInterval(check, 30_000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [token, page]);

  if (!token) {
    return <AdminLogin notice={notice} onLoggedIn={handleLoggedIn} />;
  }

  const common = {
    token,
    onLogout: handleLogout,
    onNavigate: setPage,
  };

  let content;
  if (page === "reports") content = <AdminReports {...common} />;
  else if (page === "meals") content = <AdminMeals {...common} />;
  else if (page === "customers") content = <AdminCustomers {...common} />;
  else if (page === "orders") content = <AdminOrders {...common} />;
  else content = <AdminDashboard {...common} />;

  return (
    <NewOrdersContext.Provider value={newOrders}>
      {content}
    </NewOrdersContext.Provider>
  );
}

export default AdminPage;
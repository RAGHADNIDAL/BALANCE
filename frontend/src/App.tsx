import LandingPage from "./pages/home/LandingPage";
import AdminPage from "./pages/admin/AdminPage";

function App() {
  // The site has no router yet: /admin opens the admin dashboard,
  // every other address shows the landing page.
  if (window.location.pathname.startsWith("/admin")) {
    return <AdminPage />;
  }

  return <LandingPage />;
}

export default App;
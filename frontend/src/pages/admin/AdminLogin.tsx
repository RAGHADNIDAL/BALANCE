import { useState, type FormEvent } from "react";
import { AdminApiError, loginAdmin } from "../../services/adminApi";
import AdminBrand from "./AdminBrand";

type Props = {
  notice: string;
  onLoggedIn: (token: string) => void;
};

function AdminLogin({ notice, onLoggedIn }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (loading) return;

    setError("");
    setLoading(true);
    try {
      onLoggedIn(await loginAdmin(email, password));
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="adm-login-page">
      <form className="adm-login-card" onSubmit={handleSubmit}>
        <AdminBrand />

        <h1>Welcome back</h1>
        <p className="adm-muted">Log in to manage your restaurant.</p>

        {(notice || error) && (
          <p className="adm-form-error" role="alert">
            {error || notice}
          </p>
        )}

        <label className="adm-label" htmlFor="adm-email">
          Email address
        </label>
        <input
          id="adm-email"
          className="adm-input"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <label className="adm-label" htmlFor="adm-password">
          Password
        </label>
        <input
          id="adm-password"
          className="adm-input"
          type="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <button className="adm-primary" type="submit" disabled={loading}>
          {loading ? "Please wait..." : "Log in →"}
        </button>
      </form>
    </main>
  );
}

export default AdminLogin;
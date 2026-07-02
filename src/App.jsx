import { AuthProvider, useAuth } from "./lib/AuthContext";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import PublicTracking from "./pages/PublicTracking";

function AuthenticatedApp() {
  const { session, loading } = useAuth();

  if (loading) {
    return (
      <div className="app-shell">
        <div className="center-spin">Cargando...</div>
      </div>
    );
  }

  return session ? <Dashboard /> : <Login />;
}

export default function App() {
  const path = window.location.pathname;
  const trackingMatch = path.match(/^\/t\/([0-9a-fA-F-]{36})\/?$/);

  if (trackingMatch) {
    return <PublicTracking token={trackingMatch[1]} />;
  }

  return (
    <AuthProvider>
      <AuthenticatedApp />
    </AuthProvider>
  );
}

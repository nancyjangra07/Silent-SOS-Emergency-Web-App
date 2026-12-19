import { useEffect, useState } from "react";
import { NavLink, Route, Routes } from "react-router-dom";
import { MOCK, api, auth, prefs } from "./api.js";
import { applyAppearance, getAppearance, saveAppearance } from "./appearance.js";
import { getCurrentLocation } from "./geo.js";
import Auth from "./pages/Auth.jsx";
import Sos from "./pages/Sos.jsx";
import Safety from "./pages/Safety.jsx";
import Contacts from "./pages/Contacts.jsx";
import Track from "./pages/Track.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Settings from "./pages/Settings.jsx";

export default function App() {
  const [user, setUser] = useState(() => auth.getUser());
  const [appearance, setAppearance] = useState(() => applyAppearance(getAppearance()));
  const signedIn = MOCK || Boolean(auth.getToken());

  useEffect(() => {
    if (!signedIn) return;
    const interval = setInterval(async () => {
      const checkIn = prefs.getCheckIn();
      if (!checkIn || Date.now() < checkIn.expiresAt) return;
      prefs.setCheckIn(null);
      if (localStorage.getItem("activeAlert")) return;
      const loc = await getCurrentLocation();
      try {
        const alert = await api.trigger(loc, { category: "Check-In Missed" });
        localStorage.setItem("activeAlert", alert.id);
      } catch {
        localStorage.setItem("pendingSos", JSON.stringify({ loc, t: Date.now(), category: "Check-In Missed" }));
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [signedIn]);

  const handleAppearance = (next) => {
    setAppearance(saveAppearance(next));
  };

  const handleSignOut = () => {
    auth.clear();
    setUser(null);
  };

  return (
    <Routes>
      <Route path="/track/:id" element={<Track />} />
      <Route
        path="*"
        element={
          !signedIn ? (
            <Auth onAuth={(u) => setUser(u)} />
          ) : (
            <div className="shell">
              <header className="topbar">
                <div className="topbar-inner">
                  <NavLink to="/" className="brand" end>
                    <span className="brand-dot" aria-hidden="true" />
                    <span>{appearance.appTitle || "Daily Notes"}</span>
                  </NavLink>
                  <nav className="tabs" aria-label="Main">
                    <NavLink to="/" end>
                      Notes
                    </NavLink>
                    <NavLink to="/safety">Safety</NavLink>
                    <NavLink to="/contacts">Contacts</NavLink>
                    <NavLink to="/dashboard">Dashboard</NavLink>
                    <NavLink to="/settings">Settings</NavLink>
                  </nav>
                </div>
              </header>
              <main>
                <Routes>
                  <Route path="/" element={<Sos key={user?.id || "anon"} appTitle={appearance.appTitle} />} />
                  <Route path="/safety" element={<Safety />} />
                  <Route
                    path="/contacts"
                    element={<Contacts key={user?.id || "anon"} user={user} onSignOut={handleSignOut} />}
                  />
                  <Route path="/dashboard" element={<Dashboard key={user?.id || "anon"} user={user} />} />
                  <Route
                    path="/settings"
                    element={
                      <Settings
                        user={user}
                        onAuth={(u) => setUser(u)}
                        onSignOut={handleSignOut}
                        appearance={appearance}
                        onAppearance={handleAppearance}
                      />
                    }
                  />
                </Routes>
              </main>
            </div>
          )
        }
      />
    </Routes>
  );
}

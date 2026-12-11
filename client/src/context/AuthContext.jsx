import { useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api";
import { AuthContext } from "./contextValue";

const TOKEN_KEY = "digital-bookshelf-token";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(localStorage.getItem(TOKEN_KEY)));

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return undefined;
    apiRequest("/auth/me")
      .then(({ user: currentUser }) => setUser(currentUser))
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const handleExpired = () => setUser(null);
    window.addEventListener("auth:expired", handleExpired);
    return () => window.removeEventListener("auth:expired", handleExpired);
  }, []);

  const authenticate = async (path, credentials) => {
    const result = await apiRequest(path, {
      method: "POST",
      body: JSON.stringify(credentials),
    });
    localStorage.setItem(TOKEN_KEY, result.token);
    setUser(result.user);
    return result.user;
  };

  const value = useMemo(() => ({
    user,
    loading,
    login: (credentials) => authenticate("/auth/login", credentials),
    register: (credentials) => authenticate("/auth/register", credentials),
    updateUser: (updatedUser) => setUser(updatedUser),
    logout: () => {
      localStorage.removeItem(TOKEN_KEY);
      setUser(null);
    },
  }), [user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

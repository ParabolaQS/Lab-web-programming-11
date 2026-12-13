import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { login as apiLogin, register as apiRegister } from "./api/auth.js";
import { setAuthToken, setUnauthorizedHandler } from "./api/request.js";

const STORAGE_KEY = "reading_list_session";

function loadStoredSession() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { token: null, user: null };
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.token === "string" &&
      parsed.token.length > 0 &&
      parsed.user &&
      typeof parsed.user === "object"
    ) {
      return { token: parsed.token, user: parsed.user };
    }
  } catch {
    // Ignore corrupted storage entries.
  }
  return { token: null, user: null };
}

// Hydrate token into the request helper synchronously before the first render/request.
const initialSession = loadStoredSession();
setAuthToken(initialSession.token);

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(initialSession);
  const [sessionMessage, setSessionMessage] = useState("");

  const persistSession = useCallback((nextToken, nextUser) => {
    setAuthToken(nextToken);
    if (nextToken && nextUser) {
      const stored = { token: nextToken, user: nextUser };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
      setSession(stored);
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
      setSession({ token: null, user: null });
    }
  }, []);

  const logout = useCallback(
    (message = "") => {
      persistSession(null, null);
      setSessionMessage(message);
    },
    [persistSession],
  );

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logout("Your session has expired. Please sign in again.");
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const login = useCallback(
    async ({ email, password }) => {
      const result = await apiLogin({ email, password });
      persistSession(result.token, result.user);
      setSessionMessage("");
      return result.user;
    },
    [persistSession],
  );

  const register = useCallback(
    async ({ email, password }) => {
      await apiRegister({ email, password });
      const result = await apiLogin({ email, password });
      persistSession(result.token, result.user);
      setSessionMessage("");
      return result.user;
    },
    [persistSession],
  );

  const clearSessionMessage = useCallback(() => setSessionMessage(""), []);

  return (
    <AuthContext.Provider
      value={{
        user: session.user,
        token: session.token,
        sessionMessage,
        clearSessionMessage,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider.");
  }
  return ctx;
}

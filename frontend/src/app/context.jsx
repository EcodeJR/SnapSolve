import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import PropTypes from 'prop-types';
import { get, post, setCsrf } from '../utils/api';
const AuthContext = createContext(null),
  ThemeContext = createContext(null);
function clearPersonalStorage() {
  for (const storage of [sessionStorage, localStorage]) {
    for (const key of Object.keys(storage)) if (key.startsWith('ss:')) storage.removeItem(key);
  }
}
export function Providers({ children }) {
  const [user, setUser] = useState(null),
    [ready, setReady] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'system');
  const [connectionError, setConnectionError] = useState('');
  const refresh = useCallback(async () => {
    try {
      const result = await get('/auth/me');
      const old = sessionStorage.getItem('identity');
      const identity = result.user?.id || 'guest';
      if (old && old !== identity) clearPersonalStorage();
      sessionStorage.setItem('identity', identity);
      if (result.user)
        sessionStorage.setItem(
          'ss:offline-profile',
          JSON.stringify({
            id: result.user.id,
            name: result.user.name,
            preferences: { lowData: result.user.preferences?.lowData },
            offline: true,
          }),
        );
      else sessionStorage.removeItem('ss:offline-profile');
      setUser(result.user);
      setCsrf(result.csrf);
      setConnectionError('');
    } catch (error) {
      let cached = null;
      if (!error.status) {
        try {
          cached = JSON.parse(sessionStorage.getItem('ss:offline-profile'));
        } catch {
          /* Ignore an invalid device profile. */
        }
      }
      setUser(cached);
      setCsrf(null);
      setConnectionError(error.message);
    } finally {
      setReady(true);
    }
  }, []);
  useEffect(() => {
    refresh();
    const expire = () => {
      clearPersonalStorage();
      setUser(null);
      setCsrf(null);
    };
    window.addEventListener('snapsolve:expired', expire);
    window.addEventListener('online', refresh);
    return () => {
      window.removeEventListener('snapsolve:expired', expire);
      window.removeEventListener('online', refresh);
    };
  }, [refresh]);
  useEffect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)');
    const update = () => {
      const active = theme === 'system' ? (query.matches ? 'dark' : 'light') : theme;
      document.documentElement.dataset.theme = active;
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', active === 'dark' ? '#191214' : '#8f2635');
    };
    update();
    query.addEventListener('change', update);
    localStorage.setItem('theme', theme);
    return () => query.removeEventListener('change', update);
  }, [theme]);
  const authenticate = async (mode, values) => {
    const result = await post('/auth/' + mode, values);
    clearPersonalStorage();
    setUser(result.user);
    setCsrf(result.csrf);
    sessionStorage.setItem('identity', result.user.id);
  };
  const logout = async (all = false) => {
    await post(all ? '/auth/logout-all' : '/auth/logout', {});
    clearPersonalStorage();
    setUser(null);
    setCsrf(null);
    sessionStorage.removeItem('identity');
  };
  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      <AuthContext.Provider value={{ user, ready, refresh, authenticate, logout, connectionError }}>
        {children}
      </AuthContext.Provider>
    </ThemeContext.Provider>
  );
}
Providers.propTypes = { children: PropTypes.node };
export const useAuth = () => useContext(AuthContext);
export const useTheme = () => useContext(ThemeContext);

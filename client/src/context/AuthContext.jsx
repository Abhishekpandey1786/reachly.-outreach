import { createContext, useContext, useState } from 'react';
import api from '../api';
const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => { try { return JSON.parse(localStorage.getItem('reachly_user')); } catch { return null; } });
  const [loading, setLoading] = useState(false);
  const save = data => { localStorage.setItem('reachly_token', data.token); localStorage.setItem('reachly_user', JSON.stringify(data.user)); setUser(data.user); };
  const login = async (email, password) => { setLoading(true); try { const { data } = await api.post('/auth/login', { email, password }); save(data); } finally { setLoading(false); } };
  const signup = async (name, email, password) => { setLoading(true); try { const { data } = await api.post('/auth/signup', { name, email, password }); save(data); } finally { setLoading(false); } };
  const logout = () => { localStorage.removeItem('reachly_token'); localStorage.removeItem('reachly_user'); setUser(null); };
  return <AuthContext.Provider value={{ user, login, signup, logout, loading }}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);

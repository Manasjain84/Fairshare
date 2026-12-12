import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const initial = user.name.trim().charAt(0).toUpperCase();

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand">
            <span className="brand-mark">₹</span> FairShare
          </Link>
          <div className="topbar-user">
            <span className="avatar">{initial}</span>
            <span className="user-name">{user.name}</span>
            <button className="secondary small" onClick={logout}>Log out</button>
          </div>
        </div>
      </header>
      <main className="page">{children}</main>
    </>
  );
}
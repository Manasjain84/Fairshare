import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  return (
    <>
      <header className="page row" style={{ paddingBottom: 0 }}>
        <Link to="/" style={{ textDecoration: 'none', color: 'inherit' }}>
          <h2 style={{ margin: 0 }}>FairShare</h2>
        </Link>
        <div className="row">
          <span className="muted">{user.name}</span>
          <button className="secondary" onClick={logout}>Log out</button>
        </div>
      </header>
      <main className="page">{children}</main>
    </>
  );
}
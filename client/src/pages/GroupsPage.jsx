import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorMessage } from '../api/client';

export default function GroupsPage() {
  const [groups, setGroups] = useState([]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const res = await api.get('/groups');
      setGroups(res.data.groups);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const create = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/groups', { name });
      setName('');
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <>
      <h2>Your groups</h2>

      <form onSubmit={create} className="card" style={{ flexDirection: 'row' }}>
        <input
          style={{ flex: 1 }}
          placeholder="New group name (e.g. Goa Trip)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <button type="submit">Create group</button>
      </form>

      {error && <p className="error">{error}</p>}
      {loading && <p className="muted">Loading...</p>}
      {!loading && groups.length === 0 && <p className="muted">No groups yet. Create one above.</p>}

      {groups.map((g) => (
        <Link key={g._id} to={`/groups/${g._id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
          <div className="card row">
            <strong>{g.name}</strong>
            <span className="muted">{g.members.length} members</span>
          </div>
        </Link>
      ))}
    </>
  );
}
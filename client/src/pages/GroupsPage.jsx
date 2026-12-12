import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorMessage } from '../api/client';

export default function GroupsPage() {
  const [groups, setGroups] = useState([]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0); // bump to reload the list

  useEffect(() => {
    let cancelled = false;
    api
      .get('/groups')
      .then((res) => {
        if (!cancelled) setGroups(res.data.groups);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [version]);

  const create = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/groups', { name });
      setName('');
      setVersion((v) => v + 1);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <>
      <div className="page-head">
        <h1>Your groups</h1>
        <p className="muted">Create a group, add friends and keep track of who owes whom.</p>
      </div>

      <form onSubmit={create} className="card row">
        <input
          className="grow"
          placeholder="New group name (e.g. Goa Trip)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <button type="submit">Create group</button>
      </form>

      {error && <p className="error">{error}</p>}
      {loading && <p className="muted">Loading...</p>}
      {!loading && groups.length === 0 && (
        <div className="card center" style={{ marginTop: 0 }}>
          <p className="muted">No groups yet. Create your first one above.</p>
        </div>
      )}

      {groups.map((g) => (
        <Link key={g._id} to={`/groups/${g._id}`} className="card-link">
          <div className="card row hoverable">
            <div className="row left">
              <span className="avatar square">{g.name.charAt(0).toUpperCase()}</span>
              <strong>{g.name}</strong>
            </div>
            <span className="chip">
              {g.members.length} {g.members.length === 1 ? 'member' : 'members'}
            </span>
          </div>
        </Link>
      ))}
    </>
  );
}
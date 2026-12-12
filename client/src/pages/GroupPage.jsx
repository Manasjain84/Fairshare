import { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import api, { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatPaise } from '../utils/money';
import AddExpenseForm from '../components/AddExpenseForm';

export default function GroupPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [balances, setBalances] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [tab, setTab] = useState('expenses');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    try {
      const [g, e, b, s] = await Promise.all([
        api.get(`/groups/${id}`),
        api.get(`/groups/${id}/expenses`),
        api.get(`/groups/${id}/balances`),
        api.get(`/groups/${id}/simplify`),
      ]);
      setGroup(g.data.group);
      setExpenses(e.data.expenses);
      setBalances(b.data.balances);
      setTransfers(s.data.transfers);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Runs an action, shows any error, then refreshes everything
  const act = async (fn) => {
    setError('');
    try {
      await fn();
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const addMember = (e) => {
    e.preventDefault();
    act(async () => {
      await api.post(`/groups/${id}/members`, { email });
      setEmail('');
    });
  };

  const deleteExpense = (expenseId) => {
    if (!window.confirm('Delete this expense?')) return;
    act(() => api.delete(`/groups/${id}/expenses/${expenseId}`));
  };

  const recordPayment = (t) =>
    act(() => api.post(`/groups/${id}/settlements`, { from: t.from.id, to: t.to.id, amount: t.amount }));

  if (!group) {
    return error ? (
      <>
        <p className="error">{error}</p>
        <Link to="/">Back to groups</Link>
      </>
    ) : (
      <p className="muted">Loading...</p>
    );
  }

  const involved = (t) => String(t.from.id) === String(user.id) || String(t.to.id) === String(user.id);

  return (
    <>
      <Link to="/">&larr; All groups</Link>
      <h2>{group.name}</h2>
      <p className="muted">{group.members.map((m) => m.name).join(', ')}</p>

      <form onSubmit={addMember} className="row">
        <input
          style={{ flex: 1 }}
          type="email"
          placeholder="Add a member by email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <button type="submit">Add</button>
      </form>

      {error && <p className="error">{error}</p>}

      <div className="tabs">
        {['expenses', 'balances', 'settle'].map((t) => (
          <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
            {t === 'settle' ? 'Settle up' : t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {tab === 'expenses' && (
        <>
          <button onClick={() => setShowForm(!showForm)} style={{ marginBottom: 12 }}>
            {showForm ? 'Cancel' : 'Add expense'}
          </button>

          {showForm && (
            <AddExpenseForm
              groupId={id}
              members={group.members}
              currentUserId={user.id}
              onCreated={() => {
                setShowForm(false);
                load();
              }}
            />
          )}

          {expenses.length === 0 && <p className="muted">No expenses yet.</p>}
          {expenses.map((e) => (
            <div key={e._id} className="card row">
              <div>
                <strong>{e.description}</strong>
                <div className="muted">
                  {e.paidBy.name} paid &middot; {e.splitType} split &middot;{' '}
                  {new Date(e.date).toLocaleDateString()}
                </div>
              </div>
              <div className="row">
                <strong>{formatPaise(e.amount)}</strong>
                <button className="danger" onClick={() => deleteExpense(e._id)}>Delete</button>
              </div>
            </div>
          ))}
        </>
      )}

      {tab === 'balances' &&
        balances.map((b) => (
          <div key={b.user.id} className="card row">
            <span>{b.user.name}</span>
            <span className={b.balance > 0 ? 'pos' : b.balance < 0 ? 'neg' : 'muted'}>
              {b.balance > 0 ? 'is owed ' : b.balance < 0 ? 'owes ' : 'settled up '}
              {b.balance !== 0 && formatPaise(Math.abs(b.balance))}
            </span>
          </div>
        ))}

      {tab === 'settle' && (
        <>
          {transfers.length === 0 && <p className="muted">Everyone is settled up.</p>}
          {transfers.map((t) => (
            <div key={`${t.from.id}-${t.to.id}`} className="card row">
              <span>
                <strong>{t.from.name}</strong> pays <strong>{t.to.name}</strong> {formatPaise(t.amount)}
              </span>
              {involved(t) && <button onClick={() => recordPayment(t)}>Record payment</button>}
            </div>
          ))}
          <p className="muted">
            This is a simplified list of payments that settles the group. Record a payment once it has been made.
          </p>
        </>
      )}
    </>
  );
}
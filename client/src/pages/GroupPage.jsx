import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import api, { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatPaise } from '../utils/money';
import AddExpenseForm from '../components/AddExpenseForm';

const initial = (name) => name.trim().charAt(0).toUpperCase();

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
  const [version, setVersion] = useState(0); // bump to reload everything

  const reload = () => setVersion((v) => v + 1);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.get(`/groups/${id}`),
      api.get(`/groups/${id}/expenses`),
      api.get(`/groups/${id}/balances`),
      api.get(`/groups/${id}/simplify`),
    ])
      .then(([g, e, b, s]) => {
        if (cancelled) return;
        setGroup(g.data.group);
        setExpenses(e.data.expenses);
        setBalances(b.data.balances);
        setTransfers(s.data.transfers);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err));
      });

    return () => {
      cancelled = true;
    };
  }, [id, version]);

  // Runs an action, shows any error, then refreshes everything
  const act = async (fn) => {
    setError('');
    try {
      await fn();
      reload();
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

  const totalSpent = expenses.reduce((sum, e) => sum + e.amount, 0);
  const mine = balances.find((b) => String(b.user.id) === String(user.id));
  const myBalance = mine ? mine.balance : 0;
  const myLabel = myBalance > 0 ? 'You are owed' : myBalance < 0 ? 'You owe' : 'You are';
  const myValue = myBalance === 0 ? 'Settled up' : formatPaise(Math.abs(myBalance));
  const myClass = myBalance > 0 ? 'pos' : myBalance < 0 ? 'neg' : '';

  return (
    <>
      <Link to="/">&larr; All groups</Link>

      <div className="page-head" style={{ marginTop: 12 }}>
        <h1>{group.name}</h1>
        <div className="members">
          {group.members.map((m) => (
            <span key={m._id} className="member">
              <span className="avatar">{initial(m.name)}</span>
              {m.name}
            </span>
          ))}
        </div>
      </div>

      <div className="stats">
        <div className="stat">
          <div className="stat-label">Total spent</div>
          <div className="stat-value">{formatPaise(totalSpent)}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Expenses</div>
          <div className="stat-value">{expenses.length}</div>
        </div>
        <div className="stat">
          <div className="stat-label">{myLabel}</div>
          <div className={`stat-value ${myClass}`}>{myValue}</div>
        </div>
      </div>

      <form onSubmit={addMember} className="card row">
        <input
          className="grow"
          type="email"
          placeholder="Add a member by email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <button type="submit">Add member</button>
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
          <div style={{ marginBottom: 12 }}>
            <button onClick={() => setShowForm(!showForm)}>{showForm ? 'Cancel' : '+ Add expense'}</button>
          </div>

          {showForm && (
            <AddExpenseForm
              groupId={id}
              members={group.members}
              currentUserId={user.id}
              onCreated={() => {
                setShowForm(false);
                reload();
              }}
            />
          )}

          {expenses.length === 0 && <div className="card empty">No expenses yet. Add the first one.</div>}

          {expenses.map((e) => (
            <div key={e._id} className="card row">
              <div className="row left">
                <span className="avatar">{initial(e.paidBy.name)}</span>
                <div>
                  <strong>{e.description}</strong>
                  <div className="muted">
                    {e.paidBy.name} paid &middot; {e.splitType} split &middot;{' '}
                    {new Date(e.date).toLocaleDateString()}
                  </div>
                </div>
              </div>
              <div className="row">
                <span className="amount">{formatPaise(e.amount)}</span>
                <button className="danger small" onClick={() => deleteExpense(e._id)}>Delete</button>
              </div>
            </div>
          ))}
        </>
      )}

      {tab === 'balances' &&
        balances.map((b) => (
          <div key={b.user.id} className="card row">
            <div className="row left">
              <span className="avatar">{initial(b.user.name)}</span>
              <strong>{b.user.name}</strong>
            </div>
            <span className={b.balance > 0 ? 'pos' : b.balance < 0 ? 'neg' : 'muted'}>
              {b.balance > 0 && `is owed ${formatPaise(b.balance)}`}
              {b.balance < 0 && `owes ${formatPaise(Math.abs(b.balance))}`}
              {b.balance === 0 && 'settled up'}
            </span>
          </div>
        ))}

      {tab === 'settle' && (
        <>
          {transfers.length === 0 && <div className="card empty">Everyone is settled up. 🎉</div>}
          {transfers.map((t) => (
            <div key={`${t.from.id}-${t.to.id}`} className="card row">
              <span>
                <strong>{t.from.name}</strong> pays <strong>{t.to.name}</strong>{' '}
                <span className="amount">{formatPaise(t.amount)}</span>
              </span>
              {involved(t) && (
                <button className="small" onClick={() => recordPayment(t)}>Record payment</button>
              )}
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
import { useState } from 'react';
import api, { errorMessage } from '../api/client';
import { rupeesToPaise, formatPaise } from '../utils/money';

export default function AddExpenseForm({ groupId, members, currentUserId, onCreated }) {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState(currentUserId);
  const [splitType, setSplitType] = useState('equal');
  const [selected, setSelected] = useState(() => members.map((m) => m._id));
  const [values, setValues] = useState({}); // per-person rupees (exact) or percent
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const toggle = (id) =>
    setSelected((sel) => (sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]));

  const setValue = (id, v) => setValues((prev) => ({ ...prev, [id]: v }));

  // Live hint so the user can see how much is still unassigned
  const total = rupeesToPaise(amount);
  const assigned = selected.reduce((sum, id) => sum + (rupeesToPaise(values[id] ?? '') || 0), 0);
  const percentSum = selected.reduce((sum, id) => sum + (Number(values[id]) || 0), 0);

  const submit = async (e) => {
    e.preventDefault();
    setError('');

    if (!total || total < 1) return setError('Enter a valid amount (up to 2 decimals)');
    if (selected.length === 0) return setError('Select at least one person');

    let participants;
    if (splitType === 'equal') {
      participants = selected;
    } else if (splitType === 'exact') {
      participants = [];
      for (const id of selected) {
        const p = rupeesToPaise(values[id] ?? '');
        if (p === null) return setError('Enter a valid amount for every selected person');
        participants.push({ user: id, amount: p });
      }
    } else {
      participants = [];
      for (const id of selected) {
        const pct = Number(values[id]);
        if (values[id] === undefined || values[id] === '' || !Number.isFinite(pct) || pct < 0) {
          return setError('Enter a valid percentage for every selected person');
        }
        participants.push({ user: id, percentage: pct });
      }
    }

    setBusy(true);
    try {
      await api.post(`/groups/${groupId}/expenses`, {
        description,
        amount: total,
        paidBy,
        splitType,
        participants,
      });
      onCreated();
    } catch (err) {
      setError(errorMessage(err)); // the server re-validates everything
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card">
      <input placeholder="Description (e.g. Dinner)" value={description} onChange={(e) => setDescription(e.target.value)} required />
      <input placeholder="Amount in rupees (e.g. 900 or 450.50)" value={amount} onChange={(e) => setAmount(e.target.value)} required />

      <label className="muted">Paid by</label>
      <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
        {members.map((m) => (
          <option key={m._id} value={m._id}>{m.name}</option>
        ))}
      </select>

      <label className="muted">Split</label>
      <select value={splitType} onChange={(e) => setSplitType(e.target.value)}>
        <option value="equal">Equally</option>
        <option value="exact">By exact amounts</option>
        <option value="percentage">By percentage</option>
      </select>

      {members.map((m) => (
        <div key={m._id} className="row">
          <label>
            <input type="checkbox" checked={selected.includes(m._id)} onChange={() => toggle(m._id)} /> {m.name}
          </label>
          {splitType !== 'equal' && selected.includes(m._id) && (
            <input
              style={{ width: 120 }}
              placeholder={splitType === 'exact' ? '₹' : '%'}
              value={values[m._id] ?? ''}
              onChange={(e) => setValue(m._id, e.target.value)}
            />
          )}
        </div>
      ))}

      {splitType === 'exact' && total && (
        <p className="muted">Assigned {formatPaise(assigned)} of {formatPaise(total)}</p>
      )}
      {splitType === 'percentage' && <p className="muted">Total: {percentSum}% of 100%</p>}

      {error && <p className="error">{error}</p>}
      <button type="submit" disabled={busy}>{busy ? 'Saving...' : 'Add expense'}</button>
    </form>
  );
}
import { useState } from "react";
import { Award, X } from "lucide-react";
import { apiRequest } from "../api";

export default function ReadingGoalWidget({ year, completed, goal, onUpdated }) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(goal || 12);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const percentage = goal > 0 ? Math.min(100, Math.round((completed / goal) * 100)) : 0;

  async function saveGoal(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const { user } = await apiRequest("/auth/goal", {
        method: "PUT",
        body: JSON.stringify({ year, targetBooks: Number(target) }),
      });
      onUpdated(user);
      setOpen(false);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="goal-card" aria-label={`${year} reading challenge`}>
        <div className="goal-main">
          <div className="goal-title"><Award size={15} /> Your {year} reading challenge</div>
          <div className="goal-count"><strong>{completed} of {goal}</strong> <span>books read in {year}</span></div>
          <div className="goal-bar-track"><div className="goal-bar" style={{ width: `${percentage}%` }} /></div>
          <p className="goal-caption">{completed >= goal ? "Goal reached — what a year of reading!" : `${Math.max(goal - completed, 0)} ${goal - completed === 1 ? "book" : "books"} to your annual goal`}</p>
        </div>
        <div className="goal-side">
          <span className="goal-percent">{percentage}%</span>
          <button className="goal-edit" onClick={() => { setTarget(goal || 12); setOpen(true); }}>Edit goal</button>
        </div>
      </section>
      {open && (
        <div className="overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
          <section className="modal modal-small" role="dialog" aria-modal="true" aria-labelledby="goal-title">
            <header className="modal-header">
              <div><span className="eyebrow">{year} challenge</span><h2 id="goal-title">Set your reading goal</h2></div>
              <button className="icon-button" aria-label="Close" onClick={() => setOpen(false)}><X size={18} /></button>
            </header>
            <form className="goal-form" onSubmit={saveGoal}>
              {error && <div className="form-error" role="alert">{error}</div>}
              <div className="form-field">
                <label htmlFor="goal-target">Books to read this year</label>
                <input id="goal-target" type="number" min="1" max="500" required value={target} onChange={(event) => setTarget(event.target.value)} />
              </div>
              <button className="button button-primary" disabled={busy}>{busy ? "Saving…" : "Save reading goal"}</button>
            </form>
          </section>
        </div>
      )}
    </>
  );
}

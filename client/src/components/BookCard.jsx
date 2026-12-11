import { useState } from "react";
import { BookOpen, Plus } from "lucide-react";

const LABELS = {
  "want-to-read": "Want to read",
  "currently-reading": "Currently reading",
  finished: "Finished",
};

function Cover({ book }) {
  const [failed, setFailed] = useState(false);
  if (!book.coverImage || failed) return <div className="cover-placeholder"><BookOpen size={24} /><span>{book.title}</span></div>;
  return <img className="book-cover" src={book.coverImage} alt={`Cover of ${book.title}`} onError={() => setFailed(true)} />;
}

export default function BookCard({ book, onOpen, onShelfChange, onProgress }) {
  const progress = book.totalPages > 0 ? Math.min(100, Math.round((book.currentPage / book.totalPages) * 100)) : 0;
  return (
    <article className="book-card">
      <div className="book-cover-wrap" onClick={() => onOpen(book)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") onOpen(book); }} aria-label={`View ${book.title}`}>
        <Cover book={book} />
        <span className="shelf-badge">{LABELS[book.shelf]}</span>
      </div>
      <div className="card-body">
        <h3 className="book-title" onClick={() => onOpen(book)}>{book.title}</h3>
        <p className="book-author">{book.authors?.join(", ") || "Unknown Author"}</p>
        <div className="card-controls">
          <select className="card-select" aria-label={`Move ${book.title} to shelf`} value={book.shelf} onChange={(event) => onShelfChange(book, event.target.value)}>
            {Object.entries(LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button className="text-button" onClick={() => onOpen(book)}>Details</button>
        </div>
        {book.shelf === "currently-reading" && (
          <div className="progress-wrap">
            <div className="progress-label"><span>{book.currentPage} / {book.totalPages || "—"} pages</span><span>{progress}%</span></div>
            <div className="progress-track"><div className="progress-fill" style={{ width: `${progress}%` }} /></div>
            {book.totalPages > 0 && <div className="quick-progress"><span className="muted" style={{ fontSize: 9 }}>Keep your momentum</span><button className="text-button" onClick={() => onProgress(book, Math.min(book.currentPage + 10, book.totalPages))}><Plus size={12} /> 10 pages</button></div>}
          </div>
        )}
      </div>
    </article>
  );
}

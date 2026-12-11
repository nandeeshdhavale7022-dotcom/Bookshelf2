import { useEffect, useState } from "react";
import { BookOpen, Star, Trash2, X } from "lucide-react";
import BookReaderModal from "./BookReaderModal";

function Cover({ src, title }) {
  const [failed, setFailed] = useState(!src);
  if (failed) return <div className="detail-cover cover-placeholder"><BookOpen size={24} /><span>{title}</span></div>;
  return <img className="detail-cover" src={src} alt={`Cover of ${title}`} onError={() => setFailed(true)} />;
}

export default function BookDetailModal({ book, onClose, onSave, onDelete, onProgress }) {
  const [form, setForm] = useState({ currentPage: book.currentPage, totalPages: book.totalPages, rating: book.rating || 0, review: book.review || "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [readerOpen, setReaderOpen] = useState(false);
  const [readerMinimized, setReaderMinimized] = useState(false);

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === "Escape" && !readerOpen) onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, readerOpen]);

  async function save(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await onSave({
        currentPage: Number(form.currentPage),
        totalPages: Number(form.totalPages),
        rating: Number(form.rating),
        review: form.review,
      });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Remove "${book.title}" from your bookshelf?`)) return;
    setBusy(true);
    try {
      await onDelete(book);
    } catch (requestError) {
      setError(requestError.message);
      setBusy(false);
    }
  }

  async function saveReadingProgress(changes) {
    const updatedBook = await onProgress(changes);
    setForm((previous) => ({
      ...previous,
      currentPage: updatedBook.currentPage,
      totalPages: updatedBook.totalPages,
    }));
    return updatedBook;
  }

  return (
    <div className={`overlay${readerMinimized ? " reader-parent-minimized" : ""}`} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal modal-small" role="dialog" aria-modal="true" aria-hidden={readerMinimized} aria-labelledby="book-detail-title">
        <header className="modal-header">
          <div><span className="eyebrow">Your book</span><p style={{ marginTop: 4 }}>Edit reading details</p></div>
          <button className="icon-button" aria-label="Close details" onClick={onClose}><X size={18} /></button>
        </header>
        <form className="modal-body" onSubmit={save}>
          <div className="detail-layout">
            <Cover src={book.coverImage} title={book.title} />
            <div className="detail-info">
              <h2 id="book-detail-title">{book.title}</h2>
              <p className="detail-author">{book.authors?.join(", ") || "Unknown Author"}</p>
              <div className="detail-meta"><span>{book.totalPages ? `${book.totalPages} pages` : "Page count unknown"}</span><span>{book.shelf.replaceAll("-", " ")}</span></div>
              {book.freeReadUrl && (book.externalId.startsWith("gutenberg:") || book.externalId.startsWith("wikisource:commons:")
                ? <button className="button button-secondary" type="button" onClick={() => setReaderOpen(true)}>Read in this app</button>
                : <a className="button button-secondary" href={book.freeReadUrl} target="_blank" rel="noopener noreferrer">{book.externalId.startsWith("overdrive:") ? "Find at your library" : "Read free online"}</a>)}
              <div className="form-field" style={{ marginBottom: 0 }}>
                <label>Your rating</label>
                <div className="stars" role="radiogroup" aria-label="Book rating">
                  {[1, 2, 3, 4, 5].map((rating) => (
                    <button className={`star-button ${form.rating >= rating ? "selected" : ""}`} type="button" key={rating} aria-label={`${rating} stars`} aria-pressed={form.rating === rating} onClick={() => setForm({ ...form, rating })}>
                      <Star size={20} fill={form.rating >= rating ? "currentColor" : "none"} />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="detail-form-grid" style={{ marginTop: 20 }}>
            <div className="form-field"><label htmlFor="current-page">Current page</label><input id="current-page" type="number" min="0" value={form.currentPage} onChange={(event) => setForm({ ...form, currentPage: event.target.value })} /></div>
            <div className="form-field"><label htmlFor="total-pages">Total pages</label><input id="total-pages" type="number" min="0" value={form.totalPages} onChange={(event) => setForm({ ...form, totalPages: event.target.value })} /></div>
          </div>
          <div className="form-field"><label htmlFor="book-review">A note about this book</label><textarea id="book-review" rows="3" maxLength="1000" placeholder="What stayed with you?" value={form.review} onChange={(event) => setForm({ ...form, review: event.target.value })} /></div>
          {error && <div className="form-error" role="alert">{error}</div>}
          <div className="detail-actions">
            <button type="button" className="danger-button" disabled={busy} onClick={remove}><Trash2 size={13} style={{ verticalAlign: "middle", marginRight: 4 }} />Remove book</button>
            <button className="button button-primary" disabled={busy}>{busy ? "Saving…" : "Save details"}</button>
          </div>
        </form>
      </section>
      {readerOpen && <BookReaderModal book={book} onClose={() => setReaderOpen(false)} onProgress={saveReadingProgress} onMinimizedChange={setReaderMinimized} />}
    </div>
  );
}

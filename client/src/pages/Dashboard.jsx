import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, BookPlus, BookMarked, LogOut, Search, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { apiRequest } from "../api";
import { useAuth } from "../context/useAuth";
import BookCard from "../components/BookCard";
import BookDetailModal from "../components/BookDetailModal";
import ReadingGoalWidget from "../components/ReadingGoalWidget";
import SearchModal from "../components/SearchModal";

const TABS = [
  { id: "all", label: "All books" },
  { id: "currently-reading", label: "Currently reading" },
  { id: "want-to-read", label: "Want to read" },
  { id: "finished", label: "Finished" },
];

export default function Dashboard() {
  const { user, updateUser, logout } = useAuth();
  const [books, setBooks] = useState([]);
  const [activeTab, setActiveTab] = useState("all");
  const [sort, setSort] = useState("newest");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedBook, setSelectedBook] = useState(null);
  const [toast, setToast] = useState("");
  const year = new Date().getFullYear();

  useEffect(() => {
    apiRequest("/books")
      .then(({ books: savedBooks }) => setBooks(savedBooks))
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, []);

  const notify = useCallback((message) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2800);
  }, []);

  const updateBook = useCallback(async (book, changes) => {
    const { book: updatedBook } = await apiRequest(`/books/${book._id}`, {
      method: "PATCH",
      body: JSON.stringify(changes),
    });
    setBooks((previous) => previous.map((entry) => entry._id === updatedBook._id ? updatedBook : entry));
    setSelectedBook((previous) => previous?._id === updatedBook._id ? updatedBook : previous);
    return updatedBook;
  }, []);

  async function changeShelf(book, shelf) {
    try {
      const updated = await updateBook(book, { shelf });
      notify(`${updated.title} moved to ${shelf.replaceAll("-", " ")}.`);
    } catch (requestError) {
      notify(requestError.message);
    }
  }

  async function updateProgress(book, currentPage) {
    try {
      const updated = await updateBook(book, { currentPage });
      notify(updated.shelf === "finished" ? `${updated.title} finished — congratulations!` : "Reading progress saved.");
    } catch (requestError) {
      notify(requestError.message);
    }
  }

  async function saveDetails(changes) {
    if (!selectedBook) return;
    await updateBook(selectedBook, changes);
    setSelectedBook(null);
    notify("Book details saved.");
  }

  async function deleteBook(book) {
    await apiRequest(`/books/${book._id}`, { method: "DELETE" });
    setBooks((previous) => previous.filter((entry) => entry._id !== book._id));
    setSelectedBook(null);
    notify("Book removed from your shelf.");
  }

  const counts = useMemo(() => Object.fromEntries(
    TABS.map((tab) => [tab.id, tab.id === "all" ? books.length : books.filter((book) => book.shelf === tab.id).length]),
  ), [books]);
  const filteredBooks = useMemo(() => {
    const visible = activeTab === "all" ? books : books.filter((book) => book.shelf === activeTab);
    return [...visible].sort((a, b) => sort === "oldest" ? new Date(a.dateAdded) - new Date(b.dateAdded) : new Date(b.dateAdded) - new Date(a.dateAdded));
  }, [books, activeTab, sort]);
  const completedThisYear = books.filter((book) => book.shelf === "finished" && book.dateFinished && new Date(book.dateFinished).getFullYear() === year).length;
  const goal = user.readingGoals?.find((readingGoal) => readingGoal.year === year)?.targetBooks || 12;
  const pagesRead = books.reduce((total, book) => total + Math.max(0, book.currentPage || 0), 0);
  const finishedCount = counts.finished || 0;
  const readingCount = counts["currently-reading"] || 0;

  return (
    <div className="page-shell">
      <header className="topbar">
        <a className="brand" href="/">
          <span className="brand-mark"><BookOpen size={19} /></span>
          <span>Between Pages</span>
        </a>
        <nav className="topbar-nav" aria-label="Main navigation">
          <Link className="topbar-nav-link" to="/discover" aria-label="Explore free books"><Sparkles size={14} /> Explore</Link>
        </nav>
        <div className="topbar-right">
          <span className="topbar-username">Hello, {user.name.split(" ")[0]}</span>
          <span className="avatar" aria-hidden="true">{user.name.trim().charAt(0).toUpperCase()}</span>
          <button className="button button-quiet" onClick={logout} aria-label="Log out"><LogOut size={16} /><span className="topbar-username">Log out</span></button>
        </div>
      </header>

      <main className="main-content">
        <section className="welcome-row">
          <div>
            <span className="eyebrow">Your personal library</span>
            <h1>Good to see you, {user.name.split(" ")[0]}.</h1>
            <p>A quiet place for everything you’re reading, and everything you will.</p>
          </div>
          <Link className="button button-primary" to="/discover"><BookPlus size={16} /> Explore free books</Link>
        </section>

        <ReadingGoalWidget year={year} completed={completedThisYear} goal={goal} onUpdated={updateUser} />

        <section className="stats-row" aria-label="Reading statistics">
          <div className="stat-item"><span className="stat-icon"><BookMarked size={17} /></span><div><span className="stat-value">{finishedCount}</span><span className="stat-label">Books finished</span></div></div>
          <div className="stat-item"><span className="stat-icon"><BookOpen size={17} /></span><div><span className="stat-value">{pagesRead.toLocaleString()}</span><span className="stat-label">Pages read</span></div></div>
          <div className="stat-item"><span className="stat-icon"><Sparkles size={17} /></span><div><span className="stat-value">{readingCount}</span><span className="stat-label">Currently reading</span></div></div>
        </section>

        <section aria-labelledby="shelf-heading">
          <div className="shelf-heading">
            <div><h2 id="shelf-heading">Your bookshelf</h2><p>Every story has a place here.</p></div>
            <div className="shelf-tools">
              <select className="filter-select" aria-label="Sort books" value={sort} onChange={(event) => setSort(event.target.value)}>
                <option value="newest">Recently added</option>
                <option value="oldest">Oldest added</option>
              </select>
              <button className="button button-secondary" onClick={() => setSearchOpen(true)}><Search size={15} /> Search books</button>
            </div>
          </div>

          <nav className="tabs" aria-label="Filter bookshelf">
            {TABS.map((tab) => <button key={tab.id} className={`tab ${activeTab === tab.id ? "active" : ""}`} onClick={() => setActiveTab(tab.id)}>{tab.label}<span className="tab-count">{counts[tab.id] || 0}</span></button>)}
          </nav>

          {error && <div className="form-error" role="alert">{error}</div>}
          {loading ? <div className="empty-state">Loading your bookshelf…</div> : filteredBooks.length === 0 ? (
            <div className="empty-state">
              <span className="empty-state-icon"><BookOpen size={22} /></span>
              <h3>{activeTab === "all" ? "Your next favorite is out there." : "Nothing on this shelf just yet."}</h3>
              <p>{activeTab === "all" ? "Search thousands of books and start building your personal library." : "Move a book here from another shelf, or discover something new."}</p>
              <Link className="button button-primary" to="/discover"><BookPlus size={15} /> Find a book</Link>
            </div>
          ) : (
            <div className="book-grid">
              {filteredBooks.map((book) => <BookCard key={book._id} book={book} onOpen={setSelectedBook} onShelfChange={changeShelf} onProgress={updateProgress} />)}
            </div>
          )}
        </section>
      </main>
      {searchOpen && <SearchModal books={books} onClose={() => setSearchOpen(false)} onAdded={(book) => { setBooks((previous) => [book, ...previous]); notify("Added to your bookshelf."); }} />}
      {selectedBook && <BookDetailModal book={selectedBook} onClose={() => setSelectedBook(null)} onSave={saveDetails} onDelete={deleteBook} onProgress={(changes) => updateBook(selectedBook, changes)} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

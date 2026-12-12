import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Check, LogOut, Search, Shuffle, Sparkles } from "lucide-react";
import { apiRequest } from "../api";
import { useAuth } from "../context/useAuth";
import SearchModal from "../components/SearchModal";
import FREE_BOOKS, { externalBookIdFor } from "../data/freeBooks";

const CATEGORIES = ["All stories", "Romance", "Mystery", "Adventure", "Gothic", "Fantasy", "Science Fiction", "Historical Fiction", "Literary Fiction", "Comedy", "Classic Fiction", "Drama", "Business", "Nonfiction", "Classics", "English", "Kannada"];

function DiscoverBookCard({ item, savedBook, adding, pending, onAdd, featured = false }) {
  const [coverFailed, setCoverFailed] = useState(false);
  const info = item.volumeInfo;
  const cover = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail;

  return (
    <article className={`discover-book-card${featured ? " discover-featured-card" : ""}`}>
      <div className="discover-cover-wrap">
        {cover && !coverFailed
          ? <img className="discover-cover" src={cover} alt={`Cover of ${info.title}`} onError={() => setCoverFailed(true)} />
          : <div className="discover-cover cover-placeholder"><BookOpen size={22} /><span>{info.title}</span></div>}
        <span className="discover-free-label">{item.accessType === "library-borrow" ? "Library eBook" : "Free to read"}</span>
      </div>
      <div className="discover-book-copy">
        <div className="discover-book-genres">
          {item.genres?.map((genre) => <span key={genre}>{genre}</span>)}
          {info.language && <span key={info.language}>{info.language}</span>}
        </div>
        <h3>{info.title}</h3>
        <p className="discover-book-author">{info.authors.join(", ")}</p>
        <p className="discover-book-description">{info.description}</p>
        {savedBook
          ? <Link className="discover-saved-link" to="/"><Check size={14} /> On your {savedBook.shelf.replaceAll("-", " ")} shelf</Link>
          : <button className="button button-primary discover-add-button" disabled={pending} onClick={() => onAdd(item)}>
            {adding ? "Adding…" : "Add to Want to read"}
          </button>}
      </div>
    </article>
  );
}

export default function Discover() {
  const { user, logout } = useAuth();
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All stories");
  const [query, setQuery] = useState("");
  const [featuredBook, setFeaturedBook] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    apiRequest("/books")
      .then(({ books: savedBooks }) => setBooks(savedBooks))
      .catch((requestError) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, []);

  const visibleBooks = useMemo(() => {
    const searchTerm = query.trim().toLocaleLowerCase();
    return FREE_BOOKS.filter((book) => {
      const matchesCategory = selectedCategory === "All stories"
        || book.genres.includes(selectedCategory)
        || book.volumeInfo.language === selectedCategory;
      const searchableText = [
        book.volumeInfo.title,
        ...book.volumeInfo.authors,
        book.volumeInfo.description,
        book.volumeInfo.language,
        ...book.genres,
      ].join(" ").toLocaleLowerCase();
      return matchesCategory && (!searchTerm || searchableText.includes(searchTerm));
    });
  }, [query, selectedCategory]);

  function chooseCategory(category) {
    setSelectedCategory(category);
    setFeaturedBook(null);
  }

  function pickForMe() {
    const choices = visibleBooks.filter((book) => book.id !== featuredBook?.id);
    const pool = choices.length ? choices : visibleBooks;
    setFeaturedBook(pool[Math.floor(Math.random() * pool.length)] || null);
  }

  async function addBook(item) {
    setAdding(item.id);
    setError("");
    try {
      const info = item.volumeInfo;
      const { book } = await apiRequest("/books", {
        method: "POST",
        body: JSON.stringify({
          externalId: externalBookIdFor(item),
          title: info.title,
          authors: info.authors,
          coverImage: info.imageLinks?.thumbnail || "",
          description: info.description || "",
          totalPages: info.pageCount || 0,
          freeReadUrl: item.freeReadUrl || item.accessUrl,
          shelf: "want-to-read",
        }),
      });
      setBooks((previous) => [book, ...previous]);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setAdding("");
    }
  }

  return (
    <div className="page-shell">
      <header className="topbar">
        <Link className="brand" to="/">
          <span className="brand-mark"><BookOpen size={19} /></span>
          <span>Between Pages</span>
        </Link>
        <nav className="topbar-nav" aria-label="Main navigation">
          <Link className="topbar-nav-link" to="/" aria-label="Go to your bookshelf"><BookOpen size={14} /> My bookshelf</Link>
        </nav>
        <div className="topbar-right">
          <span className="topbar-username">Hello, {user.name.split(" ")[0]}</span>
          <span className="avatar" aria-hidden="true">{user.name.trim().charAt(0).toUpperCase()}</span>
          <button className="button button-quiet" onClick={logout} aria-label="Log out"><LogOut size={16} /><span className="topbar-username">Log out</span></button>
        </div>
      </header>

      <main className="main-content discover-content">
        <section className="discover-hero" aria-labelledby="discover-heading">
          <span className="eyebrow"><Sparkles size={13} /> A little help finding your next read</span>
          <div className="discover-hero-row">
            <div>
              <h1 id="discover-heading">Not sure what to read?</h1>
              <p>Browse verified free full-text books and library eBooks in English and Kannada by the kind of story you’re in the mood for.</p>
            </div>
            <button className="button button-primary" onClick={pickForMe}><Shuffle size={16} /> Surprise me</button>
          </div>
          <div className="discover-categories" aria-label="Choose a story category">
            {CATEGORIES.map((category) => <button
              key={category}
              className={`discover-category${selectedCategory === category ? " active" : ""}`}
              aria-pressed={selectedCategory === category}
              onClick={() => chooseCategory(category)}
            >{category}</button>)}
          </div>
        </section>

        {featuredBook && (
          <section className="discover-surprise" aria-live="polite" aria-label="Your surprise recommendation">
            <div className="discover-surprise-heading"><span className="eyebrow">Your surprise pick</span><button className="text-button" onClick={pickForMe}><Shuffle size={13} /> Pick another</button></div>
            <DiscoverBookCard
              item={featuredBook}
              savedBook={books.find((book) => book.externalId === externalBookIdFor(featuredBook))}
              adding={adding === featuredBook.id}
              pending={Boolean(adding)}
              onAdd={addBook}
              featured
            />
          </section>
        )}

        <section className="discover-collection" aria-labelledby="collection-heading">
          <div className="discover-section-heading">
            <div><h2 id="collection-heading">{selectedCategory === "All stories" ? "A few good places to begin" : `${selectedCategory} books`}</h2><p>{visibleBooks.length} books, including free full-text and library-borrow titles</p></div>
            <div className="discover-search-tools">
              <label className="discover-inline-search">
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search book recommendations"
                  placeholder="Search title, author, genre…"
                  value={query}
                  onChange={(event) => { setQuery(event.target.value); setFeaturedBook(null); }}
                />
              </label>
              <button className="button button-secondary" onClick={() => setSearchOpen(true)}>Search all free books</button>
            </div>
          </div>
          {error && <div className="form-error" role="alert">{error}</div>}
          {loading && <p className="discover-loading">Checking your bookshelf…</p>}
          {visibleBooks.length > 0 ? <div className="discover-book-grid">
            {visibleBooks.map((item) => (
              <DiscoverBookCard
                key={item.id}
                item={item}
                savedBook={books.find((book) => book.externalId === externalBookIdFor(item))}
                adding={adding === item.id}
                pending={Boolean(adding)}
                onAdd={addBook}
              />
            ))}
          </div> : <div className="discover-no-results"><p>No books match that search.</p><button className="text-button" onClick={() => setQuery("")}>Clear search</button></div>}
          <p className="discover-source-note">English full-text books link to Project Gutenberg. Rework is listed for library lending through OverDrive/Libby; availability depends on your library. Kavirajamarga is a 515-page scan credited to the Government of Karnataka and Wikimedia Commons under CC BY-SA 3.0.</p>
        </section>
      </main>

      {searchOpen && <SearchModal books={books} onClose={() => setSearchOpen(false)} onAdded={(book) => setBooks((previous) => [book, ...previous])} />}
    </div>
  );
}

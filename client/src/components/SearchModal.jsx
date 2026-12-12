import { useEffect, useState } from "react";
import { BookOpen, Check, LoaderCircle, Search, X } from "lucide-react";
import { apiRequest } from "../api";
import FREE_BOOKS, { externalBookIdFor } from "../data/freeBooks";

const SHELVES = [
  { value: "want-to-read", label: "Want to read" },
  { value: "currently-reading", label: "Currently reading" },
  { value: "finished", label: "Finished" },
];
function coverFor(book) {
  const image = book.volumeInfo?.imageLinks?.thumbnail || book.volumeInfo?.imageLinks?.smallThumbnail;
  return image?.replace("http://", "https://");
}

function SearchCover({ book }) {
  const [failed, setFailed] = useState(false);
  const image = coverFor(book);
  if (!image || failed) return <div className="search-cover cover-placeholder"><BookOpen size={18} /><span>{book.volumeInfo.title}</span></div>;
  return <img className="search-cover" src={image} alt={`Cover of ${book.volumeInfo.title}`} onError={() => setFailed(true)} />;
}

function readerUrlFor(book) {
  if (book.source === "gutenberg" || book.source === "wikisource") return book.freeReadUrl;
  if (book.source === "overdrive") return book.accessUrl;
  const readerUrl = book.accessInfo?.webReaderLink;
  if (!readerUrl) return "";
  try {
    const url = new URL(readerUrl);
    return ["http:", "https:"].includes(url.protocol)
      && url.hostname === "books.google.com"
      && !url.port
      && url.pathname === "/books"
      && url.searchParams.has("id")
      ? `https://books.google.com${url.pathname}${url.search}`
      : "";
  } catch {
    return "";
  }
}

function isFreeFullTextBook(book) {
  const info = book.volumeInfo || {};
  return Boolean(
    book.id
    && info.title?.trim()
    && Array.isArray(info.authors)
    && info.authors.some((author) => typeof author === "string" && author.trim())
    && book.saleInfo?.saleability === "FREE"
    && book.accessInfo?.viewability === "ALL_PAGES"
    && readerUrlFor(book),
  );
}

function gutenbergSearchBook(book) {
  const id = String(book.id);
  const htmlTextUrl = book.formats?.["text/html"];
  const authors = Array.isArray(book.authors)
    ? book.authors.map((author) => author.name).filter((name) => typeof name === "string" && name.trim())
    : [];
  if (
    !/^\d+$/.test(id)
    || book.copyright !== false
    || book.media_type !== "Text"
    || !book.languages?.includes("en")
    || !authors.length
  ) return null;
  try {
    const url = new URL(htmlTextUrl);
    if (url.protocol !== "https:" || url.hostname !== "www.gutenberg.org" || url.pathname !== `/ebooks/${id}.html.images`) {
      return null;
    }
  } catch {
    return null;
  }
  return {
    id,
    source: "gutenberg",
    freeReadUrl: `https://www.gutenberg.org/ebooks/${id}`,
    genres: Array.isArray(book.subjects) ? book.subjects.slice(0, 5) : [],
    volumeInfo: {
      title: book.title,
      authors,
      description: Array.isArray(book.summaries) ? book.summaries[0] || "" : "",
      language: "English",
      imageLinks: {
        thumbnail: `https://www.gutenberg.org/cache/epub/${id}/pg${id}.cover.medium.jpg`,
      },
    },
  };
}

export default function SearchModal({ books, onClose, onAdded }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(FREE_BOOKS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [adding, setAdding] = useState("");

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return undefined;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      setNotice("");
      const searchTerm = trimmed.toLocaleLowerCase();
      const catalogMatches = FREE_BOOKS.filter((book) => [
        book.volumeInfo.title,
        ...book.volumeInfo.authors,
        book.volumeInfo.description,
        ...book.genres,
      ].join(" ").toLocaleLowerCase().includes(searchTerm));
      setResults(catalogMatches);
      try {
        const { gutenberg = [], google = [], unavailableSources = [] } = await apiRequest(
          `/books/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        const onlineMatches = [
          ...gutenberg.map(gutenbergSearchBook).filter(Boolean),
          ...google.filter(isFreeFullTextBook),
        ];
        const catalogIds = new Set(catalogMatches.map(externalBookIdFor));
        const seenIds = new Set(catalogIds);
        const fullTextMatches = onlineMatches.filter((book) => {
          const id = externalBookIdFor(book);
          if (seenIds.has(id)) return false;
          seenIds.add(id);
          return true;
        });
        setResults([...catalogMatches, ...fullTextMatches]);
        if (unavailableSources.length) {
          const message = unavailableSources.join(" ");
          if (catalogMatches.length || fullTextMatches.length) {
            setNotice(`${message} Showing results from the catalogs that are available.`);
          } else {
            setError(message);
          }
        }
      } catch (requestError) {
        if (requestError.name !== "AbortError") {
          if (catalogMatches.length) {
            setNotice(`${requestError.message} Showing ${catalogMatches.length} matching title${catalogMatches.length === 1 ? "" : "s"} from the curated collection.`);
          } else {
            setError(requestError.message);
          }
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 350);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [query]);

  async function addBook(item, shelf) {
    const info = item.volumeInfo || {};
    const externalId = externalBookIdFor(item);
    setAdding(`${externalId}:${shelf}`);
    setError("");
    setNotice("");
    try {
      const { book } = await apiRequest("/books", {
        method: "POST",
        body: JSON.stringify({
          externalId,
          title: info.title,
          authors: info.authors.filter((author) => typeof author === "string" && author.trim()),
          coverImage: coverFor(item) || "",
          description: info.description || "",
          totalPages: info.pageCount || 0,
          freeReadUrl: readerUrlFor(item),
          shelf,
        }),
      });
      onAdded(book);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setAdding("");
    }
  }

  return (
    <div className="overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="search-title">
        <header className="modal-header">
          <div><span className="eyebrow">Discover free books</span><h2 id="search-title">Search the book world</h2><p>{query.trim().length === 0 ? `${FREE_BOOKS.length} verified books · free full-text and library-borrow titles` : "Verified full-text titles from Project Gutenberg and Google Books, plus curated library listings"}</p></div>
          <button className="icon-button" aria-label="Close search" onClick={onClose}><X size={18} /></button>
        </header>
        <div className="modal-body">
          <div className="search-input-wrap"><Search size={17} /><input className="search-input" autoFocus placeholder="Try a title, author, or ISBN…" value={query} onChange={(event) => { const value = event.target.value; setQuery(value); setError(""); setNotice(""); setResults(value.trim() ? [] : FREE_BOOKS); setLoading(false); }} /></div>
          {notice && <p className="search-result-meta" role="status">{notice}</p>}
          {error && <div className="form-error" role="alert">{error}</div>}
          {loading && <div className="search-message"><LoaderCircle size={18} className="spin" /> Searching free ebooks…</div>}
          {!loading && query.trim().length === 1 && <div className="search-message">Enter one more character to search by title or author.</div>}
          {!loading && query.trim().length >= 2 && results.length === 0 && !error && <div className="search-message">No free full-text books or curated library listings found. Try a different title or author.</div>}
          <div className="search-results">
            {results.map((item) => {
              const info = item.volumeInfo || {};
              const externalId = externalBookIdFor(item);
              const existing = books.some((book) => book.externalId === externalId);
              return (
                <article className="search-result" key={externalId}>
                  <SearchCover book={item} />
                  <div>
                    <h3>{info.title}</h3>
                    <p>{info.authors.filter((author) => typeof author === "string" && author.trim()).join(", ")}</p>
                    <p className="search-result-meta">{item.accessType === "library-borrow" ? "Library eBook · availability depends on your library" : `${info.pageCount ? `${info.pageCount} pages · ` : ""}${info.publishedDate || "Publication date unavailable"}`}</p>
                  </div>
                  <div className="result-actions">
                    {existing ? <span className="already-badge"><Check size={11} /> On your shelf</span> : SHELVES.map((shelf) => (
                      <button key={shelf.value} className="mini-add" disabled={Boolean(adding)} onClick={() => addBook(item, shelf.value)} aria-label={`Add ${info.title || "book"} to ${shelf.label}`}>
                        {adding === `${externalId}:${shelf.value}` ? "Adding…" : shelf.label}
                      </button>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}

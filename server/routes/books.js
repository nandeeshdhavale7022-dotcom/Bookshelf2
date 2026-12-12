import { Router } from "express";
import Book from "../models/Book.js";
import requireAuth from "../middleware/auth.js";

const router = Router();
const SHELVES = ["want-to-read", "currently-reading", "finished"];
const PLACEHOLDER_COVER = "https://placehold.co/240x340/f0eee4/65704f?text=Book";
const KAVIRAJAMARGA_ID = "45419423";
const KAVIRAJAMARGA_FILE = "ಕವಿರಾಜ_ಮಾರ್ಗಂ.pdf";
const REWORK_OVERDRIVE_ID = "318527";

function isFreeBookReaderUrl(externalId, value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.port) return false;
    if (externalId.startsWith("gutenberg:")) {
      const bookId = externalId.slice("gutenberg:".length);
      return /^\d+$/.test(bookId)
        && ["gutenberg.org", "www.gutenberg.org"].includes(url.hostname)
        && url.pathname.split("/").some((part) => part === bookId || part.startsWith(`${bookId}.`));
    }
    if (externalId === `wikisource:commons:${KAVIRAJAMARGA_ID}`) {
      return url.hostname === "kn.wikisource.org"
        && decodeURIComponent(url.pathname) === `/wiki/ಚಿತ್ರ:${KAVIRAJAMARGA_FILE}`
        && !url.search
        && !url.hash;
    }
    if (externalId === `overdrive:${REWORK_OVERDRIVE_ID}`) {
      return url.hostname === "www.overdrive.com"
        && url.pathname === `/media/${REWORK_OVERDRIVE_ID}/rework`
        && !url.search
        && !url.hash;
    }
    return url.hostname === "books.google.com"
      && url.pathname === "/books"
      && url.searchParams.get("id") === externalId;
  } catch {
    return false;
  }
}

function makeKavirajamargaReaderHtml() {
  const fileName = encodeURIComponent(KAVIRAJAMARGA_FILE);
  const pages = Array.from({ length: 515 }, (_, index) => {
    const pageNumber = index + 1;
    const imageUrl = `https://thumb.wikimedia.org/wikipedia/commons/thumb/9/96/${fileName}/page${pageNumber}-500px-${fileName}.jpg`;
    return `<section class="wikisource-scan-page"><img src="${imageUrl}" alt="Kavirajamarga page ${pageNumber}" loading="${pageNumber <= 2 ? "eager" : "lazy"}"></section>`;
  }).join("");
  return `<!doctype html><html lang="kn"><head><meta charset="utf-8"></head><body>${pages}</body></html>`;
}

async function fetchSearchResults(url, provider, resultKey) {
  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  } catch (error) {
    throw new Error(error.name === "TimeoutError"
      ? `${provider} search timed out.`
      : `${provider} search is unavailable right now.`);
  }
  if (!response.ok) {
    throw new Error(response.status === 429
      ? `${provider} search is temporarily rate-limited.`
      : `${provider} search request failed (${response.status}).`);
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(`${provider} returned an invalid search response.`);
  }
  return Array.isArray(data[resultKey]) ? data[resultKey] : [];
}

router.use(requireAuth);

router.get("/search", async (req, res, next) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (query.length < 2 || query.length > 100) {
    return res.status(400).json({ message: "Search queries must be between 2 and 100 characters." });
  }

  const gutenbergUrl = new URL("https://gutendex.com/books/");
  gutenbergUrl.searchParams.set("search", query);
  gutenbergUrl.searchParams.set("languages", "en");
  const googleBooksUrl = new URL("https://www.googleapis.com/books/v1/volumes");
  googleBooksUrl.searchParams.set("q", query);
  googleBooksUrl.searchParams.set("maxResults", "12");
  googleBooksUrl.searchParams.set("printType", "books");
  googleBooksUrl.searchParams.set("filter", "free-ebooks");

  try {
    const [gutenbergResult, googleBooksResult] = await Promise.allSettled([
      fetchSearchResults(gutenbergUrl, "Project Gutenberg", "results"),
      fetchSearchResults(googleBooksUrl, "Google Books", "items"),
    ]);
    const unavailableSources = [gutenbergResult, googleBooksResult]
      .filter((result) => result.status === "rejected")
      .map((result) => result.reason.message);
    if (unavailableSources.length === 2) {
      return res.status(502).json({ message: "Book search providers are unavailable.", unavailableSources });
    }
    return res.json({
      gutenberg: gutenbergResult.status === "fulfilled" ? gutenbergResult.value : [],
      google: googleBooksResult.status === "fulfilled" ? googleBooksResult.value : [],
      unavailableSources,
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/", async (req, res, next) => {
  try {
    const filter = { userId: req.user.id };
    if (req.query.shelf) {
      if (!SHELVES.includes(req.query.shelf)) {
        return res.status(400).json({ message: "Invalid shelf filter." });
      }
      filter.shelf = req.query.shelf;
    }
    const books = await Book.find(filter).sort({ dateAdded: -1 });
    return res.json({ books });
  } catch (error) {
    return next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const {
      externalId, title, authors, coverImage, description, totalPages,
      currentPage, shelf, freeReadUrl,
    } = req.body;
    const validAuthors = Array.isArray(authors)
      ? authors.filter((author) => typeof author === "string" && author.trim())
      : [];
    if (
      typeof externalId !== "string" || !externalId.trim()
      || typeof title !== "string" || !title.trim()
      || !validAuthors.length
      || !isFreeBookReaderUrl(externalId, freeReadUrl)
    ) {
      return res.status(400).json({ message: "Only real books with authors and verified free full-text or authorized library access can be added." });
    }
    if (shelf !== undefined && !SHELVES.includes(shelf)) {
      return res.status(400).json({ message: "Invalid shelf." });
    }
    const pages = totalPages === undefined ? 0 : Number(totalPages);
    const page = currentPage === undefined ? 0 : Number(currentPage);
    if (!Number.isInteger(pages) || pages < 0 || !Number.isInteger(page) || page < 0) {
      return res.status(400).json({ message: "Page counts must be non-negative whole numbers." });
    }
    const initialShelf = shelf || "want-to-read";
    const book = await Book.create({
      userId: req.user.id,
      externalId: externalId.trim(),
      title: title.trim(),
      authors: validAuthors,
      coverImage: typeof coverImage === "string" && coverImage.trim() ? coverImage.trim() : PLACEHOLDER_COVER,
      description: typeof description === "string" ? description : "",
      freeReadUrl,
      totalPages: pages,
      currentPage: initialShelf === "finished" && pages > 0 ? pages : page,
      shelf: initialShelf,
      ...(initialShelf === "finished" ? { dateFinished: new Date() } : {}),
    });
    return res.status(201).json({ book });
  } catch (error) {
    if (error.code === 11000) return res.status(400).json({ message: "This book is already on your shelf." });
    if (error.name === "ValidationError") return res.status(400).json({ message: error.message });
    return next(error);
  }
});

router.get("/:id/reader", async (req, res, next) => {
  let book;
  try {
    book = await Book.findOne({ _id: req.params.id, userId: req.user.id });
  } catch (error) {
    if (error.name === "CastError") return res.status(400).json({ message: "Invalid book ID." });
    return next(error);
  }
  if (!book) return res.status(404).json({ message: "Book not found on your shelf." });

  const wikisourceMatch = /^wikisource:commons:(\d+)$/.exec(book.externalId);
  if (wikisourceMatch) {
    if (wikisourceMatch[1] !== KAVIRAJAMARGA_ID) {
      return res.status(400).json({ message: "This Wikisource edition is not available in the in-app reader." });
    }
    return res.json({
      html: makeKavirajamargaReaderHtml(),
      baseUrl: "https://kn.wikisource.org/wiki/",
      annotations: [],
    });
  }

  const match = /^gutenberg:(\d+)$/.exec(book.externalId);
  if (!match) return res.status(400).json({ message: "In-app reading is available only for Project Gutenberg and supported Wikisource books. Use the book's source link for library titles." });

  let url = new URL(`https://www.gutenberg.org/ebooks/${match[1]}.html.images`);
  for (let redirectCount = 0; redirectCount < 6; redirectCount += 1) {
    let response;
    try {
      response = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(15000),
      });
    } catch (error) {
      console.error("Could not fetch book text from Project Gutenberg:", error.message);
      return res.status(502).json({ message: "The book text could not be loaded. Please try again later." });
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return res.status(502).json({ message: "Project Gutenberg returned an invalid reader link." });
      const nextUrl = new URL(location, url);
      if (nextUrl.protocol !== "https:" || !["gutenberg.org", "www.gutenberg.org"].includes(nextUrl.hostname) || nextUrl.port) {
        return res.status(502).json({ message: "Project Gutenberg returned an unsafe reader link." });
      }
      url = nextUrl;
      continue;
    }

    if (!response.ok || !(response.headers.get("content-type") || "").includes("text/html")) {
      return res.status(502).json({ message: "Project Gutenberg could not provide this book's full text." });
    }
    const contentLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > 5_000_000) {
      return res.status(502).json({ message: "This book is too large to open in the in-app reader." });
    }
    const html = await response.text();
    if (html.length > 5_000_000) {
      return res.status(502).json({ message: "This book is too large to open in the in-app reader." });
    }
    return res.json({ html, baseUrl: url.href, annotations: book.annotations || [] });
  }

  return res.status(502).json({ message: "Project Gutenberg returned too many reader redirects." });
});

router.post("/:id/annotations", async (req, res, next) => {
  try {
    const book = await Book.findOne({ _id: req.params.id, userId: req.user.id });
    if (!book) return res.status(404).json({ message: "Book not found on your shelf." });
    if (!/^gutenberg:\d+$/.test(book.externalId)) {
      return res.status(400).json({ message: "Highlights are only available for books opened in the in-app reader." });
    }

    const {
      text,
      note = "",
      page,
      startOffset,
      endOffset,
    } = req.body;
    const numericPage = Number(page);
    const numericStart = Number(startOffset);
    const numericEnd = Number(endOffset);
    if (typeof text !== "string" || !text.trim() || text.length > 2000) {
      return res.status(400).json({ message: "A selected quote is required and must be 2,000 characters or fewer." });
    }
    if (typeof note !== "string" || note.length > 1000) {
      return res.status(400).json({ message: "A note must be 1,000 characters or fewer." });
    }
    if (
      !Number.isInteger(numericPage) || numericPage < 1
      || !Number.isInteger(numericStart) || numericStart < 0
      || !Number.isInteger(numericEnd) || numericEnd <= numericStart
    ) {
      return res.status(400).json({ message: "The quote position is invalid." });
    }

    book.annotations.push({
      text,
      note,
      page: numericPage,
      startOffset: numericStart,
      endOffset: numericEnd,
    });
    await book.save();
    const annotation = book.annotations[book.annotations.length - 1];
    return res.status(201).json({ annotation, annotations: book.annotations });
  } catch (error) {
    if (error.name === "ValidationError") return res.status(400).json({ message: error.message });
    if (error.name === "CastError") return res.status(400).json({ message: "Invalid book ID." });
    return next(error);
  }
});

router.delete("/:id/annotations/:annotationId", async (req, res, next) => {
  try {
    const book = await Book.findOne({ _id: req.params.id, userId: req.user.id });
    if (!book) return res.status(404).json({ message: "Book not found on your shelf." });
    if (!book.annotations.id(req.params.annotationId)) {
      return res.status(404).json({ message: "Highlight or note not found." });
    }
    book.annotations.pull({ _id: req.params.annotationId });
    await book.save();
    return res.json({ annotations: book.annotations });
  } catch (error) {
    if (error.name === "ValidationError") return res.status(400).json({ message: error.message });
    if (error.name === "CastError") return res.status(400).json({ message: "Invalid book or annotation ID." });
    return next(error);
  }
});

router.patch("/:id", async (req, res, next) => {
  try {
    const book = await Book.findOne({ _id: req.params.id, userId: req.user.id });
    if (!book) return res.status(404).json({ message: "Book not found on your shelf." });
    const { shelf, currentPage, totalPages, rating, review } = req.body;

    if (shelf !== undefined) {
      if (!SHELVES.includes(shelf)) return res.status(400).json({ message: "Invalid shelf." });
      book.shelf = shelf;
    }
    for (const [field, value] of [["currentPage", currentPage], ["totalPages", totalPages]]) {
      if (value !== undefined) {
        const numeric = Number(value);
        if (!Number.isInteger(numeric) || numeric < 0) {
          return res.status(400).json({ message: `${field} must be a non-negative whole number.` });
        }
        book[field] = numeric;
      }
    }
    if (rating !== undefined) {
      const numericRating = Number(rating);
      if (!Number.isFinite(numericRating) || numericRating < 0 || numericRating > 5) {
        return res.status(400).json({ message: "Rating must be between 0 and 5." });
      }
      book.rating = numericRating;
    }
    if (review !== undefined) {
      if (typeof review !== "string" || review.length > 1000) {
        return res.status(400).json({ message: "Review must be 1,000 characters or fewer." });
      }
      book.review = review;
    }

    const explicitlyMovedBack = shelf !== undefined && shelf !== "finished";
    if (book.shelf === "finished" && book.totalPages > 0) {
      book.currentPage = book.totalPages;
    } else if (!explicitlyMovedBack && (currentPage !== undefined || totalPages !== undefined) && book.totalPages > 0 && book.currentPage >= book.totalPages) {
      book.currentPage = book.totalPages;
      book.shelf = "finished";
    }
    if (book.shelf === "finished") {
      if (!book.dateFinished) book.dateFinished = new Date();
    } else {
      book.dateFinished = undefined;
    }

    await book.save();
    return res.json({ book });
  } catch (error) {
    if (error.name === "ValidationError") return res.status(400).json({ message: error.message });
    if (error.name === "CastError") return res.status(400).json({ message: "Invalid book ID." });
    return next(error);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    const book = await Book.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    if (!book) return res.status(404).json({ message: "Book not found on your shelf." });
    return res.json({ message: "Book removed." });
  } catch (error) {
    if (error.name === "CastError") return res.status(400).json({ message: "Invalid book ID." });
    return next(error);
  }
});

export default router;

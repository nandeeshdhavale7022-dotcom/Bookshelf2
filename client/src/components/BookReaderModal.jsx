import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Highlighter, LoaderCircle, Maximize2, Minimize2, Minus, StickyNote, Trash2, X } from "lucide-react";
import { apiRequest } from "../api";

const READER_THEMES = {
  paper: { background: "#fbf7ee", text: "#342f28", link: "#596347", outside: "#e8e3d8" },
  sepia: { background: "#f1e6d0", text: "#423626", link: "#785a32", outside: "#d9cdb7" },
  night: { background: "#252620", text: "#e6e0d4", link: "#c5d19b", outside: "#191a17" },
};

function makeReaderDocument(html, baseUrl) {
  const base = new URL(baseUrl);
  if (base.protocol !== "https:" || !["gutenberg.org", "www.gutenberg.org", "kn.wikisource.org"].includes(base.hostname)) {
    throw new Error("The book reader returned an invalid source.");
  }
  const readerDocument = new DOMParser().parseFromString(html, "text/html");
  const baseElement = readerDocument.createElement("base");
  baseElement.href = base.href;
  readerDocument.head.prepend(baseElement);
  const pages = readerDocument.createElement("main");
  pages.id = "between-pages-reader-pages";
  while (readerDocument.body.firstChild) pages.append(readerDocument.body.firstChild);
  readerDocument.body.append(pages);
  return `<!doctype html>${readerDocument.documentElement.outerHTML}`;
}

function applyReaderAppearance(frame, fontSize, theme) {
  const readerDocument = frame?.contentDocument;
  if (!readerDocument) return;
  let style = readerDocument.getElementById("between-pages-reader-style");
  if (!style) {
    style = readerDocument.createElement("style");
    style.id = "between-pages-reader-style";
    readerDocument.head.append(style);
  }
  const colors = READER_THEMES[theme];
  const highlightColor = theme === "night" ? "#6d633e" : theme === "sepia" ? "#e5c779" : "#f4df86";
  style.textContent = `
    html {
      height: 100%; overflow-x: auto !important; overflow-y: hidden !important;
      scrollbar-width: none !important; -ms-overflow-style: none !important;
      background: ${colors.outside} !important;
    }
    html::-webkit-scrollbar { display: none !important; }
    body {
      box-sizing: border-box !important; width: 100vw !important; height: 100vh !important; max-width: none !important;
      margin: 0 !important; padding: 0 !important; overflow: visible !important;
      background: transparent !important; color: ${colors.text} !important;
      font: ${fontSize}px/1.9 Georgia, "Times New Roman", serif !important;
    }
    #between-pages-reader-pages {
      box-sizing: border-box !important; width: 100vw !important; height: 100vh !important;
      padding: 3rem 0 4rem !important; column-width: 100vw !important; column-gap: 0 !important;
      column-fill: auto !important; background: ${colors.background} !important;
    }
    #between-pages-reader-pages > * { margin-left: clamp(1.4rem, 8vw, 5rem) !important; margin-right: clamp(1.4rem, 8vw, 5rem) !important; }
    #between-pages-reader-pages .wikisource-scan-page {
      box-sizing: border-box !important; width: 100vw !important; height: calc(100vh - 7rem) !important;
      margin: 0 !important; padding: 0 1.5rem !important; display: flex !important;
      align-items: center !important; justify-content: center !important; break-inside: avoid !important;
      break-after: column !important;
    }
    #between-pages-reader-pages .wikisource-scan-page img {
      width: auto !important; height: auto !important; max-width: 100% !important; max-height: 100% !important;
      object-fit: contain !important;
    }
    p, li, blockquote { line-height: 1.9 !important; }
    p { margin-bottom: 1.2em !important; }
    h1, h2, h3, h4 { color: ${colors.text} !important; font-family: Georgia, "Times New Roman", serif !important; line-height: 1.35 !important; }
    a { color: ${colors.link} !important; background: transparent !important; }
    img { max-width: 100% !important; height: auto !important; }
    pre { max-width: 100% !important; white-space: pre-wrap !important; overflow-wrap: anywhere !important; }
    mark.between-pages-highlight { border-radius: .12em !important; background: ${highlightColor} !important; color: inherit !important; }
    @media (max-width: 600px) {
      #between-pages-reader-pages { padding: 2rem 0 4rem !important; }
      #between-pages-reader-pages > * { margin-left: 1.2rem !important; margin-right: 1.2rem !important; }
    }
  `;
}

function positionInReader(frame) {
  const view = frame?.contentWindow;
  const readerDocument = frame?.contentDocument;
  if (!view || !readerDocument) return null;

  const viewportWidth = Math.max(1, view.innerWidth || readerDocument.documentElement.clientWidth);
  const contentWidth = Math.max(readerDocument.body.scrollWidth, readerDocument.documentElement.scrollWidth);
  const totalPages = Math.max(1, Math.ceil(contentWidth / viewportWidth));
  const scrollLeft = Math.max(0, view.scrollX || readerDocument.documentElement.scrollLeft);
  const currentPage = Math.min(totalPages, Math.floor(scrollLeft / viewportWidth) + 1);
  return { currentPage, totalPages };
}

function sameProgress(left, right) {
  return left
    && left.currentPage === right.currentPage
    && left.totalPages === right.totalPages
    && left.shelf === right.shelf;
}

function getSelectionOffsets(root, range) {
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  const document = root.ownerDocument;
  const start = document.createRange();
  start.selectNodeContents(root);
  start.setEnd(range.startContainer, range.startOffset);
  const end = document.createRange();
  end.selectNodeContents(root);
  end.setEnd(range.endContainer, range.endOffset);
  return { startOffset: start.toString().length, endOffset: end.toString().length };
}

function applyReaderHighlight(frame, annotation) {
  const document = frame?.contentDocument;
  const root = document?.getElementById("between-pages-reader-pages");
  if (!document || !root || !Number.isInteger(annotation.startOffset) || !Number.isInteger(annotation.endOffset)) return;
  if (root.textContent.slice(annotation.startOffset, annotation.endOffset) !== annotation.text) return;
  const annotationId = String(annotation._id);
  if ([...document.querySelectorAll("mark.between-pages-highlight")].some((mark) => mark.dataset.readerAnnotationId === annotationId)) return;

  const segments = [];
  const walker = document.createTreeWalker(root, document.defaultView.NodeFilter.SHOW_TEXT);
  let node;
  let offset = 0;
  while ((node = walker.nextNode())) {
    const nodeEnd = offset + node.nodeValue.length;
    const start = Math.max(annotation.startOffset, offset);
    const end = Math.min(annotation.endOffset, nodeEnd);
    if (start < end) segments.push({ node, start: start - offset, end: end - offset });
    offset = nodeEnd;
  }

  for (let index = segments.length - 1; index >= 0; index -= 1) {
    const segment = segments[index];
    const selected = segment.start ? segment.node.splitText(segment.start) : segment.node;
    if (segment.end - segment.start < selected.length) selected.splitText(segment.end - segment.start);
    const mark = document.createElement("mark");
    mark.className = "between-pages-highlight";
    mark.dataset.readerAnnotationId = String(annotation._id);
    selected.parentNode.replaceChild(mark, selected);
    mark.append(selected);
  }
}

function removeReaderHighlight(frame, annotationId) {
  const document = frame?.contentDocument;
  if (!document) return;
  document.querySelectorAll("mark.between-pages-highlight").forEach((mark) => {
    if (mark.dataset.readerAnnotationId !== String(annotationId)) return;
    while (mark.firstChild) mark.parentNode.insertBefore(mark.firstChild, mark);
    mark.remove();
  });
}

export default function BookReaderModal({ book, onClose, onProgress, onMinimizedChange }) {
  const isWikisourceScan = book.externalId === "wikisource:commons:45419423";
  const [documentText, setDocumentText] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState({ currentPage: book.currentPage || 0, totalPages: book.totalPages || 0 });
  const [progressError, setProgressError] = useState("");
  const [fontSize, setFontSize] = useState(18);
  const [theme, setTheme] = useState("paper");
  const [readerSize, setReaderSize] = useState("normal");
  const [annotations, setAnnotations] = useState(book.annotations || []);
  const [selectedPassage, setSelectedPassage] = useState(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [showAnnotations, setShowAnnotations] = useState(false);
  const [savingAnnotation, setSavingAnnotation] = useState(false);
  const [deletingAnnotation, setDeletingAnnotation] = useState("");
  const [annotationError, setAnnotationError] = useState("");
  const readerFrameRef = useRef(null);
  const appearanceScrollRef = useRef(null);
  const bookRef = useRef(book);
  const onProgressRef = useRef(onProgress);
  const progressRef = useRef(progress);
  const lastSavedRef = useRef({
    currentPage: book.currentPage || 0,
    totalPages: book.totalPages || 0,
    shelf: book.shelf,
  });
  const pendingSaveRef = useRef(null);
  const savingRef = useRef(false);
  const saveTimerRef = useRef(null);
  const wheelTimerRef = useRef(null);
  const detachReaderRef = useRef(null);
  const userScrolledRef = useRef(false);
  const readerSizeBeforeMinimizeRef = useRef("normal");
  const annotationsRef = useRef(book.annotations || []);

  useEffect(() => {
    bookRef.current = book;
    onProgressRef.current = onProgress;
  }, [book, onProgress]);

  useEffect(() => {
    annotationsRef.current = annotations;
  }, [annotations]);

  useEffect(() => {
    let active = true;
    apiRequest(`/books/${encodeURIComponent(book._id)}/reader`)
      .then(({ html, baseUrl, annotations: savedAnnotations = [] }) => {
        if (active) {
          annotationsRef.current = savedAnnotations;
          setAnnotations(savedAnnotations);
          setDocumentText(makeReaderDocument(html, baseUrl));
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [book._id]);

  useEffect(() => () => {
      window.clearTimeout(saveTimerRef.current);
      detachReaderRef.current?.();
  }, []);

  const flushProgress = useCallback(async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    while (pendingSaveRef.current) {
      const changes = pendingSaveRef.current;
      pendingSaveRef.current = null;
      if (sameProgress(lastSavedRef.current, changes)) continue;
      try {
        await onProgressRef.current(changes);
        lastSavedRef.current = changes;
        setProgressError("");
      } catch (requestError) {
        setProgressError(requestError.message);
        if (!pendingSaveRef.current) break;
      }
    }
    savingRef.current = false;
  }, []);

  const queueProgress = useCallback((position, immediate = false) => {
    if (!position) return;
    const savedBook = bookRef.current;
    const atEnd = position.currentPage >= position.totalPages;
    const shelf = (savedBook.shelf === "finished" && !userScrolledRef.current)
      || (atEnd && userScrolledRef.current)
      ? "finished"
      : "currently-reading";
    const changes = { ...position, shelf };
    pendingSaveRef.current = changes;
    window.clearTimeout(saveTimerRef.current);
    if (immediate) {
      void flushProgress();
    } else {
      saveTimerRef.current = window.setTimeout(() => { void flushProgress(); }, 600);
    }
  }, [flushProgress]);

  const navigatePage = useCallback((direction) => {
    const frame = readerFrameRef.current;
    const view = frame?.contentWindow;
    const position = positionInReader(frame);
    if (!view || !position) return;
    const pageWidth = Math.max(1, view.innerWidth);
    const contentWidth = Math.max(frame.contentDocument.body.scrollWidth, frame.contentDocument.documentElement.scrollWidth);
    const maxScroll = Math.max(0, contentWidth - pageWidth);
    const targetPage = Math.max(1, Math.min(position.totalPages, position.currentPage + direction));
    view.scrollTo({ left: Math.min(maxScroll, (targetPage - 1) * pageWidth), top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    const frame = readerFrameRef.current;
    const readerDocument = frame?.contentDocument;
    const view = frame?.contentWindow;
    if (readerSize === "minimized") return;
    if (!documentText || !readerDocument?.getElementById("between-pages-reader-style") || !view) return;

    const savedFraction = appearanceScrollRef.current;
    applyReaderAppearance(frame, fontSize, theme);
    view.requestAnimationFrame(() => {
      if (savedFraction !== null) {
        const width = Math.max(readerDocument.body.scrollWidth, readerDocument.documentElement.scrollWidth);
        view.scrollTo(Math.max(0, width - view.innerWidth) * savedFraction, 0);
        appearanceScrollRef.current = null;
      }
      const next = positionInReader(frame);
      if (!next) return;
      progressRef.current = next;
      setProgress(next);
      queueProgress(next);
    });
  }, [documentText, fontSize, readerSize, theme, queueProgress]);

  function handleReaderLoad() {
    detachReaderRef.current?.();
    const frame = readerFrameRef.current;
    const view = frame?.contentWindow;
    if (!view || !frame.contentDocument) return;

    applyReaderAppearance(frame, fontSize, theme);
    annotationsRef.current.forEach((annotation) => applyReaderHighlight(frame, annotation));
    const savedBook = bookRef.current;
    const savedFraction = savedBook.totalPages > 1
      ? Math.max(0, Math.min(1, (savedBook.currentPage - 1) / (savedBook.totalPages - 1)))
      : 0;
    if (readerSize === "minimized") {
      appearanceScrollRef.current = savedFraction;
      return;
    }
    const viewportWidth = Math.max(1, view.innerWidth);
    const documentWidth = Math.max(frame.contentDocument.body.scrollWidth, frame.contentDocument.documentElement.scrollWidth);
    const maxScroll = Math.max(0, documentWidth - viewportWidth);
    view.scrollTo(maxScroll * savedFraction, 0);

    let restoring = true;
    const updatePosition = () => {
      if (appearanceScrollRef.current !== null) return;
      const next = positionInReader(frame);
      if (!next) return;
      const previous = progressRef.current;
      if (previous.currentPage === next.currentPage && previous.totalPages === next.totalPages) return;
      progressRef.current = next;
      setProgress(next);
      queueProgress(next);
    };
    const onScroll = () => {
      if (!restoring) userScrolledRef.current = true;
      updatePosition();
    };
    const onPageKeyDown = (event) => {
      if (event.key === "ArrowRight" || event.key === "PageDown") {
        event.preventDefault();
        navigatePage(1);
      } else if (event.key === "ArrowLeft" || event.key === "PageUp") {
        event.preventDefault();
        navigatePage(-1);
      }
    };
    const captureSelection = () => {
      const currentSelection = view.getSelection();
      if (!currentSelection || currentSelection.isCollapsed) {
        setSelectedPassage(null);
        setNoteDraft("");
        setAnnotationError("");
        return;
      }
      const root = frame.contentDocument.getElementById("between-pages-reader-pages");
      const range = currentSelection.getRangeAt(0);
      const offsets = root && getSelectionOffsets(root, range);
      const text = currentSelection.toString();
      if (!offsets || !text.trim()) return;
      setSelectedPassage({
        text,
        ...offsets,
        page: positionInReader(frame)?.currentPage || 1,
      });
      setNoteDraft("");
      setAnnotationError(text.length > 2000 ? "Select a passage of 2,000 characters or fewer." : "");
    };
    const onSelectionChange = () => view.requestAnimationFrame(captureSelection);
    const onWheel = (event) => {
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (Math.abs(delta) < 25 || wheelTimerRef.current) return;
      event.preventDefault();
      navigatePage(delta > 0 ? 1 : -1);
      wheelTimerRef.current = window.setTimeout(() => { wheelTimerRef.current = null; }, 450);
    };
    view.addEventListener("scroll", onScroll, { passive: true });
    view.addEventListener("resize", updatePosition);
    view.addEventListener("keydown", onPageKeyDown);
    view.addEventListener("wheel", onWheel, { passive: false });
    view.addEventListener("mouseup", captureSelection);
    view.addEventListener("keyup", captureSelection);
    frame.contentDocument.addEventListener("selectionchange", onSelectionChange);
    view.requestAnimationFrame(() => {
      restoring = false;
      updatePosition();
    });
    const imageLoadHandler = () => updatePosition();
    frame.contentDocument.querySelectorAll("img").forEach((image) => {
      image.addEventListener("load", imageLoadHandler, { once: true });
    });
    detachReaderRef.current = () => {
      view.removeEventListener("scroll", onScroll);
      view.removeEventListener("resize", updatePosition);
      view.removeEventListener("keydown", onPageKeyDown);
      view.removeEventListener("wheel", onWheel);
      view.removeEventListener("mouseup", captureSelection);
      view.removeEventListener("keyup", captureSelection);
      frame.contentDocument?.removeEventListener("selectionchange", onSelectionChange);
      window.clearTimeout(wheelTimerRef.current);
      wheelTimerRef.current = null;
      frame.contentDocument?.querySelectorAll("img").forEach((image) => {
        image.removeEventListener("load", imageLoadHandler);
      });
    };
  }

  function preserveReaderPosition() {
    const frame = readerFrameRef.current;
    const view = frame?.contentWindow;
    const readerDocument = frame?.contentDocument;
    if (!view || !readerDocument) return;
    const width = Math.max(readerDocument.body.scrollWidth, readerDocument.documentElement.scrollWidth);
    const maxScroll = Math.max(0, width - view.innerWidth);
    appearanceScrollRef.current = maxScroll ? view.scrollX / maxScroll : 0;
  }

  function minimizeReader() {
    if (readerSize === "minimized") return;
    readerSizeBeforeMinimizeRef.current = readerSize;
    preserveReaderPosition();
    setReaderSize("minimized");
    onMinimizedChange(true);
  }

  function toggleReaderSize() {
    if (readerSize === "minimized") {
      setReaderSize(readerSizeBeforeMinimizeRef.current);
      onMinimizedChange(false);
      return;
    }
    preserveReaderPosition();
    setReaderSize((size) => size === "maximized" ? "normal" : "maximized");
  }

  function changeFontSize(change) {
    preserveReaderPosition();
    setFontSize((size) => Math.max(15, Math.min(26, size + change)));
  }

  function changeTheme() {
    preserveReaderPosition();
    setTheme((current) => {
      const themes = Object.keys(READER_THEMES);
      return themes[(themes.indexOf(current) + 1) % themes.length];
    });
  }

  async function saveAnnotation(event) {
    event.preventDefault();
    if (!selectedPassage || savingAnnotation) return;
    if (selectedPassage.text.length > 2000) {
      setAnnotationError("Select a passage of 2,000 characters or fewer.");
      return;
    }

    setSavingAnnotation(true);
    setAnnotationError("");
    try {
      const { annotation } = await apiRequest(`/books/${encodeURIComponent(book._id)}/annotations`, {
        method: "POST",
        body: JSON.stringify({ ...selectedPassage, note: noteDraft }),
      });
      annotationsRef.current = [...annotationsRef.current, annotation];
      setAnnotations(annotationsRef.current);
      applyReaderHighlight(readerFrameRef.current, annotation);
      readerFrameRef.current?.contentWindow?.getSelection()?.removeAllRanges();
      setSelectedPassage(null);
      setNoteDraft("");
      setShowAnnotations(false);
    } catch (requestError) {
      setAnnotationError(requestError.message);
    } finally {
      setSavingAnnotation(false);
    }
  }

  async function deleteAnnotation(annotation) {
    const annotationId = String(annotation._id);
    setDeletingAnnotation(annotationId);
    setAnnotationError("");
    try {
      await apiRequest(`/books/${encodeURIComponent(book._id)}/annotations/${encodeURIComponent(annotationId)}`, {
        method: "DELETE",
      });
      annotationsRef.current = annotationsRef.current.filter((item) => String(item._id) !== annotationId);
      setAnnotations(annotationsRef.current);
      removeReaderHighlight(readerFrameRef.current, annotationId);
    } catch (requestError) {
      setAnnotationError(requestError.message);
    } finally {
      setDeletingAnnotation("");
    }
  }

  function openAnnotation(annotation) {
    const current = positionInReader(readerFrameRef.current);
    if (current) navigatePage(annotation.page - current.currentPage);
    setShowAnnotations(false);
  }

  const closeReader = useCallback(() => {
    window.clearTimeout(saveTimerRef.current);
    window.clearTimeout(wheelTimerRef.current);
    wheelTimerRef.current = null;
    queueProgress(readerSize === "minimized" ? progressRef.current : positionInReader(readerFrameRef.current), true);
    onMinimizedChange(false);
    onClose();
  }, [onClose, onMinimizedChange, queueProgress, readerSize]);

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === "Escape") {
        closeReader();
      } else if (readerSize !== "minimized" && (event.key === "ArrowRight" || event.key === "PageDown")) {
        event.preventDefault();
        navigatePage(1);
      } else if (readerSize !== "minimized" && (event.key === "ArrowLeft" || event.key === "PageUp")) {
        event.preventDefault();
        navigatePage(-1);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeReader, navigatePage, readerSize]);

  return (
    <div className={`overlay reader-overlay${readerSize === "maximized" ? " reader-overlay-maximized" : ""}${readerSize === "minimized" ? " reader-overlay-minimized" : ""}`} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeReader(); }}>
      <section className={`modal reader-modal${readerSize === "maximized" ? " reader-modal-maximized" : ""}${readerSize === "minimized" ? " reader-modal-minimized" : ""}`} role="dialog" aria-modal={readerSize !== "minimized"} aria-labelledby="reader-title">
        <header className="modal-header">
          <div className="reader-heading">
            {book.coverImage && <img className="reader-cover" src={book.coverImage} alt={`Cover of ${book.title}`} />}
            <div><span className="eyebrow">Reading in Between Pages</span><h2 id="reader-title">{book.title}</h2><p>{book.authors?.join(", ")} · Page {progress.currentPage || 1} of {progress.totalPages || "…"}</p></div>
          </div>
          <div className="reader-page-controls" aria-label="Book pages">
            <button type="button" aria-label="Previous page" disabled={progress.currentPage <= 1} onClick={() => navigatePage(-1)}><ChevronLeft size={16} /></button>
            <button type="button" aria-label="Next page" disabled={progress.currentPage >= progress.totalPages} onClick={() => navigatePage(1)}><ChevronRight size={16} /></button>
          </div>
          <div className="reader-controls" role="toolbar" aria-label="Reading appearance">
            {!isWikisourceScan && <>
              <button type="button" aria-label="Decrease text size" disabled={fontSize <= 15} onClick={() => changeFontSize(-1)}>A−</button>
              <span aria-live="polite">{fontSize}px</span>
              <button type="button" aria-label="Increase text size" disabled={fontSize >= 26} onClick={() => changeFontSize(1)}>A+</button>
            </>}
            <button type="button" aria-label={`Switch reading theme; current theme is ${theme}`} onClick={changeTheme}>{theme}</button>
          </div>
          {isWikisourceScan && <a className="reader-source-attribution" href="https://commons.wikimedia.org/wiki/File:કવಿರಾಜ_ಮಾರ್ಗಂ.pdf" target="_blank" rel="noopener noreferrer">Government of Karnataka edition · CC BY-SA 3.0</a>}
          {!isWikisourceScan && <button
            className="reader-annotations-toggle"
            type="button"
            aria-expanded={showAnnotations}
            aria-controls="reader-annotations-panel"
            onClick={() => setShowAnnotations((open) => !open)}
          ><StickyNote size={15} /> Notes & highlights <span>{annotations.length}</span></button>}
          <div className="reader-window-controls" role="toolbar" aria-label="Reader window controls">
            {readerSize !== "minimized" && <button type="button" aria-label="Minimize reader" title="Minimize reader" onClick={minimizeReader}><Minus size={16} /></button>}
            <button
              type="button"
              aria-label={readerSize === "minimized" ? "Restore reader" : readerSize === "maximized" ? "Restore reader size" : "Maximize reader"}
              title={readerSize === "minimized" ? "Restore reader" : readerSize === "maximized" ? "Restore size" : "Maximize reader"}
              onClick={toggleReaderSize}
            >{readerSize === "maximized" ? <Minimize2 size={15} /> : <Maximize2 size={15} />}</button>
          </div>
          <button className="icon-button" aria-label="Close reader" onClick={closeReader}><X size={18} /></button>
        </header>
        <div className="reader-progress-track" role="progressbar" aria-label="Reading progress" aria-valuemin="1" aria-valuemax={progress.totalPages || 1} aria-valuenow={progress.currentPage || 1}>
          <div className="reader-progress-fill" style={{ width: `${progress.totalPages ? (progress.currentPage / progress.totalPages) * 100 : 0}%` }} />
        </div>
        <div className="reader-body" style={{ background: READER_THEMES[theme].outside }}>
          {loading && <div className="reader-message"><LoaderCircle size={18} className="spin" /> Loading book…</div>}
          {error && <div className="form-error reader-message" role="alert">{error}</div>}
          {progressError && <div className="reader-progress-error" role="alert">Reading progress could not be saved: {progressError}</div>}
          {documentText && <iframe ref={readerFrameRef} onLoad={handleReaderLoad} className="reader-frame" title={`Read ${book.title}`} sandbox="allow-same-origin" srcDoc={documentText} />}
          {!isWikisourceScan && selectedPassage && !showAnnotations && (
            <form className="reader-annotation-compose" onSubmit={saveAnnotation}>
              <div className="reader-annotation-compose-heading">
                <span>Selected passage · Page {selectedPassage.page}</span>
                <button type="button" className="icon-button" aria-label="Cancel highlight" onClick={() => { setSelectedPassage(null); setNoteDraft(""); setAnnotationError(""); }}><X size={15} /></button>
              </div>
              <blockquote>{selectedPassage.text.trim()}</blockquote>
              <label className="reader-note-field">
                <span>Add a note (optional)</span>
                <textarea rows="2" maxLength="1000" value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} placeholder="What would you like to remember?" />
              </label>
              {annotationError && <p className="reader-annotation-error" role="alert">{annotationError}</p>}
              <div className="reader-annotation-actions">
                <button type="submit" className="button button-primary" disabled={savingAnnotation || selectedPassage.text.length > 2000}>
                  <Highlighter size={14} /> {savingAnnotation ? "Saving…" : "Save highlight"}
                </button>
                <button type="button" className="text-button" onClick={() => { setSelectedPassage(null); setNoteDraft(""); setAnnotationError(""); }}>Cancel</button>
              </div>
            </form>
          )}
          {!isWikisourceScan && showAnnotations && (
            <aside className="reader-annotations-panel" id="reader-annotations-panel" aria-label="Saved quotes and notes">
              <header>
                <h3>Quotes & notes</h3>
                <button type="button" className="icon-button" aria-label="Close notes and highlights" onClick={() => setShowAnnotations(false)}><X size={16} /></button>
              </header>
              {annotationError && <p className="reader-annotation-error" role="alert">{annotationError}</p>}
              {annotations.length === 0
                ? <p className="reader-annotations-empty">Select a passage in the book to save your first quote or note.</p>
                : <div className="reader-annotations-list">{annotations.map((annotation) => {
                  const annotationId = String(annotation._id);
                  return (
                    <article className="reader-annotation-card" key={annotationId}>
                      <button type="button" className="reader-annotation-quote" onClick={() => openAnnotation(annotation)}>
                        <span>“{annotation.text.trim()}”</span><small>Page {annotation.page}</small>
                      </button>
                      {annotation.note && <p>{annotation.note}</p>}
                      <button type="button" className="reader-annotation-delete" aria-label={`Delete highlight from page ${annotation.page}`} disabled={Boolean(deletingAnnotation)} onClick={() => deleteAnnotation(annotation)}>
                        <Trash2 size={14} /> {deletingAnnotation === annotationId ? "Removing…" : "Remove"}
                      </button>
                    </article>
                  );
                })}</div>}
            </aside>
          )}
        </div>
      </section>
    </div>
  );
}

import { useEffect, useState } from "react";
import {
  listBooks,
  getStats,
  createBook,
  replaceBook,
  patchBook,
  deleteBook,
} from "../api/books.js";
import {
  listAuthors,
  createAuthor,
  patchAuthor,
  deleteAuthor,
} from "../api/authors.js";
import { useAuth } from "../AuthContext.jsx";
import Filters from "../components/Filters.jsx";
import BookForm from "../components/BookForm.jsx";
import BookCard from "../components/BookCard.jsx";
import Stats from "../components/Stats.jsx";
import AuthorPanel from "../components/AuthorPanel.jsx";

function formatError(err) {
  return {
    message: err?.message || "An unexpected error occurred.",
    details: Array.isArray(err?.details) ? err.details : [],
  };
}

export default function BooksPage() {
  const { user, logout } = useAuth();
  const isAdmin = user?.role === "admin";

  const [filters, setFilters] = useState({
    q: "",
    author: "",
    genre: "",
    tag: "",
    read: "",
    sort: "createdAt",
    order: "asc",
    page: 1,
    limit: 6,
  });
  const [books, setBooks] = useState([]);
  const [totalBooks, setTotalBooks] = useState(0);
  const [authors, setAuthors] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [changeError, setChangeError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [revision, setRevision] = useState(0);
  const [authorRevision, setAuthorRevision] = useState(0);
  const [formVersion, setFormVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    listAuthors(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setAuthors(data);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setChangeError(formatError(err));
      });
    return () => controller.abort();
  }, [authorRevision]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([
      listBooks(filters, controller.signal),
      getStats(controller.signal),
    ])
      .then(([bookPage, summary]) => {
        if (!controller.signal.aborted) {
          setBooks(bookPage.items);
          setTotalBooks(bookPage.total);
          setStats(summary);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(formatError(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [filters, revision]);

  async function mutate(
    action,
    { resetForm = false, refreshAuthors = false, stepBackPage = false } = {},
  ) {
    if (busy) return false;
    setBusy(true);
    setChangeError(null);
    try {
      await action();
      if (resetForm) {
        setEditing(null);
        setFormVersion((value) => value + 1);
      }
      if (refreshAuthors) {
        setAuthorRevision((value) => value + 1);
      }
      if (stepBackPage) {
        setFilters((prev) => ({ ...prev, page: Math.max(1, prev.page - 1) }));
      } else {
        setRevision((value) => value + 1);
      }
      return true;
    } catch (err) {
      setChangeError(formatError(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalBooks / filters.limit));

  return (
    <>
      <header>
        <strong>Reading List</strong>
        <div className="user-bar">
          <span className="user-identity">
            {user?.email} <em className="role-badge">{user?.role}</em>
          </span>
          <button
            type="button"
            className="secondary"
            onClick={() => logout("")}
          >
            Log out
          </button>
        </div>
      </header>
      <main>
        <section className="intro">
          <p className="eyebrow">PERSONAL READING LIST</p>
          <h1>
            Read more.
            <br />
            Remember the good ones.
          </h1>
          <p>
            Your books are private to your account. Authors are shared across
            readers and managed by administrators.
          </p>
        </section>

        <Stats stats={stats} />

        <div className="workspace">
          <section className="collection">
            <h2>Your collection</h2>
            <Filters
              filters={filters}
              authors={authors}
              onChange={setFilters}
            />

            {loading ? (
              <p role="status">Loading books…</p>
            ) : error ? (
              <div role="alert">
                <p>{error.message}</p>
                {error.details.length > 0 && (
                  <ul>
                    {error.details.map((detail, idx) => (
                      <li key={idx}>{detail}</li>
                    ))}
                  </ul>
                )}
                <button onClick={() => setRevision((value) => value + 1)}>
                  Retry
                </button>
              </div>
            ) : books.length ? (
              <div className="book-grid">
                {books.map((book) => (
                  <BookCard
                    key={book.id}
                    book={book}
                    busy={busy}
                    onEdit={(selected) => {
                      setEditing(selected);
                      setChangeError(null);
                    }}
                    onPatch={(id, changes) =>
                      mutate(() => patchBook(id, changes))
                    }
                    onDelete={(id) =>
                      mutate(() => deleteBook(id), {
                        resetForm: editing?.id === id,
                        stepBackPage: books.length === 1 && filters.page > 1,
                      })
                    }
                  />
                ))}
              </div>
            ) : (
              <p className="empty">
                No books match this view. Change your filters or add a book.
              </p>
            )}

            <div className="pagination">
              <button
                className="secondary"
                disabled={loading || filters.page <= 1}
                onClick={() =>
                  setFilters((value) => ({ ...value, page: value.page - 1 }))
                }
              >
                Previous page
              </button>
              <span>
                Page {filters.page} of {totalPages} ({totalBooks} total)
              </span>
              <button
                className="secondary"
                disabled={loading || filters.page >= totalPages}
                onClick={() =>
                  setFilters((value) => ({ ...value, page: value.page + 1 }))
                }
              >
                Next page
              </button>
            </div>
          </section>

          <aside>
            {changeError && (
              <div role="alert" className="change-alert">
                <p>{changeError.message}</p>
                {changeError.details.length > 0 && (
                  <ul>
                    {changeError.details.map((detail, idx) => (
                      <li key={idx}>{detail}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <BookForm
              key={`${editing?.id ?? "new"}-${formVersion}-${authors.length}`}
              book={editing}
              authors={authors}
              busy={busy}
              onCancel={() => setEditing(null)}
              onSave={(data) =>
                mutate(
                  () =>
                    editing ? replaceBook(editing.id, data) : createBook(data),
                  { resetForm: true },
                )
              }
            />

            <AuthorPanel
              authors={authors}
              isAdmin={isAdmin}
              busy={busy}
              onCreate={(data) =>
                mutate(() => createAuthor(data), { refreshAuthors: true })
              }
              onUpdate={(id, data) =>
                mutate(() => patchAuthor(id, data), { refreshAuthors: true })
              }
              onDelete={(id) =>
                mutate(() => deleteAuthor(id), { refreshAuthors: true })
              }
            />
          </aside>
        </div>
      </main>
      <footer>
        Web Programming 11 · React + Express + JWT + MongoDB · Reading List
      </footer>
    </>
  );
}

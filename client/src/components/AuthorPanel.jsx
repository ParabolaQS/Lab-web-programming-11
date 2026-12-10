import { useState } from "react";

export default function AuthorPanel({ authors, busy, onCreate, onDelete }) {
  const [name, setName] = useState("");
  const [born, setBorn] = useState("");

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const ok = await onCreate({
      name,
      born: born === "" ? null : Number(born),
    });
    if (ok) {
      setName("");
      setBorn("");
    }
  }

  return (
    <section className="author-panel" aria-label="Manage authors">
      <h2>Authors</h2>
      <form onSubmit={submit} className="author-form">
        <fieldset disabled={busy}>
          <legend>Add an author</legend>
          <label>
            Name
            <input
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength="100"
              placeholder="e.g. Terry Pratchett"
            />
          </label>
          <label>
            Birth year (optional)
            <input
              name="born"
              type="number"
              min="1000"
              max={new Date().getFullYear()}
              step="1"
              value={born}
              onChange={(event) => setBorn(event.target.value)}
              placeholder="e.g. 1948"
            />
          </label>
          <button type="submit" disabled={busy}>
            {busy ? "Saving…" : "Add author"}
          </button>
        </fieldset>
      </form>
      <ul className="author-list">
        {authors.map((author) => (
          <li key={author.id}>
            <span>
              <strong>{author.name}</strong>
              {author.born ? ` (b. ${author.born})` : ""}
            </span>
            <button
              type="button"
              className="danger"
              disabled={busy}
              onClick={() => onDelete(author.id)}
            >
              Delete
            </button>
          </li>
        ))}
        {authors.length === 0 && (
          <li className="note">No authors yet. Add one above.</li>
        )}
      </ul>
    </section>
  );
}

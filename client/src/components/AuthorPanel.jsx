import { useState } from "react";

export default function AuthorPanel({
  authors,
  isAdmin,
  busy,
  onCreate,
  onUpdate,
  onDelete,
}) {
  const [name, setName] = useState("");
  const [born, setBorn] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editBorn, setEditBorn] = useState("");

  async function submitCreate(event) {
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

  function startEdit(author) {
    setEditingId(author.id);
    setEditName(author.name);
    setEditBorn(author.born ?? "");
  }

  async function submitEdit(event) {
    event.preventDefault();
    if (busy || !editingId) return;
    const ok = await onUpdate(editingId, {
      name: editName,
      born: editBorn === "" ? null : Number(editBorn),
    });
    if (ok) {
      setEditingId(null);
      setEditName("");
      setEditBorn("");
    }
  }

  return (
    <section className="author-panel" aria-label="Manage authors">
      <h2>Authors</h2>
      <p className="note">
        Shared across users.{" "}
        {isAdmin
          ? "As an admin you can add, edit and delete authors."
          : "Only administrators can edit or delete authors."}
      </p>
      <form onSubmit={submitCreate} className="author-form">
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
            {editingId === author.id && isAdmin ? (
              <form onSubmit={submitEdit} className="author-inline-edit">
                <input
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  required
                  maxLength="100"
                  aria-label="Edit author name"
                />
                <input
                  type="number"
                  min="1000"
                  max={new Date().getFullYear()}
                  value={editBorn}
                  onChange={(event) => setEditBorn(event.target.value)}
                  placeholder="Born"
                  aria-label="Edit author birth year"
                />
                <div className="author-actions">
                  <button type="submit" disabled={busy}>
                    Save
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => setEditingId(null)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <>
                <span>
                  <strong>{author.name}</strong>
                  {author.born ? ` (b. ${author.born})` : ""}
                </span>
                {isAdmin && (
                  <div className="author-actions">
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy}
                      onClick={() => startEdit(author)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="danger"
                      disabled={busy}
                      onClick={() => onDelete(author.id)}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </>
            )}
          </li>
        ))}
        {authors.length === 0 && (
          <li className="note">No authors yet. Add one above.</li>
        )}
      </ul>
    </section>
  );
}

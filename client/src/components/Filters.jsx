import { GENRES } from "./BookForm.jsx";

export default function Filters({ filters, authors, onChange }) {
  const change = (event) =>
    onChange({ ...filters, [event.target.name]: event.target.value, page: 1 });

  return (
    <div className="filters">
      <label>
        Search title
        <input
          name="q"
          type="search"
          placeholder="Search by title"
          value={filters.q}
          onChange={change}
        />
      </label>
      <label>
        Author
        <select name="author" value={filters.author} onChange={change}>
          <option value="">All authors</option>
          {authors.map((author) => (
            <option key={author.id} value={author.id}>
              {author.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Genre
        <select name="genre" value={filters.genre} onChange={change}>
          <option value="">All genres</option>
          {GENRES.map((genre) => (
            <option key={genre} value={genre}>
              {genre}
            </option>
          ))}
        </select>
      </label>
      <label>
        Tag
        <input
          name="tag"
          type="search"
          placeholder="e.g. classic"
          value={filters.tag}
          onChange={change}
        />
      </label>
      <label>
        Reading status
        <select name="read" value={filters.read} onChange={change}>
          <option value="">All books</option>
          <option value="true">Read</option>
          <option value="false">Unread</option>
        </select>
      </label>
      <label>
        Sort by
        <select name="sort" value={filters.sort} onChange={change}>
          <option value="createdAt">Date added</option>
          <option value="title">Title</option>
          <option value="year">Year</option>
          <option value="rating">Rating</option>
        </select>
      </label>
      <label>
        Direction
        <select name="order" value={filters.order} onChange={change}>
          <option value="asc">Ascending</option>
          <option value="desc">Descending</option>
        </select>
      </label>
    </div>
  );
}

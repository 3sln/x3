// A book's timeline: its files laid end to end. Book time is the sum of the earlier files' durations plus the time
// into the current file, and a chapter is a span of one file (a file without chapters is one chapter). Moving to a
// chapter in the playing file is a seek; moving to another file is a load, the only case worth fetching ahead for.
//
// book: {id, title, author?, cover?, files: [{url, duration?, size?, type?, title?, chapters?: [{title, start}]}]}
// A file's duration may be unknown (0) until its media says; the player writes it back into the file.
// Pure: numbers in, numbers out.

/** The book's chapters: [{index, title, file, start}], `start` in seconds into its file, in play order. */
export function chaptersOf(book) {
  const out = [];
  book.files.forEach((f, file) => {
    const list = f.chapters?.length ? [...f.chapters].sort((a, b) => a.start - b.start) : [{title: f.title ?? book.title, start: 0}];
    for (const c of list) out.push({index: out.length, title: c.title ?? '', file, start: Math.max(0, c.start || 0)});
  });
  return out;
}

export function timeline(book) {
  const files = book.files, chapters = chaptersOf(book);
  const len = i => Math.max(0, files[i]?.duration || 0);
  const offset = i => { let n = 0; for (let k = 0; k < i; k++) n += len(k); return n; };
  const duration = () => offset(files.length);
  /** The chapter playing at `time` seconds into `file`. */
  const chapterAt = (file, time) => {
    let found = null;
    for (const c of chapters) if (c.file === file) { if (!found || time >= c.start - 0.001) found = c; else break; }
    return found;
  };
  /** Where `c` ends in book time (its file's end, or the next chapter of the same file). */
  const end = c => { const n = chapters[c.index + 1]; return offset(c.file) + (n?.file === c.file ? n.start : len(c.file)); };
  return {
    book, files, chapters, duration, offset, chapterAt,
    /** Book time of `time` seconds into `file`. */
    at: (file, time) => offset(file) + time,
    /** The chapter at `c` as the player reports it: {index, title, at, duration} (book time). */
    describe: c => c && {index: c.index, title: c.title, at: offset(c.file) + c.start, duration: Math.max(0, end(c) - offset(c.file) - c.start)},
    /** Book seconds -> {file, time}, clamped to the book. A file of unknown length holds everything after it. */
    locate(t) {
      t = Math.max(0, t || 0);
      let n = 0;
      for (let i = 0; i < files.length; i++) {
        const l = len(i);
        if (t < n + l || !l || i === files.length - 1) return {file: i, time: Math.min(Math.max(0, t - n), l || Infinity)};
        n += l;
      }
      return {file: 0, time: 0};
    },
  };
}

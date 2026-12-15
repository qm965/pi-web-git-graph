/**
 * Assign a column to each commit, newest first.
 * The first parent keeps the commit's column when it is free.
 * Other parents take an existing column already reserved for that hash, or a new one.
 */
export function assignLanes(commits) {
  const columns = [];
  const result = [];

  const findOrAdd = (hash, preferred) => {
    const existing = columns.indexOf(hash);
    if (existing !== -1) return existing;
    if (preferred !== undefined && columns[preferred] === undefined) {
      columns[preferred] = hash;
      return preferred;
    }
    const empty = columns.findIndex((value) => value === undefined);
    if (empty !== -1) {
      columns[empty] = hash;
      return empty;
    }
    columns.push(hash);
    return columns.length - 1;
  };

  for (const commit of commits) {
    let col = columns.indexOf(commit.hash);
    if (col === -1) col = findOrAdd(commit.hash);
    columns[col] = undefined;

    const parentCols = commit.parents.map((parent, index) =>
      findOrAdd(parent, index === 0 ? col : undefined),
    );

    while (columns.length > 0 && columns[columns.length - 1] === undefined) columns.pop();
    result.push({ col, parentCols });
  }

  return result;
}

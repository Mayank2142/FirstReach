export function parseRows(content, filename) {
  const rows = content.trimEnd().split(/\r?\n/).map((line, index) => {
    const matches = [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^",]*))(?=,|$)/g)];
    if (matches.map((match) => match[0]).join("") !== line) {
      throw new Error(`${filename}:${index + 1}: invalid CSV row.`);
    }
    return matches.map((match) => match[1]?.replaceAll('""', '"') ?? match[2]);
  });
  const columns = rows.shift();
  if (!columns?.length || columns.some((key) => !key) || new Set(columns).size !== columns.length) {
    throw new Error(`${filename}: missing or duplicate header.`);
  }
  return rows.map((row, index) => {
    if (row.length !== columns.length) throw new Error(`${filename}:${index + 2}: wrong column count.`);
    return Object.fromEntries(columns.map((column, cell) => [column, row[cell]]));
  });
}

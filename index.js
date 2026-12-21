const tableExPluginKey = Symbol.for('@peaceroad/markdown-it-table-ex');

const isEmptyText = token => token.type === 'text' && token.content === '';

const getStrongWrapper = inline => {
  const content = inline?.content;
  if (typeof content !== 'string' || !content.startsWith('**') || !content.endsWith('**')) return null;

  const children = inline.children;
  if (!Array.isArray(children)) return null;
  let first = 0;
  let last = children.length - 1;
  while (first < last && isEmptyText(children[first])) first++;
  if (children[first]?.type !== 'strong_open') return null;
  while (last > first && isEmptyText(children[last])) last--;
  if (children[last].type !== 'strong_close') return null;
  return { start: first + 1, end: last };
};

const applyLevelAndMap = (token, level, map) => {
  if (Number.isInteger(level)) token.level = level;
  if (Array.isArray(map)) token.map = map.slice();
  return token;
};

const createNewlineToken = (Token, level) => {
  const token = new Token('text', '', 0);
  token.content = '\n';
  if (Number.isInteger(level)) token.level = level;
  return token;
};

const createColgroupTokens = (Token, groups, colgroupLevel, map) => {
  const tokens = [
    applyLevelAndMap(new Token('colgroup_open', 'colgroup', 1), colgroupLevel, map),
    createNewlineToken(Token, colgroupLevel + 1)
  ];
  for (const { span } of groups) {
    const colOpen = new Token('col_open', 'col', 1);
    if (span > 1) {
      colOpen.attrPush(['span', span]);
    }
    tokens.push(
      applyLevelAndMap(colOpen, colgroupLevel + 1, map),
      createNewlineToken(Token, colgroupLevel + 1)
    );
  }
  tokens.push(
    applyLevelAndMap(new Token('colgroup_close', 'colgroup', -1), colgroupLevel),
    createNewlineToken(Token, colgroupLevel)
  );
  return tokens;
};

const setInlineText = (inline, Token, text) => {
  const child = new Token('text', '', 0);
  child.content = text;
  inline.content = text;
  inline.children = [child];
};

const setInlineParsedContent = (state, inline, text) => {
  const children = [];
  state.md.inline.parse(text, state.md, state.env, children);
  inline.content = text;
  inline.children = children;
};

const removeStrongWrappers = (state, inline, wrapper = getStrongWrapper(inline)) => {
  if (!wrapper) return;
  const { start, end } = wrapper;
  const { children } = inline;
  const content = inline.content.slice(2, -2);

  // Check for sibling ranges such as **a**b**c** only once we know the
  // cell will be converted. Preserve their historical interpretation.
  let depth = 1;
  for (let i = start; i < end; i++) {
    if (children[i].type === 'strong_open') depth++;
    if (children[i].type === 'strong_close' && --depth === 0) break;
  }
  if (depth !== 1) {
    setInlineParsedContent(state, inline, content);
    return;
  }

  inline.content = content;
  inline.children = children.slice(start, end);
  for (const child of inline.children) {
    if (Number.isInteger(child.level) && child.level > 0) child.level--;
  }
};

// Edits are disjoint and recorded in source order. Keep the same document
// array for other core rules, without shifting its tail once per table.
const applyEdits = (tokens, edits) => {
  if (!edits.length) return;

  // A single wrapper or a small header can use native splice directly.
  // Bound the spread size independently of the number of input columns.
  if (edits.length <= 2 && edits.every(edit => !edit.insert || edit.insert.length <= 64)) {
    for (let i = edits.length - 1; i >= 0; i--) {
      const { start, end, insert } = edits[i];
      tokens.splice(start, end - start, ...(insert || []));
    }
    return;
  }

  // Compact only shrinking ranges. Keep existing slots for replacements
  // so a growing header does not move the entire body left and then right.
  let read = 0;
  let write = 0;
  let added = 0;
  for (const edit of edits) {
    const { start, end, insert } = edit;
    if (read === write) {
      write = start;
    } else {
      while (read < start) tokens[write++] = tokens[read++];
    }
    read = end;
    edit.start = write;
    if (insert) {
      const keep = Math.min(end - start, insert.length);
      write += keep;
      edit.end = write;
      added += insert.length - keep;
    }
  }
  if (read === write) {
    write = tokens.length;
  } else {
    while (read < tokens.length) tokens[write++] = tokens[read++];
  }

  // Expand from the right so we never overwrite tokens still to be copied.
  read = write;
  write += added;
  tokens.length = write;
  for (let i = edits.length - 1; i >= 0; i--) {
    const { start, end, insert } = edits[i];
    if (!insert) continue;
    while (read > end) tokens[--write] = tokens[--read];
    read = start;
    for (let j = insert.length - 1; j >= 0; j--) tokens[--write] = insert[j];
  }
};

// The colon can go on either side of the closing **. Only an ASCII
// separator needs a space before a label. Keep standalone **group:** for
// two-row headers and reject touching strong runs such as **group：****A**.
const strongGroup = /^\*\*(?!\s)([^*:：]+)(?<![\s\\])(?:\*\*(?:：\s*|: +)|：\*\*(?!\*\*)\s*|:\*\*(?: +|$))/;
const bareGroup = /^(?!\*\*)([^:：]+)(?:：\s*|: +)/;
const lineBreak = /[\n\r\u2028\u2029]/;

// Keep parsed links, entities and earlier core transformations when the
// original prefix is accounted for exactly at the start of the token stream.
const stripGroupPrefix = (state, inline, prefix) => {
  const text = inline.content.slice(prefix.length);
  if (lineBreak.test(text)) return;

  const children = inline.children;
  let first = 0;
  if (children?.length >= 5 && isEmptyText(children[0]) &&
      children[1].type === 'strong_open' && children[2].type === 'text' &&
      children[3].type === 'strong_close') {
    const marker = '**' + children[2].content + '**';
    if (prefix.startsWith(marker)) {
      prefix = prefix.slice(marker.length);
      first = 4;
    }
  }

  const head = children?.[first];
  if (head?.type !== 'text' || !head.content.startsWith(prefix)) {
    setInlineParsedContent(state, inline, text);
    return;
  }
  if (prefix) head.content = head.content.slice(prefix.length);
  // markdown-it emits an empty text token before a strong opener.
  if (!head.content && children[first + 1]?.type !== 'strong_open') first++;
  inline.content = text;
  if (first) inline.children = children.slice(first);
};

const createHeaderRows = (state, header, groups) => {
  const { tokens, Token } = state;
  const level = tokens[header.start].level + 1;
  const cellLevel = level + 1;
  const insert = [];
  const openRow = () => insert.push(
    applyLevelAndMap(new Token('tr_open', 'tr', 1), level, header.rowMap),
    createNewlineToken(Token, cellLevel)
  );
  const closeRow = () => insert.push(
    applyLevelAndMap(new Token('tr_close', 'tr', -1), level),
    createNewlineToken(Token, level)
  );

  // Each source cell appears exactly once. Keep its alignment, attrs, maps
  // and inline children. Generated rows supply their own newline tokens.
  const moveCell = pos => {
    const open = tokens[pos];
    const inline = tokens[pos + 1];
    const close = tokens[pos + 2];
    open.block = inline.block = close.block = false;
    inline.level = cellLevel;
    insert.push(open, inline, close, createNewlineToken(Token, cellLevel));
  };

  openRow();
  for (const { name, span, column } of groups) {
    const pos = header.first[column];
    if (name === null) {
      const open = tokens[pos];
      if (open.attrIndex('rowspan') < 0) open.attrs.unshift(['rowspan', '2']);
      else open.attrSet('rowspan', '2');
      moveCell(pos);
      continue;
    }
    const map = tokens[pos].map ?? tokens[pos + 1].map;
    const open = applyLevelAndMap(new Token('th_open', 'th', 1), cellLevel, map);
    if (span > 1) open.attrSet('colspan', String(span));
    open.attrSet('scope', 'col');
    const inline = applyLevelAndMap(new Token('inline', '', 0), cellLevel, map);
    setInlineText(inline, Token, name);
    if (column === 0) header.anchor = inline;
    insert.push(open, inline, applyLevelAndMap(new Token('th_close', 'th', -1), cellLevel),
      createNewlineToken(Token, cellLevel));
  }
  closeRow();

  openRow();
  for (let i = 0; i < header.first.length; i++) {
    const match = header.matches[i];
    if (!match) continue;
    const pos = header.first[i];
    stripGroupPrefix(state, tokens[pos + 1], match[0]);
    moveCell(pos);
  }
  closeRow();
  return insert;
};

const dropCell = (tokens, start, edits) => {
  let end = start + 3;
  if (tokens[end]?.type === 'text' && tokens[end].content === '\n') end++;
  const previous = edits[edits.length - 1];
  if (previous && !previous.insert && previous.end === start) previous.end = end;
  else edits.push({ start, end });
};

const updateHeaderRows = (state, header, groups, groupPattern, edits) => {
  const { tokens, Token } = state;
  for (const { name, span, column } of groups) {
    const pos = header.first[column];
    const inline = tokens[pos + 1];
    if (name === null) {
      tokens[pos].attrSet('rowspan', '2');
    } else {
      if (span > 1) tokens[pos].attrSet('colspan', String(span));
      setInlineText(inline, Token, name);
      for (let i = 1; i < span; i++) dropCell(tokens, header.first[column + i], edits);
    }
  }

  for (let i = 0; i < header.second.length && i < header.first.length; i++) {
    const pos = header.second[i];
    if (!header.matches[i]) {
      dropCell(tokens, pos, edits);
      continue;
    }
    const inline = tokens[pos + 1];
    const match = groupPattern.exec(inline.content);
    if (match) stripGroupPrefix(state, inline, match[0]);
  }
};

const setColgroup = (state, header, groupPattern, edits) => {
  const { tokens, Token } = state;
  const groups = [];
  for (let column = 0; column < header.first.length; column++) {
    const name = header.matches[column]?.[1].trim() ?? null;
    if (name === null) {
      const inline = tokens[header.first[column] + 1];
      removeStrongWrappers(state, inline, inline === header.anchor ? header.anchorWrapper : undefined);
    }
    const last = groups[groups.length - 1];
    if (name !== null && last?.name === name) last.span++;
    else groups.push({ name, span: 1, column });
  }
  header.rowMap = tokens[header.rowStart].map ?? tokens[header.start].map;

  if (groups.length < header.first.length) {
    const start = header.start;
    const insert = createColgroupTokens(Token, groups, tokens[start].level, header.rowMap);
    edits.push({ start, end: start, insert });
  }

  if (header.second) {
    updateHeaderRows(state, header, groups, groupPattern, edits);
    return;
  }
  const insert = createHeaderRows(state, header, groups);
  let start = header.rowStart;
  while (tokens[start - 1].type === 'text' && tokens[start - 1].content === '\n') start--;
  edits.push({ start, end: header.rowEnd, insert });
};

const processHeader = (state, start, opt, edits) => {
  const { tokens } = state;
  const header = { start, anchor: null, first: opt.groupPattern ? [] : null, count: 0 };
  let row = 0;
  let pos = start + 1;
  for (; pos < tokens.length; pos++) {
    const token = tokens[pos];
    if (token.type === 'thead_close' || token.type === 'table_close') break;
    if (token.type === 'th_open') {
      token.attrSet('scope', 'col');
      if (opt.matrix && !header.anchor) header.anchor = tokens[pos + 1];
    }
    if (!header.first) continue;

    if (token.type === 'tr_open') {
      row++;
      if (row === 1) header.rowStart = pos;
      if (row === 2) header.second = [];
    } else if (token.type === 'tr_close' && row === 1) {
      header.rowEnd = pos + 1;
      if (header.count < 2) header.first = null;
    } else if (token.type === 'th_open' && row >= 1 && row <= 2) {
      // Block content in multiline cells is not a th/inline/th triple.
      const inline = tokens[pos + 1];
      if (inline?.type !== 'inline' || tokens[pos + 2]?.type !== 'th_close') {
        header.first = null;
        continue;
      }
      if (row === 1) {
        const match = opt.groupPattern.exec(inline.content);
        if (match) {
          header.matches ??= [];
          header.matches[header.first.length] = match;
          header.count++;
        }
        header.first.push(pos);
      } else {
        header.second.push(pos);
      }
      pos += 2;
    }
  }
  header.end = pos;
  if (opt.matrix) {
    header.anchorWrapper = getStrongWrapper(header.anchor);
    header.matrix = header.anchor?.content === '' || header.anchorWrapper !== null;
  }
  if (header.first && header.rowEnd && header.second?.length !== 0) {
    setColgroup(state, header, opt.groupPattern, edits);
    // A group can replace the first cell with plain text or unwrap it.
    // Only a previously wrapped cell can expose another strong range.
    if (header.anchorWrapper) header.anchorWrapper = getStrongWrapper(header.anchor);
    if (opt.matrix && header.anchor.content === '') header.matrix = true;
  }
  return header;
};

const convertMatrix = (state, start, header) => {
  const tokens = state.tokens;
  const rows = [];
  let coveredRows = 0;
  let i = start + 1;
  for (; i < tokens.length; i++) {
    const type = tokens[i].type;
    if (type === 'tbody_close') break;
    if (type === 'table_close' || type === 'table_open') return i;
    if (type !== 'tr_open') continue;
    // A continuation row starts with the next column in MultiMarkdown.
    if (coveredRows > 0) {
      coveredRows--;
      continue;
    }
    const pos = i + 1;
    if (tokens[pos]?.type !== 'td_open' || tokens[pos + 1]?.type !== 'inline' ||
        tokens[pos + 2]?.type !== 'td_close') return i;
    const wrapper = getStrongWrapper(tokens[pos + 1]);
    if (!wrapper) return i;
    if (tokens[pos].attrs?.length) coveredRows = Number(tokens[pos].attrGet('rowspan') ?? 1) - 1;
    rows.push(pos, wrapper);
    i += 3; // Skip the td/inline/td triple just checked.
  }

  // Commit only after every row qualifies, reusing the recorded boundaries.
  if (rows.length && i < tokens.length) {
    if (header) removeStrongWrappers(state, header.anchor, header.anchorWrapper);
    for (let j = 0; j < rows.length; j += 2) {
      const pos = rows[j];
      tokens[pos].type = 'th_open';
      tokens[pos].tag = 'th';
      tokens[pos].attrSet('scope', 'row');
      tokens[pos + 2].type = 'th_close';
      tokens[pos + 2].tag = 'th';
      removeStrongWrappers(state, tokens[pos + 1], rows[j + 1]);
    }
  }
  return i;
};

const tableEx = (state, opt) => {
  const { tokens, Token } = state;
  const edits = opt.wrapper || opt.groupPattern ? [] : null;
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].type !== 'table_open') continue;

    const table = tokens[i];
    if (opt.wrapper) {
      const open = applyLevelAndMap(new Token('div_open', 'div', 1), table.level, table.map);
      open.attrPush(['class', 'table-wrapper']);
      edits.push({ start: i, end: i, insert: [open, createNewlineToken(Token, table.level + 1)] });
    }

    i++;
    let header;
    if (tokens[i]?.type === 'thead_open') {
      header = processHeader(state, i, opt, edits);
      i = header.end;
    }

    if (opt.matrix && (!header || header.matrix)) {
      while (i < tokens.length && tokens[i].type !== 'tbody_open' && tokens[i].type !== 'table_close') {
        i++;
      }
      if (tokens[i]?.type === 'tbody_open') {
        i = convertMatrix(state, i, header);
      }
    }

    // A multiline cell can contain another table. Only the outer close
    // has the same block level as this table_open.
    while (i < tokens.length) {
      if (tokens[i].type === 'table_close' && tokens[i].level === table.level) break;
      i++;
    }

    if (opt.wrapper && i < tokens.length) {
      const level = tokens[i].level;
      const close = applyLevelAndMap(new Token('div_close', 'div', -1), level);
      edits.push({ start: i + 1, end: i + 1, insert: [close, createNewlineToken(Token, level)] });
    }
  }
  if (edits) applyEdits(tokens, edits);
};

const defaultOptions = {
  matrix: true,
  wrapper: false,
  colgroup: false,
  colgroupWithNoAsterisk: false
};

const mditTableEx = (md, option) => {
  if (md[tableExPluginKey]) {
    throw new Error('@peaceroad/markdown-it-table-ex is already registered on this markdown-it instance. Create a separate markdown-it instance for different options.');
  }
  const { matrix, wrapper, colgroup, colgroupWithNoAsterisk } = {
    ...defaultOptions, ...(option && typeof option === 'object' ? option : {})
  };
  const groupPattern = colgroup && (colgroupWithNoAsterisk ? bareGroup : strongGroup);
  const opt = { matrix, wrapper, groupPattern };
  md.core.ruler.after('replacements', 'table-ex', state => tableEx(state, opt));
  Object.defineProperty(md, tableExPluginKey, { value: true });
};

export default mditTableEx;

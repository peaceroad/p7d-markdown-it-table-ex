# AGENTS.md

Table-ex reads group prefixes from the original header text. Matrix
conversion uses the strong tokens produced by the active inline parser.

## Entry points

- The plugin registers a core rule named `table-ex` after `replacements`.
  See `tableEx()` in `index.js`. It scans the token stream and applies:
  - `wrapper`: wraps each table in a `div.table-wrapper`.
  - `matrix`: converts the leftmost `td` cells into `th` when they are
    strong-wrapped.
  - `colgroup`: groups column headers and adds `<colgroup>` when a group
    spans multiple columns.

## Ownership and rule order

- Support both the built-in table rule and an explicitly registered
  `@peaceroad/markdown-it-multimd-table`. MultiMarkdown replaces the block
  rule. Table-ex consumes the resulting tokens once. Both installation
  orders must work.
- The application may select one attrs provider. Leave attribute parsing,
  filtering, cell visibility and span placement to the earlier rules.
  Keep a table ID on `table_open` when adding a wrapper. MultiMarkdown can
  emit a caption before the header even for a bottom caption. Insert a
  column group after the caption and before the header.
- MultiMarkdown owns `tableDiagnostics` and publishes
  `env.multimdTableDiagnostics` before table-ex runs. Preserve that field.
  An omitted continuation or an empty cell alone does not establish
  content loss. Leave reporting to the parser and logging to the caller.
- Keep `renderInline()` unchanged. For a combined render, inspect the
  tokens reaching `table-ex` after attrs and the active inline transforms.
  Do not infer the execution order of core rules from the order of `.use()`
  calls alone.

## Strong wrapper handling

- Keep table-ex independent of plugin registration and private rule names.
  The optional strong-ja plugin can affect the inline tokens. Group syntax
  stays the same with or without it.
- `getStrongWrapper()` checks the source `**...**` and returns the inner
  range bounded by parsed `strong_open` and `strong_close` tokens. Leave
  literal markers such as `** row **` untouched. An earlier rule can
  consume a trailing cell attribute and leave it in `inline.content`.
  Preserve the cell's attributes when converting `**r** {.row}`. Keep
  the strong element in `**r**{.row}` when it owns the class.
- `removeStrongWrappers()` uses that range to reuse children and adjust
  levels. Defer the inner scan for sibling ranges such as `**a**b**c**`
  until the cell is converted. Keep the compatibility reparse for them.

## Matrix behavior

- `processHeader()` sets `scope="col"` on all header cells even when all
  options are off. With `matrix` enabled it records the first cell.
  Matrix detection skips the body if this cell is neither
  empty nor strong-wrapped. A headerless table is eligible.
- `convertMatrix()` checks each distinct first-column cell in the first
  `tbody` before converting any of them to `th` with `scope="row"`.
  It skips rows already covered by that column's `rowspan`, since MultiMarkdown
  omits the cell for `^^`. Additional bodies stay unchanged.
- Matrix conversion runs only when `matrix` is enabled, even if `colgroup`
  rewrites the header structure.

## Colgroup behavior

- `processHeader()` collects matches during the scope pass only when
  `colgroup` is enabled. Require at least two matching cells in the first
  header row. Stop tracking group positions if this threshold is missed.
  Merge adjacent equal names across both syntaxes and emit
  `<colgroup>` only if a name spans multiple columns.
- Select `groupPattern` once at registration. Both header rows use it on
  `inline.content`. Match 0 is the complete prefix and capture 1 is the name.
  `colgroupWithNoAsterisk` selects only plain names and has no effect without
  `colgroup`.
- An ASCII colon requires an ASCII space before a label in both
  `**head**: word` and `**head:** word`. Keep standalone `**head:**` for
  existing two-row headers. A full-width colon permits optional whitespace
  in `**キー**：ワード` and `**キー：**ワード`. Apply the same spacing rules
  to plain names. Ignore adjacent strong delimiter runs such as
  `**料理：****A**`.
- Count only visible header cells. Never reparse the retained
  `inline.content` of a hidden cell. Do not convert block content in a
  multiline header as a simple `th_open` / `inline` / `th_close` triple.
- In `setColgroup()`, a group's span counts physical columns, while its
  cell count controls deletions. `matchSecondRow()` checks the widths
  before any structural edit. Skip slots already occupied by an ungrouped
  header's rowspan. Reject a named group crossing rows or an incompatible
  second row. `spanHeaderRows()` handles ungrouped headers in both paths.
- `createHeaderRows()` moves the original cell tokens into two new rows
  so alignment, metadata, and inline transformations survive. With an
  existing second row, `updateHeaderRows()` sets `colspan` and `rowspan`
  and strips recognized prefixes from grouped cells in that row.
- `stripGroupPrefix()` reuses parsed children when the prefix matches the
  token boundary. Reparse ambiguous prefixes only. Check reference budget,
  linkify, and typographer when changing this path.
- Structural edits use the original token positions. `applyEdits()` takes
  disjoint edits in source order and preserves the document array. Small
  edits use native splice. Merge contiguous cell deletions. For batches,
  compact only shrinking ranges from the left, keep the existing slots for
  growing headers and expand from the right. Preserve adjacent wrappers.

## Synthetic token metadata

- Inserted wrapper and colgroup/header tokens receive level/map metadata
  comparable to `markdown-it-multimd-table`'s table tokens:
  - `div.table-wrapper` inherits the table level and opening map.
  - Generated `<colgroup>` tokens use the table-child level and the
    nearest header-row map.
  - Generated two-row header `tr`/`th`/`inline` tokens use the existing
    `thead`/row/cell level pattern and inherit source header maps.
- Existing table subtree levels are not rewritten when adding the wrapper;
  this avoids broad token churn and keeps HTML output compatibility.

## Options and registration

- `matrix` defaults to `true`. The other public options (`wrapper`,
  `colgroup`, and `colgroupWithNoAsterisk`) default to `false`.
- The plugin is registered at most once per `markdown-it` instance. Reusing
  the same instance with different table-ex options is intentionally rejected;
  create a separate `markdown-it` instance for another option set.

## Tests

- `npm test` runs both `test/test.js` and `test/integration.js`. Use
  `npm run test:integration` to isolate the companion-plugin cases.
- Run the integration cases without attrs, with
  `@peaceroad/markdown-it-attrs`, and with upstream `markdown-it-attrs`,
  using separate parsers. Include a table followed by an attribute line
  with and without a blank line. Verify the owning token, visible HTML
  and any `errorHandler` calls. Equivalent attributes can arrive in
  different orders when span resolution is deferred.
- Tests normally load the installed MultiMarkdown package. When both
  repositories change, also test the two working implementations together
  and verify the packed entry points. A local build and a registry package
  can report the same version. See `docs/markdown-it-multimd-table.md`.
- `test/test.js` runs multiple fixtures with different plugin options.
- `test/examples_strongja.txt` checks complex inline content and compact
  full-width group prefixes with strong-ja enabled.
- `test/examples_colgroup.txt` covers existing two-row headers and mixed
  colon positions in adjacent cells with the same name.
- `test/examples_colgroup_with_no_asterisk.txt` includes
  `colgroupWithNoAsterisk` edge cases, including `foods:hh1` (no space,
  no group) and multi-row full-width-colon grouping.
- `test/examples_wrapper_colgroup.txt` validates `wrapper + colgroup`
  interaction so `<colgroup>` is inserted inside `<table>`.
- `test/examples_matrix_off.txt` and
  `test/examples_matrix_off_colgroup.txt` validate that `matrix: false`
  keeps body first-column `**...**` as `td` (no row-header conversion),
  including when `colgroup` is enabled.
- `test/examples_matrix_off_wrapper_colgroup.txt` extends the same
  guarantee to `matrix: false + wrapper + colgroup`.
- Direct assertions in `test/test.js` cover duplicate registration,
  literal markers, disabled emphasis, parsed child reuse, wide existing
  two-row headers, preserved inline syntax after group-prefix stripping, and
  representative synthetic token `level`/`map` metadata. They also exercise
  all 16 boolean combinations of the four public options without strong-ja
  and with strong-ja registered before or after table-ex. Keep positive and
  negative cases for both colon positions and for plain names. Exercise
  both single and existing two-row headers. Check that a late matrix
  rejection skips inner scans and a growing header moves the body once.

## Performance checks

- `npm run benchmark` checks the rendered structure before timing the
  table-ex rule and the full render separately. With multibody enabled,
  separate independent tables with two blank lines.
- Both wide cases use 20 tables with 80 grouped columns plus one leading
  column per table. One generates a second row from starred prefixes.
  The other starts with two rows and uses `colgroupWithNoAsterisk`.
  Compare each case with its own baseline, since the inputs and options differ.
- When a small timing difference merits investigation, also measure one
  table with the same options and inline markup. Label batch totals and
  single-table timings separately. Keep timing thresholds out of `npm test`.

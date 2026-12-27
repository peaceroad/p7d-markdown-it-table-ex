# p7d-markdown-it-table-ex

Table-ex adds row headers, table wrappers, and grouped column headers to
markdown-it tables. It sets `scope="col"` on column headers.

- `matrix` defaults to `true` and converts marked cells to row headers.
- `wrapper` defaults to `false` and adds a `div.table-wrapper` around each table.
- `colgroup` defaults to `false` and enables grouped column headers.
- `colgroupWithNoAsterisk` defaults to `false` and selects plain group names
  when `colgroup` is enabled.

Table-ex works with markdown-it's built-in table rule. For headerless
tables, multiple bodies, multiline cells or pipe-based spans, install
[`@peaceroad/markdown-it-multimd-table`](https://www.npmjs.com/package/%40peaceroad%2Fmarkdown-it-multimd-table)
and enable the features you need.

## Use

```sh
npm install markdown-it @peaceroad/markdown-it-table-ex @peaceroad/markdown-it-multimd-table
```

```js
import mdit from 'markdown-it'
import mditMultimdTable from '@peaceroad/markdown-it-multimd-table'
import mditTableEx from '@peaceroad/markdown-it-table-ex'

const md = mdit()
  .use(mditMultimdTable, { headerless: true, multiline: true, rowspan: true })
  .use(mditTableEx)
```

Register each plugin once, in either order, and reuse `md` across renders.
MultiMarkdown replaces the block parser's `table` rule. Table-ex processes
the resulting tokens after inline parsing, so the parser runs only once.
The application controls the MultiMarkdown options. To use a different
set of table-ex options, create a separate markdown-it instance.

## Using strong-ja

`@peaceroad/markdown-it-strong-ja` is optional. You can register it before
or after table-ex. Table-ex reads group prefixes from the Markdown source,
so the same spacing rules apply with either setup. The inline parser still
controls which text is bold, including the markers used by `matrix`.

## Cell and table attributes

Register one attrs plugin if your Markdown uses attributes. The following
setup adds Japanese emphasis and CJK line handling. MultiMarkdown resolves
the spans before table-ex creates row and column headers.

```sh
npm install @peaceroad/markdown-it-attrs @peaceroad/markdown-it-strong-ja @peaceroad/markdown-it-cjk-breaks-mod
```

```js
import mdit from 'markdown-it'
import mditTableEx from '@peaceroad/markdown-it-table-ex'
import mditMultimdTable from '@peaceroad/markdown-it-multimd-table'
import attrs from '@peaceroad/markdown-it-attrs'
import strongJa from '@peaceroad/markdown-it-strong-ja'
import cjkBreaks from '@peaceroad/markdown-it-cjk-breaks-mod'

const parser = mdit()
  .use(mditTableEx, { wrapper: true, colgroup: true })
  .use(mditMultimdTable, { headerless: true, multiline: true, rowspan: true })
  .use(attrs)
  .use(strongJa)
  .use(cjkBreaks)
```

For example, this table has a row header covering two rows and a group
covering two columns.

```md
| | **Sales**: April | **Sales**: May |
| --- | --- | --- |
| **East** {.region} | 10 | 12 |
| ^^ | 22 ||
{#report}
```

The ID belongs to `table`. The first body cell becomes a `th` with
`scope="row"`, `class="region"` and `rowspan="2"`. The cell containing
`22` spans both months. For a two-column cell that continues vertically,
write `| ^^ ||` in those same two columns. A space between the pipes
creates a separate blank cell.

Use a blank line before a standalone `{#report}` to target the table
with either block parser. Without the blank line, the native markdown-it
table rule can read the attribute line as a body row. MultiMarkdown ends
the table at that line. The wrapper keeps its own class.

A space in `**Name** {.key}` puts the class on the cell. When the visible
content qualifies for matrix conversion, the class follows the cell to
`th`. In `**Name**{.key}` the class belongs to the strong element, so
table-ex keeps it intact. A caption inside the table precedes any generated
column group and does not change matrix eligibility.

The integration tests use markdown-it 15.2.1, strong-ja 0.12.0,
cjk-breaks-mod 0.2.2 and either `@peaceroad/markdown-it-attrs@5.0.1-p7d.2`
or `markdown-it-attrs@5.0.1`. To use the upstream provider, install it
and change the attrs import to `import attrs from 'markdown-it-attrs'`.

**Version note.** The published MultiMarkdown `4.2.3-p7d.3` can lose the
cell containing `5` in `| e | 5 ||` with upstream attrs. The combined
span examples assume the updated MultiMarkdown implementation with the
attrs compatibility rules. Table-ex respects cell visibility established
by the parser. The [integration notes](docs/markdown-it-multimd-table.md#choosing-an-attrs-provider)
compare both attrs providers and explain how to collect reports of hidden
content with MultiMarkdown's `tableDiagnostics` option.

## Extended notation

### matrix

The top-left header cell must be empty or use `**...**` parsed as bold
text. Headerless tables also qualify. If every row in the first `tbody`
starts with a similarly marked cell, table-ex turns those cells into
`<th scope="row">` and removes the outer markers. Literal markers such as
`** row **` leave the body unchanged.

A first-column cell spanning multiple rows counts once. In continuation
rows marked with `^^`, the second column keeps its original role.
Additional `tbody` sections stay unchanged. If any required cell contains
block content or lacks the strong wrapper, the first column keeps its
original cells. Set `matrix: false` to keep all body cells unchanged
while using wrappers or grouped headers.

```
[Markdown]
|         | hh1  | hh2  |
| ------- | ---- | ---- |
| **vh1** |  11  |  12  |
| **vh2** |  21  |  22  |
[HTML]
<table>
<thead>
<tr>
<th scope="col"></th>
<th scope="col">hh1</th>
<th scope="col">hh2</th>
</tr>
</thead>
<tbody>
<tr>
<th scope="row">vh1</th>
<td>11</td>
<td>12</td>
</tr>
<tr>
<th scope="row">vh2</th>
<td>21</td>
<td>22</td>
</tr>
</tbody>
</table>

[Markdown]
| **hh0** | hh1  | hh2  |
| ------- | ---- | ---- |
| **vh1** |  11  |  12  |
| **vh2** |  21  |  22  |
[HTML]
<table>
<thead>
<tr>
<th scope="col">hh0</th>
<th scope="col">hh1</th>
<th scope="col">hh2</th>
</tr>
</thead>
<tbody>
<tr>
<th scope="row">vh1</th>
<td>11</td>
<td>12</td>
</tr>
<tr>
<th scope="row">vh2</th>
<td>21</td>
<td>22</td>
</tr>
</tbody>
</table>
```

### wrapper

Enable `wrapper` to wrap each table in `<div class="table-wrapper">`.

```js
const md = mdit({ html: true }).use(mditMultimdTable, {
    headerless: true,
    multiline: true,
    rowspan: true,
  }).use(mditTableEx, {
    wrapper: true,
  })
```

You can apply `overflow-x: auto` to `.table-wrapper` in your CSS for horizontal scrolling on narrow screens.

```
[Markdown]
| hh0 | hh1  | hh2  |
| --- | ---- | ---- |
| vh1 |  11  |  12  |
| vh2 |  21  |  22  |
[HTML]
<div class="table-wrapper">
<table>
<thead>
<tr>
<th scope="col">hh0</th>
<th scope="col">hh1</th>
<th scope="col">hh2</th>
</tr>
</thead>
<tbody>
<tr>
<td>vh1</td>
<td>11</td>
<td>12</td>
</tr>
<tr>
<td>vh2</td>
<td>21</td>
<td>22</td>
</tr>
</tbody>
</table>
</div>
```

### colgroup

Enable `colgroup` to split a header cell into a group name and a label.

```js
const md = mdit({ html: true }).use(mditMultimdTable, {
    headerless: true,
    multiline: true,
    rowspan: true,
  }).use(mditTableEx, {
    colgroup: true,
  })
```

Start the cell with a group name in `**`. Put the colon immediately before
or after the closing `**`.

- With an ASCII colon, insert at least one ASCII space before the label,
  as in `**head**: word` or `**head:** word`. The compact forms
  `**head**:word`, `**head:**word` and `**キー:**ワード` stay ordinary
  headers, even if the inline parser renders the name in bold.
- With a full-width colon, the space is optional. Adjacent cells
  `**キー：**ワード` and `**キー**：意味` share the heading `キー`
  above the labels `ワード` and `意味`.
- In an existing two-row header you can still write `**head:**` on the
  first row and put the labels on the second row.

At least two visible cells in the first header row must use group notation.
A hidden header contributes neither a label nor a column to the group.
Table-ex creates a second header row or uses the existing second row,
removing recognized prefixes from its grouped cells. Adjacent cells with
the same group name share a heading, even when they use different forms.
Table-ex adds a `<colgroup>` only when a group spans multiple columns.
A group counts all columns covered by its cells, including those merged
with `||`. For two existing header rows, table-ex skips positions already
covered by `^^` and leaves incompatible layouts ungrouped.
Ungrouped cells span both rows. If you already use bold labels followed
by colons and want to keep them in one row, write `**head** : word`
with a space before the colon or leave `colgroup` disabled.

With `linkify` enabled, leave a space before an email address, as in
`**連絡先**： a@example.org`. Automatic links are detected before table-ex
removes the group prefix.

```
[Markdown]
| hh0 | **group**: hh1 | **group**: hh2 | **group2**: hh1 | **group2**: hh2 |
| --- | ---- | ---- | ---- | ---- |
| vh1 |  11  |  12  | 13  |  14  |
| vh2 |  21  |  22  | 23  |  24  |
[HTML]
<table>
<colgroup>
<col>
<col span="2">
<col span="2">
</colgroup>
<thead>
<tr>
<th rowspan="2" scope="col">hh0</th>
<th colspan="2" scope="col">group</th>
<th colspan="2" scope="col">group2</th>
</tr>
<tr>
<th scope="col">hh1</th>
<th scope="col">hh2</th>
<th scope="col">hh1</th>
<th scope="col">hh2</th>
</tr>
</thead>
<tbody>
<tr>
<td>vh1</td>
<td>11</td>
<td>12</td>
<td>13</td>
<td>14</td>
</tr>
<tr>
<td>vh2</td>
<td>21</td>
<td>22</td>
<td>23</td>
<td>24</td>
</tr>
</tbody>
</table>
```

#### colgroup with no asterisk

Set `colgroupWithNoAsterisk` to recognize only plain group names.

```js
const md = mdit({ html: true }).use(mditMultimdTable, {
    headerless: true,
    multiline: true,
    rowspan: true,
  }).use(mditTableEx, {
    colgroup: true,
    colgroupWithNoAsterisk: true,
  })
```

This option takes effect only with `colgroup: true`. Use `foods: hh1`
with at least one ASCII space after `:`, or `料理：hh1` with an optional
space after `：`. In this mode, both `**foods**: hh1` and `**foods:** hh1`
remain ordinary headers.

```
[Markdown]
| hh0 | foods: hh1  | foods: hh2  | drinks: hh1  | drinks: hh2  |
| --- | ---- | ---- | ---- | ---- |
| vh1 |  11  |  12  | 13  |  14  |
| vh2 |  21  |  22  | 23  |  24  |
[HTML]
<table>
<colgroup>
<col>
<col span="2">
<col span="2">
</colgroup>
<thead>
<tr>
<th rowspan="2" scope="col">hh0</th>
<th colspan="2" scope="col">foods</th>
<th colspan="2" scope="col">drinks</th>
</tr>
<tr>
<th scope="col">hh1</th>
<th scope="col">hh2</th>
<th scope="col">hh1</th>
<th scope="col">hh2</th>
</tr>
</thead>
<tbody>
<tr>
<td>vh1</td>
<td>11</td>
<td>12</td>
<td>13</td>
<td>14</td>
</tr>
<tr>
<td>vh2</td>
<td>21</td>
<td>22</td>
<td>23</td>
<td>24</td>
</tr>
</tbody>
</table>
```

# p7d-markdown-it-table-ex

Table-ex adds row headers, table wrappers, and grouped column headers to
markdown-it tables. It sets `scope="col"` on column headers.

- `matrix` defaults to `true` and converts marked cells to row headers.
- `wrapper` defaults to `false` and adds a `div.table-wrapper` around each table.
- `colgroup` defaults to `false` and enables grouped column headers.
- `colgroupWithNoAsterisk` defaults to `false` and selects plain group names
  when `colgroup` is enabled.

Use this plugin together with
[`@peaceroad/markdown-it-multimd-table`](https://www.npmjs.com/package/%40peaceroad%2Fmarkdown-it-multimd-table),
configured with the options `headerless`, `multiline`, and `rowspan`.

## Use

```js
import mdit from 'markdown-it'
import mditMultimdTable from '@peaceroad/markdown-it-multimd-table'
import mditTableEx from '@peaceroad/markdown-it-table-ex'

const md = mdit({ html: true }).use(mditMultimdTable, {
    headerless: true,
    multiline: true,
    rowspan: true,
  }).use(mditTableEx)
```

Register both plugins once and reuse `md` across renders. MultiMarkdown
replaces the block parser's `table` rule. Table-ex processes its tokens
after inline parsing, so the two calls do not parse the table twice.
The application controls the MultiMarkdown options. To use a different
set of table-ex options, create a separate markdown-it instance.

## Using strong-ja

`@peaceroad/markdown-it-strong-ja` is optional. You can register it before
or after table-ex. Table-ex reads group prefixes from the Markdown source,
so the same spacing rules apply with either setup. The inline parser still
controls which text is bold, including the markers used by `matrix`.

## Extended notation

### matrix

The top-left header cell must be empty or use `**...**` parsed as bold
text. Headerless tables also qualify. If every row in the first `tbody`
starts with a similarly marked cell, table-ex turns those cells into
`<th scope="row">` and removes the outer markers. Literal markers such as
`** row **` leave the body unchanged.

A first-column cell spanning multiple rows counts once. In continuation
rows marked with `^^`, the second column keeps its original role.
Additional `tbody` sections stay unchanged.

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

At least two cells in the first header row must use group notation.
Table-ex creates a second header row or uses the existing second row,
removing recognized prefixes from its grouped cells. Adjacent cells with
the same group name share a heading, even when they use different forms.
Table-ex adds a `<colgroup>` only when a group spans multiple columns.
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

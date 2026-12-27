# `@peaceroad/markdown-it-multimd-table`

[`@peaceroad/markdown-it-multimd-table`](https://www.npmjs.com/package/@peaceroad/markdown-it-multimd-table)
is the MultiMarkdown table parser used to develop and test
`@peaceroad/markdown-it-table-ex` with markdown-it 15.

The development dependency starts at `4.2.3-p7d.3`. Check the resolved
package when comparing a published build and a working copy. The local
changes below were tested with markdown-it `15.2.1`.

## What each plugin does

1. MultiMarkdown recognizes table boundaries, captions and row groups.
   Adjacent pipes extend the preceding cell. A valid `^^` continues the
   cell immediately above with the same starting column and width.
2. The selected attrs plugin parses and filters the attributes. The
   updated MultiMarkdown implementation resolves mixed spans using
   the accepted attributes and the separator width. A merged header
   can have fewer `th` tokens than columns.
3. Table-ex uses the visible tokens to assign scopes, convert the first
   body column, group column headings and add the optional wrapper.
   Captions stay inside the table before the column group. Attribute
   order in HTML can change when span resolution is deferred.
4. In the combined setup, register table-ex, MultiMarkdown, one attrs
   provider, strong-ja and cjk-breaks-mod in that order. CJK line handling
   runs after the attribute pass. Verify the active core order when
   changing the companion versions.

## Span checks for the updated implementations

```md
| A || B |
| --- | --- | --- |
| x {colspan=2} | **y** | **extra** |
```

This is a three-column table. The first body cell covers two columns,
`y` remains bold in the third, and `extra` produces no text or markup.
Repeat with `| A {colspan=2} | B |` as the header, then add another
body after a blank line. Test each attrs provider separately. Without
attrs the brace syntax remains ordinary input.

## Choosing an attrs provider

With markdown-it `15.2.1` and published MultiMarkdown `4.2.3-p7d.3`,
switching the attrs package alone can change which cells reach table-ex.

- With a three-column header, `@peaceroad/markdown-it-attrs@5.0.1-p7d.2`
  keeps the merged cell in `| e | 5 ||`. Upstream `markdown-it-attrs@5.0.1`
  drops the `5`. In a headerless table, upstream can keep an extra cell
  after an explicit `colspan`.
- With the merged header and body shown above, the scoped attrs package
  can also hide `y` along with `extra`. Upstream keeps `y` in this example.

The updated MultiMarkdown parser preserves both valid cells and suppresses
the overflow in these cases with either provider. See the
[comparison of attrs providers](https://github.com/peaceroad/markdown-it-multimd-table/blob/package-p7d/docs/p7d.md#comparing-attrs-providers)
for the exact inputs, quoted text and following paragraphs.

To [report hidden content](https://github.com/peaceroad/markdown-it-multimd-table/blob/package-p7d/docs/p7d.md#reporting-hidden-content),
set `tableDiagnostics: true` on the updated MultiMarkdown plugin.
Pass an object as `env` to `md.render(source, env)`
and inspect `env.multimdTableDiagnostics`. The example above reports one
hidden cell on line 3. Table-ex preserves the diagnostics when converting
headers. Only the caller decides whether to log them.

With markdown-it's built-in table rule, a `rowspan` longer than the body
can trigger upstream's `tables tbody calculate` error handler. Reproduce
that case with attrs alone before assigning it to table-ex.

## Why the scoped package exists

Upstream `markdown-it-multimd-table@4.2.3` reads `md.utils.assign`, which was
removed in markdown-it 15. It therefore fails while registering the plugin.
The upstream release also has a multiline-header compaction bug that can omit
`thead_close`; once that section boundary is lost, table-ex cannot reliably
distinguish the header from the body.

The scoped package provides focused fixes for both problems while the upstream
changes are under review. It also publishes complete ESM, CommonJS, and
TypeScript entry points.

## Install and use with table-ex

To enable the MultiMarkdown extensions, install the parser alongside table-ex.

```sh
npm install markdown-it @peaceroad/markdown-it-multimd-table @peaceroad/markdown-it-table-ex
```

Register the two plugins in either order. Enable the parser options
`headerless`, `multiline`, and `rowspan` for the corresponding extensions.

```js
import MarkdownIt from 'markdown-it'
import multimdTable from '@peaceroad/markdown-it-multimd-table'
import tableEx from '@peaceroad/markdown-it-table-ex'

const md = new MarkdownIt({ html: true })
  .use(multimdTable, {
    headerless: true,
    multiline: true,
    rowspan: true,
  })
  .use(tableEx)
```

The parser is a development dependency in the table-ex repository because
table-ex does not import it at runtime. Applications must install and register
the parser explicitly as shown above.

## Changes relative to upstream 4.2.3

The original parser fixes include the following changes.

1. It uses `Object.assign` instead of the removed `md.utils.assign` helper,
   allowing registration with markdown-it 15 without patching the markdown-it
   instance.
2. It retains the compacted logical row token when processing multiline
   headers, preserving `thead_close` before `tbody_open`.

Its package-specific changes also:

- include `index.d.ts` in the published tarball;
- expose matching ESM, CommonJS, and TypeScript entry points;
- rebuild a clean `dist/` during packing; and
- verify the packed package through ESM, CommonJS, TypeScript, markdown-it 15,
  and table-ex consumer tests.

The package has no runtime dependencies.

## Verification

- `npm test` in table-ex runs the fixtures, option checks and integration
  tests. `npm run test:integration` runs only the companion cases.
  `npm run benchmark` checks the generated structure before timing.
- `npm test` in MultiMarkdown covers the block rule, spans and delegated
  attributes. `npm run test:package` rebuilds `dist/` and checks the
  packed module and type entries.
- Each test suite normally resolves the installed companion package.
  To check two working copies, pack each into a temporary directory and
  install both archives in the same consumer. Verify the resolved entry
  points. Keep any existing build output safe when packing.
- Capture HTML, token maps and levels, attribute owners, hidden children
  and attrs errors. Run once without attrs and once per provider, with
  both provider registration orders. Keep a case with a marker after a
  short row and one under a horizontally covered column.

### Historical verification

Release `4.2.3-p7d.1` passed these checks.

- all 56 upstream tests with 100% coverage;
- lint, documentation, and distribution builds;
- packed-package ESM, CommonJS, and TypeScript consumer checks;
- markdown-it 15 and table-ex integration tests;
- exact tarball inventory and production dependency audit checks; and
- GitHub Actions on Node.js 22.

The published npm package was additionally installed in a clean Node.js 24
consumer and passed ESM and CommonJS rendering smoke tests. Table-ex itself
uses the registry package directly in its fixtures, option-flow assertions,
strong-ja integration tests, and deterministic benchmarks.

## Upstream relationship

The two runtime fixes are proposed upstream as separate pull requests:

- [PR #83: support markdown-it 15](https://github.com/redbug312/markdown-it-multimd-table/pull/83)
- [PR #84: preserve section boundaries in multiline headers](https://github.com/redbug312/markdown-it-multimd-table/pull/84)

Fork-only package metadata, release policy, and table-ex-specific consumer
tests are intentionally excluded from those pull requests. Do not merge the
fork package branch wholesale into upstream.

If upstream publishes both fixes in a complete package, reassess whether
table-ex should return to the upstream package or continue using the scoped
fork. Review token output and table-ex compatibility before switching; do not
replace the dependency solely because a newer upstream version exists.

## Maintenance policy

- The scoped package is released from the fork's `package-p7d` branch.
- Every registry change requires a new version because published npm versions
  are immutable.
- Keep package metadata and build-policy changes separate from parser fixes.
- Re-run packed-package consumers against the registry artifact after each
  release.
- Re-run the complete table-ex suite and benchmarks before updating the
  development dependency in this repository.

Known upstream parser and performance issues, such as multi-backtick code-span
pipe handling and repeated scanning of rejected table candidates, should be
addressed as independent changes with dedicated regression or differential
tests. They are not part of `4.2.3-p7d.1`.

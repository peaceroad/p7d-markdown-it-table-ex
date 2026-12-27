import assert from 'node:assert/strict'
import MarkdownIt from 'markdown-it'
import multimd from '@peaceroad/markdown-it-multimd-table'
import attrs from '@peaceroad/markdown-it-attrs'
import upstream from 'markdown-it-attrs'
import strong from '@peaceroad/markdown-it-strong-ja'
import breaks from '@peaceroad/markdown-it-cjk-breaks-mod'
import tableEx from '../index.js'

const header = '| | **G**: A | **G**: B |\n| --- | --- | --- |\n'
const options = { wrapper: true, colgroup: true }
const multiOptions = { headerless: true, multiline: true, rowspan: true }
const onError = (error, pattern) => assert.fail(pattern + ': ' + error.message)

function parser(order, exOptions = options) {
  const md = new MarkdownIt()
  for (const plugin of order) {
    if (plugin === tableEx) md.use(plugin, exOptions)
    else if (plugin === multimd) md.use(plugin, multiOptions)
    else if (plugin === attrs || plugin === upstream) md.use(plugin, { errorHandler: onError })
    else if (plugin) md.use(plugin)
  }
  return md
}

for (const provider of [null, attrs, upstream]) {
  for (const tables of [[tableEx], [tableEx, multimd], [multimd, tableEx]]) {
    for (const order of [[...tables, provider, strong, breaks], [provider, ...tables, breaks, strong]]) {
      const md = parser(order)
      for (const gap of ['\n', '\n\n']) {
        const src = header + '| **row** | *x* | y |' + gap + '{#report .wide}'
        const tokens = md.parse(src, {})
        const html = md.renderer.render(tokens, md.options, {})
        // The native table rule accepts a pipe-free continuation as another row.
        const extraRow = !tables.includes(multimd) && gap === '\n'
        const owner = tokens.find(t => t.attrGet('id') === 'report')
        assert.equal(owner?.type, provider ? (extraRow ? 'td_open' : 'table_open') : undefined)
        assert.match(html, /^<div class="table-wrapper">\n<table[^>]*>\n<colgroup>/)
        assert.equal(html.includes('<th scope="row">row</th>'), !extraRow)
        assert.match(html, /<td><em>x<\/em><\/td>/)
        assert.equal(html.includes('{#report .wide}'), !provider)
        assert.equal(html.includes('<table id="report" class="wide">'), !!provider && !extraRow)
      }

      const src = header + '| **row** {rowspan=2} | *x* | y |\n| a | b | **overflow** |'
      const html = md.render(src)
      if (provider) {
        assert.match(html, /<th rowspan="2" scope="row">row<\/th>/)
        assert.doesNotMatch(html, /overflow|<strong>/)
        assert.match(html, /<td>a<\/td>\n<td>b<\/td>/)
        assert.match(md.render(header + '| **name**{.inline} | a | b |'), /<td><strong class="inline">name<\/strong><\/td>/)
      } else {
        assert.match(html, /<td><strong>row<\/strong> \{rowspan=2\}<\/td>/)
        assert.match(html, /<strong>overflow<\/strong>/)
      }
    }
  }
}

const md = parser([tableEx, multimd, attrs, strong, breaks])
const mixed = '| **key** {.corner} | **G**: A {.label} | **G**: B |\n| --- | --- | --- |\n' +
  '| **r** {.row} | 5 ||\n| ^^ | x {colspan=2} | **overflow** |\n\n| **s** | p | q |'
const mixedTokens = md.parse(mixed, {})
const html = md.renderer.render(mixedTokens, md.options, {})
// MultiMarkdown may resolve ^^ before or after the class is attached.
const rowHeader = mixedTokens.find(t => t.type === 'th_open' && t.attrGet('scope') === 'row')
assert.equal(rowHeader.attrGet('class'), 'row')
assert.equal(Number(rowHeader.attrGet('rowspan')), 2)
assert.match(html, /<th [^>]*class="corner"[^>]*>key<\/th>/)
assert.match(html, /<th class="label" scope="col">A<\/th>/)
assert.match(html, /<th [^>]*scope="row"[^>]*>r<\/th>\n<td colspan="2">5<\/td>/)
assert.match(html, /<td colspan="2">x<\/td>/)
assert.doesNotMatch(html, /overflow/)
assert.match(html, /<tbody>\n<tr>\n<td><strong>s<\/strong><\/td>/)
assert.doesNotMatch(parser([tableEx, multimd, attrs], { ...options, matrix: false }).render(mixed), /scope="row"/)

for (const caption of ['[Caption]\n', '\n[Caption]']) {
  const table = header.replace('| |', '| Name |') + '| **r** | a | b |'
  const result = md.render(caption.startsWith('[') ? caption + table : table + caption)
  assert.match(result, /<\/caption>\n<colgroup>/)
  assert.match(result, /<th rowspan="2" scope="col">Name<\/th>/)
  assert.doesNotMatch(result, /scope="row"/)
}

const wide = '| | **G**: A || **G**: B |\n| --- | --- | --- | --- |\n| **r** | a | b | c |'
const wideHtml = md.render(wide)
assert.match(wideHtml, /<col span="3">/)
assert.match(wideHtml, /<th colspan="3" scope="col">G<\/th>/)
assert.match(wideHtml, /<th colspan="2" scope="col">A<\/th>/)

const twoRows = '| Key | **G:** || **G:** |\n| ^^ | A | B | C |\n| --- | --- | --- | --- |'
const grouped = md.render(twoRows)
assert.match(grouped, /<th colspan="3" scope="col">G<\/th>/)
assert.match(grouped, /<th scope="col">A<\/th>\n<th scope="col">B<\/th>\n<th scope="col">C<\/th>/)
assert.doesNotMatch(md.render(twoRows.replace('A | B', 'A')), /<colgroup>/)

const formatted = '| | **a _b_:** *x* {.label} | **a _b_**: y |\n| --- | --- | --- |\n' +
  '| **r** {title="foo bar"} | a | b |'
assert.match(md.render(formatted), /<th class="label" scope="col"><em>x<\/em><\/th>/)
const tokens = md.parse(formatted, {})
const row = tokens.findIndex(t => t.attrGet('scope') === 'row')
assert.equal(tokens[row].attrGet('title'), 'foo bar')
assert.equal(tokens[row + 1].content, 'r')

const noMatrix = parser([tableEx, multimd, attrs, strong, breaks], { ...options, matrix: false })
for (const value of ['**a** __b__', '**a** is **b** {.x}', '**a** {title="foo** bar"}']) {
  const src = header + '| ' + value + ' | a | b |'
  assert.equal(md.render(src), noMatrix.render(src))
}
console.log('Table and attribute integration passed.')

import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import mdit from 'markdown-it'
import mditMultimdTable from '@peaceroad/markdown-it-multimd-table'

import mditTableEx from '../index.js'

const multimdOptions = {
  headerless: true,
  multiline: true,
  rowspan: true,
}

const makeTable = (rows, grouped = false) => {
  let source = grouped
    ? '| **h0** | **group:** h1 | **group:** h2 |\n'
    : '| **h0** | h1 | h2 |\n'
  source += '| --- | --- | --- |\n'
  for (let i = 0; i < rows; i++) {
    source += `| **r${i}** | ${i} | ${i + 1} |\n`
  }
  return source
}

// With multibody enabled, one blank line starts a new tbody in the same table.
const makeTables = (count, rows, grouped) => Array(count).fill(makeTable(rows, grouped)).join('\n\n')

const makeWideTable = (twoRows = false) => {
  const cells = ['[link](url)', '*italic*', '`code`', 'abc']
  const prefix = twoRows ? 'g: ' : '**g**: '
  const labels = Array.from({ length: 80 }, (_, index) => prefix + cells[index % cells.length])
  const row = values => '| ' + values.join(' | ') + ' |\n'
  const groups = twoRows ? row(['**h**', ...Array(80).fill('g：')]) : ''
  return groups + row(['**h**', ...labels]) + row(Array(81).fill('---')) +
    row(['**r**', ...Array(80).fill('a')])
}

const cases = [
  {
    name: 'matrix: one table, 2,000 body rows',
    options: { matrix: true },
    source: makeTable(2000),
    tables: 1,
    rowHeaders: 2000,
  },
  {
    name: 'wrapper: 1,000 small tables',
    options: { matrix: false, wrapper: true },
    source: makeTables(1000, 1),
    tables: 1000,
    rowHeaders: 0,
  },
  {
    name: 'colgroup: 20 tables, 80 grouped columns with inline markup',
    options: { matrix: true, wrapper: true, colgroup: true },
    source: Array(20).fill(makeWideTable()).join('\n\n'),
    tables: 20,
    rowHeaders: 20,
    groupWidth: 80,
  },
  {
    name: 'colgroupWithNoAsterisk: 20 two-row headers, 80 grouped columns',
    options: { matrix: false, colgroup: true, colgroupWithNoAsterisk: true },
    source: Array(20).fill(makeWideTable(true)).join('\n\n'),
    tables: 20,
    rowHeaders: 0,
    groupWidth: 80,
  },
  {
    name: 'all features: 40 tables, 100 body rows',
    options: { matrix: true, wrapper: true, colgroup: true },
    source: makeTables(40, 100, true),
    tables: 40,
    rowHeaders: 4000,
  },
]

const median = (values) => {
  const sorted = values.slice().sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

for (const benchmarkCase of cases) {
  const md = mdit()
    .use(mditMultimdTable, multimdOptions)
    .use(mditTableEx, benchmarkCase.options)

  let ruleStart
  let ruleTime
  md.core.ruler.before('table-ex', 'start-timer', () => { ruleStart = performance.now() })
  md.core.ruler.after('table-ex', 'stop-timer', () => { ruleTime = performance.now() - ruleStart })

  const { source, options, tables, rowHeaders, groupWidth } = benchmarkCase
  const html = md.render(source)
  assert.equal(html.match(/<table>/g)?.length, tables)
  assert.equal(html.match(/<div class="table-wrapper">/g)?.length ?? 0, options.wrapper ? tables : 0)
  assert.equal(html.match(/<colgroup>/g)?.length ?? 0, options.colgroup ? tables : 0)
  assert.equal(html.match(/<th scope="row">/g)?.length ?? 0, rowHeaders)

  if (groupWidth) {
    assert.equal(html.split(` colspan="${groupWidth}"`).length - 1, tables)
    assert.equal(html.match(/<em>italic<\/em>/g)?.length, tables * groupWidth / 4)
  }

  for (let i = 0; i < 5; i++) md.render(source)

  const samples = []
  const ruleSamples = []
  for (let i = 0; i < 21; i++) {
    const start = performance.now()
    md.render(source)
    samples.push(performance.now() - start)
    ruleSamples.push(ruleTime)
  }

  console.log(
    `${benchmarkCase.name}: ${median(samples).toFixed(2)} ms ` +
    `(min ${Math.min(...samples).toFixed(2)}, max ${Math.max(...samples).toFixed(2)}), ` +
    `table-ex ${median(ruleSamples).toFixed(2)} ms`
  )
}

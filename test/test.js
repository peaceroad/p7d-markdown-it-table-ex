import assert from 'assert'
import fs from 'fs'
import mdit from 'markdown-it'
import mditFigureWithPCaption from '@peaceroad/markdown-it-figure-with-p-caption'
import mditMultimdTable from '@peaceroad/markdown-it-multimd-table'
import mditStrongJa from '@peaceroad/markdown-it-strong-ja'

import mditTableEx from '../index.js'

const multimdOptions = {
  headerless: true,
  multiline: true,
  rowspan: true,
}

const createMd = options => mdit({ html: true })
  .use(mditMultimdTable, multimdOptions)
  .use(mditTableEx, options)

const fixtures = {
  examples: createMd(),
  examples_matrix_off: createMd({ matrix: false }),
  examples_matrix_off_colgroup: createMd({ matrix: false, colgroup: true }),
  examples_matrix_off_wrapper_colgroup: createMd({ matrix: false, wrapper: true, colgroup: true }),
  examples_wrapper: createMd({ wrapper: true }),
  examples_wrapper_with_caption: mdit({ html: true })
    .use(mditFigureWithPCaption)
    .use(mditMultimdTable, multimdOptions)
    .use(mditTableEx, { wrapper: true }),
  examples_wrapper_colgroup: createMd({ wrapper: true, colgroup: true }),
  examples_colgroup: createMd({ colgroup: true }),
  examples_colgroup_with_no_asterisk: createMd({ colgroup: true, colgroupWithNoAsterisk: true }),
  examples_strongja: createMd({ colgroup: true }).use(mditStrongJa),
}

const runFixtures = (name, md) => {
  const source = fs.readFileSync(new URL(`./${name}.txt`, import.meta.url), 'utf8')
    .replace(/\r\n/g, '\n').trim()
  const examples = source.split(/\n*\[Markdown\]\n/).slice(1)
  assert.ok(examples.length, `No examples in ${name}`)
  for (const [index, example] of examples.entries()) {
    const label = `${name} #${index + 1}`
    const parts = example.split(/\n+\[HTML[^\]]*\]\n/)
    assert.strictEqual(parts.length, 2, `Expected one HTML block in ${label}`)
    assert.strictEqual(md.render(parts[0]), parts[1] + '\n', label)
  }
  console.log(`${name} passed (${examples.length})`)
}

const runDirectAssertions = () => {
  const mdMultimd = mdit({ html: true })
  assert.strictEqual(mdMultimd.utils.assign, undefined)
  mdMultimd.use(mditMultimdTable, multimdOptions)
  assert.strictEqual(
    mdMultimd.utils.assign,
    undefined,
    'the multimd-table plugin must not mutate md.utils'
  )

  assert.throws(
    () => mdit({ html: true }).use(mditTableEx).use(mditTableEx),
    /already registered/
  )

  const mdDefault = createMd()

  assert.strictEqual(
    mdDefault.render(`| **h**h**0** | hh1 |
| --- | --- |
| **v**h**1** | 11 |
`),
    `<table>
<thead>
<tr>
<th scope="col">h<strong>h</strong>0</th>
<th scope="col">hh1</th>
</tr>
</thead>
<tbody>
<tr>
<th scope="row">v<strong>h</strong>1</th>
<td>11</td>
</tr>
</tbody>
</table>
`
  )

  assert.strictEqual(
    mdDefault.render(`| **a** c ** | hh1 |
| --- | --- |
| **x** c ** | 11 |
`),
    `<table>
<thead>
<tr>
<th scope="col"><strong>a</strong> c **</th>
<th scope="col">hh1</th>
</tr>
</thead>
<tbody>
<tr>
<td><strong>x</strong> c **</td>
<td>11</td>
</tr>
</tbody>
</table>
`
  )

  const mdWrapperForTokens = createMd({ wrapper: true })
  const wrapperTokens = mdWrapperForTokens.parse(`| h1 | h2 |
| --- | --- |
| a | b |
`, {})
  assert.strictEqual(wrapperTokens[0].type, 'div_open')
  assert.strictEqual(wrapperTokens[0].level, 0)
  assert.deepStrictEqual(wrapperTokens[0].map, [0, 3])

  const mdColgroupForTokens = createMd({ colgroup: true })
  const colgroupTokens = mdColgroupForTokens.parse(`| h0 | **g:** h1 | **g:** h2 |
| --- | --- | --- |
| a | b | c |
`, {})
  const colgroupOpen = colgroupTokens.find(token => token.type === 'colgroup_open')
  const generatedTr = colgroupTokens.find(token => token.type === 'tr_open')
  const generatedTh = colgroupTokens.find(token => token.type === 'th_open')
  assert.strictEqual(colgroupOpen.level, 1)
  assert.deepStrictEqual(colgroupOpen.map, [0, 1])
  assert.strictEqual(generatedTr.level, 2)
  assert.deepStrictEqual(generatedTr.map, [0, 1])
  assert.strictEqual(generatedTh.level, 3)
  assert.deepStrictEqual(generatedTh.map, [0, 1])

  const mdFastUnwrap = createMd()
  const originalInlineParse = mdFastUnwrap.inline.parse
  let inlineParseCalls = 0
  mdFastUnwrap.inline.parse = function (...args) {
    inlineParseCalls++
    return originalInlineParse.apply(this, args)
  }
  assert.match(
    mdFastUnwrap.render(`| **h0** | h1 |
| --- | --- |
| **r0** | x |
`),
    /<th scope="row">r0<\/th>/
  )
  assert.strictEqual(
    inlineParseCalls,
    4,
    'exact strong wrappers should reuse parsed children instead of reparsing them'
  )

  assert.strictEqual(
    mdColgroupForTokens.render(`| h0 | **g:** *h1* | **g:** \`h2\` |
| --- | --- | --- |
| a | b | c |
`),
    `<table>
<colgroup>
<col>
<col span="2">
</colgroup>
<thead>
<tr>
<th rowspan="2" scope="col">h0</th>
<th colspan="2" scope="col">g</th>
</tr>
<tr>
<th scope="col"><em>h1</em></th>
<th scope="col"><code>h2</code></th>
</tr>
</thead>
<tbody>
<tr>
<td>a</td>
<td>b</td>
<td>c</td>
</tr>
</tbody>
</table>
`
  )

  const multirowInlineHtml = mdColgroupForTokens.render(`| h0 | **g:** | **g:** |
| h0 | **g:** *h1* | **g:** \`h2\` |
| --- | --- | --- |
| a | b | c |
`)
  assert.match(multirowInlineHtml, /<th scope="col"><em>h1<\/em><\/th>/)
  assert.match(multirowInlineHtml, /<th scope="col"><code>h2<\/code><\/th>/)
  assert.doesNotMatch(multirowInlineHtml, /<strong>g:<\/strong>/)

  const groupWidth = 64
  const wideFirstHeader = ['h0', ...Array(groupWidth).fill('**g:**')]
  const wideSecondHeader = ['h0', ...Array.from({ length: groupWidth }, (_, i) => `**g:** h${i}`)]
  const wideSeparator = Array(groupWidth + 1).fill('---')
  const wideBody = Array(groupWidth + 1).fill('v')
  const wideMarkdown = [
    `| ${wideFirstHeader.join(' | ')} |`,
    `| ${wideSecondHeader.join(' | ')} |`,
    `| ${wideSeparator.join(' | ')} |`,
    `| ${wideBody.join(' | ')} |`,
  ].join('\n')
  const wideTokens = mdColgroupForTokens.parse(wideMarkdown, {})
  const wideTheadOpen = wideTokens.findIndex(token => token.type === 'thead_open')
  const wideTheadClose = wideTokens.findIndex(token => token.type === 'thead_close')
  const wideTheadTokens = wideTokens.slice(wideTheadOpen, wideTheadClose + 1)
  const wideGroupCell = wideTheadTokens.find(token =>
    token.type === 'th_open' && token.attrGet('colspan') === groupWidth.toString()
  )
  assert.ok(wideGroupCell)
  assert.strictEqual(
    wideTheadTokens.filter(token => token.type === 'th_open').length,
    groupWidth + 2
  )

  for (const preset of ['default', 'commonmark', 'zero']) {
    assert.doesNotThrow(() => mdit(preset).use(mditTableEx).render('text'))
  }
}

const testOptionFlows = () => {
  const kana = '| 項目 | **キー：**ワード | **キー**：意味 |\n| --- | --- | --- |\n'
  const source = (prefix, a, b) =>
    `| **h** | ${prefix}${a} | ${prefix}${b} |\n| --- | --- | --- |\n| **r** | x | y |\n`
  for (let mask = 0; mask < 16; mask++) {
    const matrix = Boolean(mask & 1)
    const wrapper = Boolean(mask & 2)
    const colgroup = Boolean(mask & 4)
    const bare = Boolean(mask & 8)
    const options = { matrix, wrapper, colgroup, colgroupWithNoAsterisk: bare }

    for (const order of ['none', 'before', 'after']) {
      const md = mdit().use(mditMultimdTable, multimdOptions)
      if (order === 'before') md.use(mditStrongJa)
      md.use(mditTableEx, options)
      if (order === 'after') md.use(mditStrongJa)

      const mixed = md.render(kana)
      assert.strictEqual(mixed.includes('<th colspan="2" scope="col">キー</th>'), colgroup && !bare)
      if (colgroup && !bare) {
        assert.ok(mixed.includes('<th scope="col">ワード</th>\n<th scope="col">意味</th>'))
      }

      // Existing two-row headers select the same syntax as generated ones.
      for (const [top, prefix, plain] of [['**g:**', '**g**: ', false], ['g：', 'g: ', true]]) {
        const src = `| **h** | ${top} | ${top} |\n| h | ${prefix}*a* | ${prefix}b |\n` +
          '| --- | --- | --- |\n| **r** | x | y |\n'
        const html = md.render(src)
        const grouped = colgroup && bare === plain
        const label = JSON.stringify({ ...options, order, top })
        assert.strictEqual(html.includes('<colgroup>'), grouped, label)
        assert.strictEqual(html.includes('<th scope="col"><em>a</em></th>'), grouped, label)
        assert.strictEqual(html.match(/scope="col"/g).length, grouped ? 4 : 6, label)
        assert.strictEqual(html.includes('scope="row"'), matrix, label)
        assert.strictEqual(html.includes('class="table-wrapper"'), wrapper, label)
      }

      for (const [prefix, name, a = 'a', b = 'b'] of [
        ['**g**: ', !bare && 'g'],
        ['**g**:  ', !bare && 'g'],
        ['**g**:', false],
        ['**g**:\t', false],
        ['**g**:　', false],
        ['**キー**:', false, 'ワード', '値'],
        ['**料理**：', !bare && '料理'],
        ['**料理**： ', !bare && '料理'],
        ['**g:** ', !bare && 'g'],
        ['**g:**  ', !bare && 'g'],
        ['**g:**', false],
        ['**g:**\t', false],
        ['**g:**　', false],
        ['**key:**', false, 'ワード', '値'],
        ['**キー:**', false],
        ['**キー:**', false, 'ワード', '値'],
        ['**キー:** ', !bare && 'キー', 'ワード', '値'],
        ['**料理：**', !bare && '料理'],
        ['**key：**', !bare && 'key'],
        ['g: ', bare && 'g'],
        ['g:', false],
        ['料理：', bare && '料理'],
      ]) {
        const label = JSON.stringify({ ...options, order, prefix, a })
        const html = md.render(source(prefix, a, b))
        const grouped = colgroup && Boolean(name)
        assert.strictEqual(html.startsWith('<div class="table-wrapper">\n<table>'), wrapper, label)
        assert.strictEqual(html.endsWith('</table>\n</div>\n'), wrapper, label)
        assert.strictEqual(html.includes('<colgroup>'), grouped, label)
        assert.strictEqual(html.includes('<th scope="row">r</th>'), matrix, label)
        assert.strictEqual(html.includes('<td><strong>r</strong></td>'), !matrix, label)
        assert.ok(html.includes('scope="col"'), label)
        if (grouped) {
          assert.ok(html.includes(`<th colspan="2" scope="col">${name}</th>`), label)
          assert.ok(html.includes(`<th scope="col">${a}</th>\n<th scope="col">${b}</th>`), label)
        } else {
          const cell = md.renderInline(prefix + a)
          assert.ok(html.includes(`<th scope="col">${cell}</th>`), label)
        }
      }
    }
  }
}

const testMarkerBoundaries = () => {
  const grouped = '| **h** | **キー：**ワード **A** | **キー**：意味 |\n| --- | --- | --- |\n| **r** | x | y |\n'
  const joined = '| h | **料理：****A** | **料理：****B** |\n| --- | --- | --- |\n| a | b | c |\n'
  const md = createMd({ colgroup: true })
  for (const parser of [md, createMd({ colgroup: true }).use(mditStrongJa)]) {
    const html = parser.render(grouped)
    assert.match(html, /<th colspan="2" scope="col">キー<\/th>/)
    assert.match(html, /<th scope="col">ワード <strong>A<\/strong><\/th>/)
    assert.doesNotMatch(parser.render(joined), /<colgroup>/)
    assert.doesNotMatch(parser.render(grouped.replace('**h**', '** h **')), /scope="row"/)
    assert.match(parser.render(grouped.replace('**r**', '** r **')), /<td>\*\* r \*\*<\/td>/)
  }

  // Group syntax is independent of emphasis parsing. Matrix markers need tokens.
  md.disable('emphasis')
  const literal = md.render(grouped)
  assert.match(literal, /<th colspan="2" scope="col">キー<\/th>/)
  assert.match(literal, /<td>\*\*r\*\*<\/td>/)
  assert.doesNotMatch(md.render('| | h |\n| --- | --- |\n| **r** | x |\n'), /scope="row"/)
  md.enable('emphasis')
  assert.match(md.render(grouped), /<th scope="row">r<\/th>/)
}

const testGroupedLabels = () => {
  for (const prefix of ['**g**: ', '**料理**：', '**料理**： ', '**g:** ', 'g: ']) {
    const options = { colgroup: true, colgroupWithNoAsterisk: prefix === 'g: ' }
    for (const twoRows of [false, true]) {
      const md = mdit({ linkify: true, typographer: true }).use(mditMultimdTable, multimdOptions)
        .use(mditTableEx, options)
      const row = labels => '| h | ' + labels.map(label => prefix + label).join(' | ') + ' |\n'
      const header = row(['[A][ref]', '*B*', '`C`', 'a@example.org', '(c)', '<b>'])
      const src = (twoRows ? header : '') + header +
        '| --- | --- | --- | --- | --- | --- | --- |\n\n[ref]: /file\n'
      // linkify runs before table-ex. Preserve the exact result even when
      // a full-width colon touching the address prevents linkification.
      const mail = md.renderInline(prefix + 'a@example.org').slice(md.renderInline(prefix).length)
      let parses = 0
      const parse = md.inline.parse
      md.inline.parse = function (...args) {
        parses++
        return parse.apply(this, args)
      }
      const env = {}
      const tokens = md.parse(src, env)
      const html = md.renderer.render(tokens, md.options, env)
      assert.strictEqual(parses, twoRows ? 14 : 7)
      assert.match(html, /<a href="\/file">A<\/a>/)
      assert.match(html, /<em>B<\/em>/)
      assert.match(html, /<code>C<\/code>/)
      assert.ok(html.includes(`<th scope="col">${mail}</th>`))
      assert.match(html, /<th scope="col">©<\/th>/)
      assert.match(html, /&lt;b&gt;/)
      const link = tokens.find(t => t.type === 'inline' && t.content === '[A][ref]')
      assert.strictEqual(link.children[0].meta.label, 'REF')
      const baselineEnv = {}
      mdit().use(mditMultimdTable, multimdOptions).parse(src, baselineEnv)
      assert.strictEqual(env.referenceBudget, baselineEnv.referenceBudget)
    }
  }

  const aligned = '| h | **g:** A | **g:** B |\n| :--- | :---: | ---: |\n| a | b | c |\n'
  for (const md of [createMd({ colgroup: true }), mdit().use(mditTableEx, { colgroup: true })]) {
    const html = md.render(aligned)
    assert.match(html, /<th [^>]*style="text-align:left"[^>]*>h<\/th>/)
    assert.match(html, /<th style="text-align:center" scope="col">A<\/th>/)
    assert.match(html, /<th style="text-align:right" scope="col">B<\/th>/)
  }

  const md = createMd({ colgroup: true })
  const twoRows = '| h | **料理**： | **料理：** | **料理**： |\n' +
    '| h | **料理**: *A* | **料理：** B | **料理**:C |\n| --- | --- | --- | --- |\n'
  const mixed = md.render(twoRows)
  assert.match(mixed, /<th scope="col" colspan="3">料理<\/th>/)
  assert.match(mixed, /<th scope="col"><em>A<\/em><\/th>\n<th scope="col">B<\/th>/)
  assert.match(mixed, /<th scope="col"><strong>料理<\/strong>:C<\/th>/)

  const header = cell => '| h | **g**: a | ' + cell + ' |\n| --- | --- | --- |\n'
  const plain = createMd()
  for (const cell of ['**g**', '**g** : b', '** g**: b', '**g **: b', '**g\\**: b', '**g**:b', '**g:**b', 'g: b']) {
    const src = header(cell)
    assert.strictEqual(md.render(src), plain.render(src), cell)
  }
  const distinct = md.render(header('**other**: b'))
  assert.doesNotMatch(distinct, /<colgroup>/)
  assert.match(distinct, /<th scope="col">g<\/th>\n<th scope="col">other<\/th>/)

  // A preceding span rule may suppress a complete header cell while
  // preserving its source for diagnostics. Never reparse that source.
  const masked = createMd({ colgroup: true })
  masked.core.ruler.before('table-ex', 'hide-covered-header', state => {
    const start = state.tokens.findIndex(t => t.type === 'inline' && t.content.includes('hidden'))
    assert.ok(start > 0)
    for (let i = start - 1; i <= start + 1; i++) state.tokens[i].hidden = true
    state.tokens[start].children = []
  })
  const one = masked.render('| h | **g**: B | **g**: *hidden* |\n| - | - | - |')
  assert.doesNotMatch(one, /hidden|<colgroup>/)
  assert.match(one, /<strong>g<\/strong>: B/)
  const pair = masked.render('| **g**: A || **g**: B | **g**: *hidden* |\n| - | - | - |')
  assert.match(pair, /<col span="3">/)
  assert.match(pair, /<th colspan="3" scope="col">g<\/th>/)
  assert.doesNotMatch(pair, /hidden/)
  const second = masked.render('| h | **g:** | **g:** |\n| h | A | B | **g**: hidden |\n| - | - | - |')
  assert.match(second, /<col span="2">/)
  assert.doesNotMatch(second, /hidden/)

  const complex = '| h | **a _b_:** *x* | **a _b_:** y |\n| --- | --- | --- |\n| a | b | c |\n'
  assert.match(md.render(complex), /<th scope="col"><em>x<\/em><\/th>/)
}

const testMatrixRowspan = () => {
  const md = createMd()
  const src = '| **h** | b |\n| --- | --- |\n| **A** | a |\n| ^^ | **B** |\n| ^^ | c |\n| **D** | d |\n'
  const html = md.render(src)
  assert.match(html, /<th rowspan="3" scope="row">A<\/th>/)
  assert.match(html, /<td><strong>B<\/strong><\/td>/)
  assert.match(html, /<th scope="row">D<\/th>/)
  assert.doesNotMatch(md.render(src.replace('**D**', 'D')), /scope="row"/)
  assert.doesNotMatch(createMd({ matrix: false }).render(src), /scope="row"/)
}

const testDeferredMatrix = () => {
  // The last row disqualifies the whole matrix. Checking the boundaries of
  // the first row must not walk the link inside its strong wrapper.
  const md = createMd()
  let reads = 0
  md.core.ruler.before('table-ex', 'track-link', state => {
    const inline = state.tokens.find(t => t.type === 'inline' && t.content === '**[A](/a)**')
    const link = inline.children.find(t => t.type === 'link_open')
    Object.defineProperty(link, 'type', { get() { reads++; return 'link_open' } })
  })
  md.core.ruler.after('table-ex', 'check-link', () => assert.strictEqual(reads, 0))
  const html = md.render('| **h** | b |\n| --- | --- |\n| **[A](/a)** | x |\n| B | y |\n')
  assert.doesNotMatch(html, /scope="row"/)
  assert.ok(html.includes('<td><strong><a href="/a">A</a></strong></td>'))
}

const testTableEdits = () => {
  const options = { wrapper: true, colgroup: true }
  const md = createMd(options)
  const row = cells => '| ' + cells.join(' | ') + ' |\n'
  const merged = width => row(['h', ...Array(width).fill('**g:**')]) +
    row(['h', ...Array(width).fill('**g:** v')]) + row(Array(width + 1).fill('---'))
  const grouped = '| **h** | **g:** a | **g:** b |\n| --- | --- | --- |\n| **x** | 1 | 2 |\n'
  const plain = '| h | b |\n| --- | --- |\n| **x** | 2 |\n'

  // A named group has already checked each member for a rowspan.
  const twoRows = createMd({ matrix: false, colgroup: true })
  let checks = 0
  twoRows.core.ruler.before('table-ex', 'count-header-spans', state => {
    for (const cell of state.tokens) {
      if (cell.type !== 'th_open' || cell.map[0] !== 0) continue
      const get = cell.attrGet
      cell.attrGet = function (name) {
        if (name === 'rowspan') checks++
        return get.call(this, name)
      }
    }
  })
  assert.match(twoRows.render(merged(8)), /<th scope="col" colspan="8">g<\/th>/)
  assert.strictEqual(checks, 9)

  // A shrinking two-row header without a tbody used to skip its table_close.
  // Adjacent wrapper end/start tokens must retain their source order.
  for (const width of [2, 8, 64]) {
    const html = md.render(merged(width) + '\n\n' + grouped)
    assert.match(html, /<\/table>\n<\/div>\n<div class="table-wrapper">\n<table>\n<colgroup>/)
    assert.match(html, /<th scope="row">x<\/th>/)
    assert.ok(html.endsWith('</table>\n</div>\n'))
    assert.strictEqual(html.match(/<colgroup>/g).length, 2)
  }

  // Expanding a header must not first compact the body and then expand it.
  const growing = createMd(options)
  let bodyWrites = 0
  growing.core.ruler.before('table-ex', 'track-moves', state => {
    const body = state.tokens.find(t => t.type === 'tbody_open')
    state.tokens = new Proxy(state.tokens, {
      set(tokens, key, value) {
        if (value === body) bodyWrites++
        return Reflect.set(tokens, key, value)
      },
    })
  })
  assert.strictEqual(growing.render(grouped), md.render(grouped))
  assert.strictEqual(bodyWrites, 1)

  const tables = Array(12).fill([plain, grouped, merged(10)]).flat()
  const expected = tables.map(src => md.render(src)).join('')
  let before
  let splices = 0
  md.core.ruler.before('table-ex', 'capture-tables', state => {
    before = state.tokens
    before.splice = function (...args) {
      splices++
      return Array.prototype.splice.apply(this, args)
    }
  })
  md.core.ruler.after('table-ex', 'check-tables', state => {
    assert.strictEqual(state.tokens, before)
    delete before.splice
  })
  const actual = md.render('start\n\n' + tables.join('\n\n') + '\nend')
  assert.strictEqual(actual, '<p>start</p>\n' + expected + '<p>end</p>\n')
  assert.strictEqual(splices, 0, 'many sibling tables should not shift the document per edit')

  for (const separator of ['\u2028', '\u2029']) {
    const label = 'a' + separator + 'b'
    const header = row(['h', '**g:** ' + label, '**g:** y'])
    for (const rows of [header, header + header]) {
      const html = md.render(rows + '| --- | --- | --- |\n| a | b | c |\n')
      assert.ok(html.includes('<th scope="col"><strong>g:</strong> ' + label + '</th>'))
    }
  }

  // The first column is plain in the header. No body marker check is needed.
  const unqualified = createMd()
  let reads = 0
  unqualified.core.ruler.before('table-ex', 'count-reads', state => {
    const first = state.tokens.findIndex(t => t.type === 'td_open') + 1
    const inline = state.tokens[first]
    const content = inline.content
    Object.defineProperty(inline, 'content', { get() { reads++; return content } })
  })
  unqualified.core.ruler.after('table-ex', 'check-reads', () => assert.strictEqual(reads, 0))
  assert.match(unqualified.render(plain), /<td><strong>x<\/strong><\/td>/)

  const standard = mdit().use(mditTableEx, options)
  assert.strictEqual(standard.render(grouped), createMd(options).render(grouped))
  assert.strictEqual(standard.renderInline('**text**'), '<strong>text</strong>')
  const quote = grouped.trim().replace(/^/gm, '> ')
  const quoted = standard.parse(quote, {})
  const wrapper = quoted.find(token => token.type === 'div_open')
  assert.strictEqual(wrapper.level, 1)
  assert.deepStrictEqual(wrapper.map, [0, 3])
  assert.strictEqual(quoted.find(token => token.type === 'colgroup_open').level, 2)
}

for (const [name, md] of Object.entries(fixtures)) runFixtures(name, md)
runDirectAssertions()
testOptionFlows()
testMarkerBoundaries()
testGroupedLabels()
testMatrixRowspan()
testDeferredMatrix()
testTableEdits()
console.log('Passed all tests.')

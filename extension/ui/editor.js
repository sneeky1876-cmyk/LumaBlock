// Lightweight, zero-dependency, CSP-safe syntax highlighter + line-number gutter
// + invalid-line indicator for "My filters". Uses only DOM text nodes (no innerHTML).
import {parseList} from '../imports.js'

function tok(cls, text) {
  if (!cls) return document.createTextNode(text)
  const span = document.createElement('span')
  span.className = 'hl-' + cls
  span.textContent = text
  return span
}

function isSupportedRule(line) {
  try {
    const res = parseList(line)
    return res.count > 0 && res.skipped === 0
  } catch {
    return false
  }
}

function highlightLine(line, validate) {
  const frag = document.createDocumentFragment()
  const trimmed = line.trim()
  if (!trimmed) {
    frag.append(document.createTextNode(line || ' '))
    return frag
  }
  if (trimmed.startsWith('!') || (trimmed.startsWith('#') && !/^#(?:@|\?)?#/.test(trimmed)) || /^\[Adblock/i.test(trimmed)) {
    frag.append(tok('comment', line))
    return frag
  }
  if (validate && !isSupportedRule(trimmed)) {
    frag.append(tok('invalid', line))
    return frag
  }
  const cos = /^(.*?)((?:#@#|#\?#|##))(.*)$/.exec(line)
  if (cos) {
    const [, hosts, marker, body] = cos
    if (hosts) frag.append(tok('host', hosts))
    frag.append(tok(marker === '#@#' ? 'allow' : 'op', marker))
    if (body.trimStart().startsWith('+js(')) {
      frag.append(tok('scriptlet', body))
    } else if (/:(?:has-text|upward|style|remove|matches-path|min-text-length)\(/.test(body)) {
      frag.append(tok('proc', body))
    } else {
      frag.append(tok('selector', body))
    }
    return frag
  }
  if (trimmed.startsWith('@@')) {
    const dollar = line.indexOf('$')
    if (dollar > 0) {
      frag.append(tok('allow', line.slice(0, dollar)), tok('opt', line.slice(dollar)))
    } else {
      frag.append(tok('allow', line))
    }
    return frag
  }
  const dollar = line.indexOf('$')
  if (dollar > 0) {
    frag.append(tok('net', line.slice(0, dollar)), tok('opt', line.slice(dollar)))
    return frag
  }
  frag.append(tok('net', line))
  return frag
}

export function attachFilterEditor(textarea) {
  const gutter = document.getElementById('filter-gutter')
  const preview = document.getElementById('filter-highlight')
  if (!textarea || !gutter || !preview) return () => {}

  function syncScroll() {
    preview.scrollTop = textarea.scrollTop
    preview.scrollLeft = textarea.scrollLeft
    gutter.scrollTop = textarea.scrollTop
  }

  function render() {
    const lines = textarea.value.split('\n')
    const validate = lines.length <= 400
    const nums = []
    for (let i = 1; i <= Math.max(lines.length, 1); i++) nums.push(String(i))
    gutter.textContent = nums.join('\n')

    const frag = document.createDocumentFragment()
    for (let i = 0; i < lines.length; i++) {
      frag.append(highlightLine(lines[i], validate))
      if (i < lines.length - 1) frag.append(document.createTextNode('\n'))
    }
    frag.append(document.createTextNode('\n'))
    preview.replaceChildren(frag)
    syncScroll()
  }

  textarea.addEventListener('input', render)
  textarea.addEventListener('scroll', syncScroll, {passive: true})
  render()
  return render
}

import {strictLists} from '../strict-lists.js'
import {regionalLists} from '../regional-lists.js'
import {normalize} from '../core.js'
import {t, tFmt} from './i18n.js'
const $=id=>document.getElementById(id)
const currentKind=()=>location.hash==='#scripts'?'script':'list'
function report(text,error=false,kind=currentKind()) {
  const status=$(kind+'-status')
  status.textContent=text
  status.classList.toggle('failed',error)
}
function render({items,allowed}) {
  renderStrict(items)
  renderRegional(items)
  items=items.filter(item=>!item.strictId && !item.regionalId)
  $('script-help').hidden=allowed
  for(const kind of ['script','list']) {
    const group=items.filter(i=>i.kind===kind)
    $(kind+'-total').textContent=tFmt('{0} of {1} enabled', group.filter(i=>i.enabled).length, group.length)
    $(kind+'-items').replaceChildren()
    if(!group.length && !$(kind+'-status').classList.contains('failed'))
      report(kind==='list'?t('No custom lists added yet.'):t('No custom scripts added yet.'),false,kind)
  }
  for(const item of items) {
    const row=document.createElement('li')
    row.className='row'
    const info=document.createElement('div')
    const name=document.createElement('h3')
    name.textContent=item.name
    const detail=document.createElement('span')
    detail.className='muted'
    detail.textContent=item.kind==='script' ? 'Script · '+item.host+' · '+Math.ceil(item.bytes/1024)+' KB' :
      (item.url ? 'Subscription · ' : 'Filter list · ')+item.count.toLocaleString()+' rules · '+item.skipped.toLocaleString()+' skipped or duplicate' +
      (item.error ? ' · Update failed: '+item.error : '')
    info.append(name,detail)
    if(item.kind==='script') {
      const review=document.createElement('details')
      const summary=document.createElement('summary')
      summary.textContent='View source'
      review.append(summary)
      review.ontoggle=async()=>{
        if(!review.open || review.querySelector('pre')) return
        const {scripts=[]}=await chrome.storage.local.get('scripts')
        const pre=document.createElement('pre')
        pre.textContent=scripts.find(s=>s.id===item.id)?.code ?? 'File removed'
        review.append(pre)
      }
      info.append(review)
    }
    const toggle=document.createElement('button')
    toggle.className='switch'
    toggle.setAttribute('role','switch')
    toggle.setAttribute('aria-checked',String(item.enabled))
    toggle.setAttribute('aria-label','Enable '+item.name)
    const {id,kind}=item
    toggle.onclick=()=>{
      if(kind==='script' && !item.enabled && allowed &&
          !confirm('Run '+item.name+' on '+item.host+'? This script can read and modify page content.')) return
      update({id,kind,action:'toggle',enabled:!item.enabled})
    }
    const remove=document.createElement('button')
    remove.textContent=t('Remove')
    remove.onclick=()=>{
      if(confirm('Remove '+item.name+' from VeltGuard?')) update({id,kind,action:'remove'})
    }
    row.append(info,toggle,remove)
    $(kind+'-items').append(row)
  }
}
let busy=false, queued=false
const pendingPatches=[]
async function update(patch) {
  if(busy) {
    if(patch) pendingPatches.push(patch)
    else queued=true
    return
  }
  busy=true
  const kind=patch?.kind || currentKind()
  const buttons=()=>document.querySelectorAll('[data-library] button')
  try {
    buttons().forEach(b=>b.disabled=true)
    if(patch) report('Saving…',false,kind)
    const result=await chrome.runtime.sendMessage({type:'imports',patch})
    if(!result || result.error) throw Error(result?.error || 'Could not load imports.')
    queued=false
    if(patch) {
      report(patch?.action==='add' || patch?.action==='subscribe' ? 'Imported and off. Review the details below, then switch it on.' :
        'Changes apply on the next page load. Global pause and site exceptions apply.',false,kind)
    }
    render(result)
    if(patch?.kind==='script' && patch.action==='add') $('script-host').value=''
    if(patch?.kind==='list' && patch.action==='subscribe') $('sub-url').value=''
  } catch(error) {report(error.message,true,kind)}
  finally {
    busy=false
    buttons().forEach(b=>b.disabled=false)
    if(pendingPatches.length) {
      update(pendingPatches.shift())
    } else if(queued) {
      queued=false
      refresh()
    }
  }
}
for(const button of document.querySelectorAll('[data-file]')) {
  const kind=button.dataset.file
  const input=$(kind+'-file')
  let host
  button.onclick=()=>{
    if(kind==='script') {
      try {host=normalize($('script-host').value)}
      catch {report('Enter an exact hostname such as www.example.org.',true); $('script-host').focus(); return}
    }
    input.click()
  }
  input.onchange=async()=>{
    const file=input.files[0]
    input.value=''
    if(!file) return
    try {
      if(file.size>(kind==='list'?8:1)*1024*1024) throw Error('This file exceeds the upload limit.')
      const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
      await update({action:'add',kind,name:file.name,text,host})
    } catch(error) {report(error.message,true)}
  }
}
if($('sub-add')) {
  $('sub-add').onclick=()=>{
    const url=$('sub-url').value.trim()
    try {
      const parsed=new URL(url)
      if(parsed.protocol!=='https:') throw Error()
    } catch {
      report('Enter a valid HTTPS filter list URL.',true)
      $('sub-url').focus()
      return
    }
    update({action:'subscribe',kind:'list',url})
  }
}
function refresh(){ if(['#imports','#filter-lists','#scripts'].includes(location.hash) && !document.hidden) update() }
window.addEventListener('hashchange',refresh)
window.addEventListener('veltguard:locale',refresh)
document.addEventListener('visibilitychange',refresh)
chrome.storage.local.onChanged.addListener(changes=>{
  if(changes.listInfo || changes.scripts) refresh()
})

let strictBusy = false
let previousOpen
function searchStrict() {
  const panel=$('strict-panel')
  const query=$('filter-search').value.trim().toLowerCase()
  if(query && previousOpen===undefined) previousOpen=panel.open
  let matches=0
  for(const row of $('strict-items').children) {
    row.hidden=!row.dataset.search.includes(query)
    if(!row.hidden) matches++
  }
  panel.hidden=!!query && !matches
  if(query) panel.open=!!matches
  else if(previousOpen!==undefined) {
    panel.open=previousOpen
    previousOpen=undefined
  }
}
document.addEventListener('filterSearch',searchStrict)

function renderStrict(items) {
  const installed=items.filter(i=>i.strictId && i.enabled)
  $('strict-total').textContent=installed.length+'/'+strictLists.length
  const root=$('strict-items')
  const focused=document.activeElement?.dataset.strict
  root.replaceChildren()
  for(const source of strictLists) {
    const item=installed.find(i=>i.strictId===source.id)
    const row=document.createElement('li')
    row.dataset.search=('advanced hagezi '+source.title+' '+source.risk+' '+source.warning).toLowerCase()
    const head=document.createElement('div')
    head.className='filter-row'
    const label=document.createElement('label')
    const box=document.createElement('input')
    box.type='checkbox'
    box.dataset.strict=source.id
    box.checked=!!item
    box.disabled=strictBusy
    box.onchange=async()=>{
      const enabled=box.checked
      const status=$('strict-status')
      strictBusy=true
      for(const input of root.querySelectorAll('input')) input.disabled=true
      status.className=''
      status.textContent=enabled?'Downloading and checking '+source.title+'…':'Removing '+source.title+'…'
      try {
        const result=await chrome.runtime.sendMessage({type:'imports',patch:{kind:'list',action:'strict',strictId:source.id,enabled}})
        if(result?.error || !result?.items) throw Error(result?.error || 'Could not change list.')
        render(result)
        status.textContent=source.title+(enabled?' enabled.':' removed.')
      } catch(error) {
        box.checked=!enabled
        status.className='failed'
        status.textContent=error.message
      } finally {
        strictBusy=false
        for(const input of root.querySelectorAll('input')) input.disabled=false
      }
    }
    label.append(box,source.title)
    const risk=document.createElement('span')
    risk.className='strict-risk'
    risk.textContent=source.risk
    const link=document.createElement('a')
    link.href=source.url
    link.rel='noopener noreferrer'
    link.target='_blank'
    link.textContent=t('Source')
    link.setAttribute('aria-label','View source for '+source.title)
    head.append(label,risk,link)
    const note=document.createElement('span')
    note.className='strict-note'
    note.textContent=source.warning
    row.append(head,note)
    if(item) {
      const info=document.createElement('span')
      info.className='strict-note'+(item.error?' failed':'')
      info.textContent=item.count.toLocaleString()+' domains · '+(item.error?'Update failed. '+item.error:'Updated '+new Date(item.updated).toLocaleDateString())
      row.append(info)
    }
    root.append(row)
    if(focused===source.id) box.focus({preventScroll:true})
  }
  searchStrict()
}

let regionalBusy = false
let previousRegionalOpen
function searchRegional() {
  const panel=$('regional-panel')
  if(!panel) return
  const query=$('filter-search').value.trim().toLowerCase()
  if(query && previousRegionalOpen===undefined) previousRegionalOpen=panel.open
  let matches=0
  for(const row of $('regional-items').children) {
    row.hidden=!row.dataset.search.includes(query)
    if(!row.hidden) matches++
  }
  panel.hidden=!!query && !matches
  if(query) panel.open=!!matches
  else if(previousRegionalOpen!==undefined) {
    panel.open=previousRegionalOpen
    previousRegionalOpen=undefined
  }
}
document.addEventListener('filterSearch',searchRegional)

function renderRegional(items) {
  const root=$('regional-items')
  if(!root) return
  const installed=items.filter(i=>i.regionalId && i.enabled)
  $('regional-total').textContent=installed.length+'/'+regionalLists.length
  const focused=document.activeElement?.dataset.regional
  root.replaceChildren()
  const browserCode = (chrome.i18n?.getUILanguage?.() || navigator.language || '').split(/[-_]/)[0].toUpperCase()
  const ordered = [...regionalLists].sort((a, b) => Number(b.code === browserCode) - Number(a.code === browserCode))
  for(const source of ordered) {
    const item=installed.find(i=>i.regionalId===source.id)
    const suggested = source.code === browserCode
    const row=document.createElement('li')
    row.dataset.search=('regional language '+source.code+' '+source.region+' '+source.title+(suggested?' suggested':'')).toLowerCase()
    const head=document.createElement('div')
    head.className='filter-row'
    const label=document.createElement('label')
    const box=document.createElement('input')
    box.type='checkbox'
    box.dataset.regional=source.id
    box.checked=!!item
    box.disabled=regionalBusy
    box.onchange=async()=>{
      const enabled=box.checked
      const status=$('regional-status')
      regionalBusy=true
      for(const input of root.querySelectorAll('input')) input.disabled=true
      status.className=''
      status.textContent=enabled?'Downloading '+source.title+'…':'Removing '+source.title+'…'
      try {
        const result=await chrome.runtime.sendMessage({type:'imports',patch:{kind:'list',action:'regional',regionalId:source.id,enabled}})
        if(result?.error || !result?.items) throw Error(result?.error || 'Could not change list.')
        render(result)
        status.textContent=source.title+(enabled?' enabled.':' removed.')
      } catch(error) {
        box.checked=!enabled
        status.className='failed'
        status.textContent=error.message
      } finally {
        regionalBusy=false
        for(const input of root.querySelectorAll('input')) input.disabled=false
      }
    }
    const badge=document.createElement('span')
    badge.className='regional-code'
    badge.textContent=source.code
    label.append(box,badge,source.region+' — '+source.title)
    if (suggested) {
      const hint=document.createElement('span')
      hint.className='preset-tag'
      hint.textContent=t('Suggested')
      label.append(hint)
    }
    const link=document.createElement('a')
    link.href=source.url
    link.rel='noopener noreferrer'
    link.target='_blank'
    link.textContent=t('Source')
    link.setAttribute('aria-label','View source for '+source.title)
    head.append(label,link)
    row.append(head)
    if(item) {
      const info=document.createElement('span')
      info.className='strict-note'+(item.error?' failed':'')
      info.textContent=item.count.toLocaleString()+' rules · '+(item.error?'Update failed. '+item.error:'Updated '+new Date(item.updated).toLocaleDateString())
      row.append(info)
    }
    root.append(row)
    if(focused===source.id) box.focus({preventScroll:true})
  }
  searchRegional()
}

refresh()

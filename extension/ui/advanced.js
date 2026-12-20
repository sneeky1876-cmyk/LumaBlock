import {defaults} from '../core.js'
import {parseList} from '../imports.js'
import {attachFilterEditor} from './editor.js'
import {t, tFmt} from './i18n.js'

const $=id=>document.getElementById(id)
const groups={
  'Network filtering':['ads','trackers','extended','stripParams','beacons','socialTrackers','widgets','antiAdblock','blockAbTests','autoUpdate'],
  'Third-party resources':['thirdPartyFonts','thirdPartyFrames','thirdPartyMedia','thirdPartyScripts'],
  'Page controls':['popups','strictPopups','interstitials','cosmetic','nativeAds','annoyances','autoRejectCookies'],
  'Privacy & security':['scams','httpsUpgrade','webrtc','privacySandbox','fingerprint','gpc','trimReferer','unwrapLinks'],
  'Request log':['groupRequests','showRequestUrls'],
  'Streaming':['audio','youtube','ytHideShorts','ytClean','sponsorBlock','twitch','twitchPreview','twitchBanner']
}
export function advanced(set,notify) {
  const panel=$('advanced-rows'), select=$('advanced-group'), search=$('advanced-search')
  const rows=[], changed=$('changed-only')
  let settings,modified=false
  for(const [group,keys] of Object.entries(groups)) {
    const opt=new Option(t(group),group)
    opt.dataset.i18nEn=group
    select.add(opt)
    const section=document.createElement('section')
    section.className='card'
    const heading=document.createElement('h2')
    heading.dataset.i18nEn=group
    heading.textContent=t(group)
    section.append(heading)
    panel.append(section)
    for(const key of keys) {
      const selector='[data-toggle="'+key+'"]'
      const original=document.querySelector(selector)||$('extra-settings').content.querySelector(selector)
      const row=original.closest('.setting').cloneNode(true)
      const button=row.querySelector('button')
      delete button.dataset.toggle
      button.dataset.key=key
      button.onclick=()=>set({[key]:!settings[key]})
      const label=row.querySelector('h3')
      const code=document.createElement('code')
      code.textContent=key
      label.append(code)
      const undo=document.createElement('button')
      undo.dataset.i18nEn='Reset'
      undo.textContent=t('Reset')
      undo.className='undo'
      undo.title='Default is '+(defaults[key]?'on':'off')
      undo.setAttribute('aria-label','Reset '+key)
      undo.onclick=()=>set({[key]:defaults[key]})
      row.insertBefore(undo,button)
      section.append(row)
      rows.push({row,group,key,button,undo,text:(group+' '+row.textContent).toLowerCase()})
    }
  }
  function render(next=settings) {
    if(!next)return
    settings=next
    const q=search.value.trim().toLowerCase()
    let shown=0,dirty=0
    for(const {row,group,key,button,undo,text} of rows) {
      const custom=settings[key]!==defaults[key]
      dirty+=Number(custom)
      row.hidden=(modified&&!custom) || (!!select.value && select.value!==group) || !text.includes(q)
      if(!row.hidden)shown++
      undo.hidden=!custom
      button.disabled=false
      button.setAttribute('aria-checked',String(settings[key]))
    }
    for(const section of panel.children) section.hidden=!section.querySelector('.setting:not([hidden])')
    $('advanced-count').textContent=tFmt('{0} of {1} settings · {2} changed', shown, rows.length, dirty)
    $('restore-defaults').disabled=!dirty
    changed.setAttribute('aria-pressed',String(modified))
  }
  search.oninput=select.onchange=()=>render()
  changed.onclick=()=>{modified=!modified;render()}
  $('restore-defaults').onclick=()=>{
    if(confirm('Restore all '+rows.length+' advanced settings to their defaults? Site rules, filters, imports and global pause are preserved.'))
      set(Object.fromEntries(rows.map(({key})=>[key,defaults[key]])))
  }
  const field=$('filter-text'),save=$('apply-rules'),revert=$('revert-rules'),note=$('rule-count')
  const refreshHighlight=attachFilterEditor(field)
  let saved='', timer
  function validate(){
    clearTimeout(timer)
    const dirty=field.value!==saved
    revert.disabled=!dirty
    save.disabled=true
    try {
      if(field.value.length>200000)throw Error('Limit is 200,000 characters.')
      const {count,skipped}=field.value.trim()?parseList(field.value):{count:0,skipped:0}
      note.textContent=tFmt('{0} rules · {1} skipped or duplicate', count, skipped)+(dirty?' · Unsaved':'')
      save.disabled=!dirty
    } catch(e) {note.textContent=e.message}
  }
  async function load(){
    field.disabled=true
    const {personalText=''}=await chrome.storage.local.get('personalText')
    saved=field.value=personalText
    field.disabled=false
    refreshHighlight()
    validate()
  }
  field.oninput=()=>{save.disabled=true;clearTimeout(timer);timer=setTimeout(validate,160)}
  revert.onclick=load
  save.onclick=async()=>{
    save.disabled=revert.disabled=field.disabled=true
    try {
      const result=await chrome.runtime.sendMessage({type:'imports',patch:{kind:'list',action:'personal',text:field.value,before:saved}})
      if(result.error)throw Error(result.error)
      saved=field.value
      notify('Filters saved. Reload open pages to apply them.')
    }catch(error){notify(error.message)}
    finally{field.disabled=false;validate()}
  }
  chrome.storage.local.onChanged.addListener(changes=>{
    if(changes.personalText && !field.disabled && saved===field.value) load()
  })
  window.addEventListener('beforeunload',event=>{
    if(saved!==field.value){event.preventDefault();event.returnValue=true}
  })
  window.addEventListener('veltguard:locale',()=>{
    render()
    validate()
  })
  load()
  return render
}

import {defaults,parseResources,resourceTypes} from '../core.js'
import {parseList} from '../imports.js'

const $=id=>document.getElementById(id)
const groups={
  'Network filtering':['ads','trackers','extended','stripParams','beacons','socialTrackers','widgets','antiAdblock','blockAbTests','autoUpdate'],
  'Page controls':['popups','strictPopups','interstitials','cosmetic','nativeAds','annoyances','autoRejectCookies'],
  'Privacy & security':['scams','httpsUpgrade','webrtc','privacySandbox','fingerprint','gpc','trimReferer','unwrapLinks'],
  'Streaming':['audio','youtube','ytHideShorts','ytClean','sponsorBlock','twitch','twitchPreview','twitchBanner']
}
export function advanced(set,notify) {
  const panel=$('advanced-rows'), select=$('advanced-group'), search=$('advanced-search')
  const rows=[], changed=$('changed-only')
  let settings,modified=false
  for(const [group,keys] of Object.entries(groups)) {
    select.add(new Option(group,group))
    const section=document.createElement('section')
    section.className='card'
    const heading=document.createElement('h2')
    heading.textContent=group
    section.append(heading)
    panel.append(section)
    for(const key of keys) {
      const selector='[data-toggle="'+key+'"]'
      const original=document.querySelector(selector)||$('extra-settings').content.querySelector(selector)
      const row=original.closest('.setting').cloneNode(true)
      const button=row.querySelector('button')
      delete button.dataset.toggle
      button.dataset.key=key
      button.className='value'
      row.dataset.line=String(rows.length+1).padStart(2,'0')
      button.onclick=()=>set({[key]:!settings[key]})
      const label=row.querySelector('h3')
      const code=document.createElement('code')
      code.textContent=key
      label.prepend(code)
      const undo=document.createElement('button')
      undo.textContent='Reset'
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
    $('duration').value=settings.pauseMinutes
    if (rules.value===baseline) resetRules()
    else validateRules()
    const q=search.value.trim().toLowerCase()
    let shown=0,dirty=0
    for(const {row,group,key,button,undo,text} of rows) {
      const custom=settings[key]!==defaults[key]
      dirty+=Number(custom)
      row.hidden=(modified&&!custom) || (!!select.value && select.value!==group) || !text.includes(q)
      if(!row.hidden)shown++
      undo.hidden=!custom
      button.textContent=String(settings[key])
      button.disabled=false
      button.setAttribute('aria-checked',String(settings[key]))
    }
    for(const section of panel.children) section.hidden=!section.querySelector('.setting:not([hidden])')
    $('advanced-count').textContent=shown+' of '+rows.length+' settings · '+dirty+' changed'
    $('restore-defaults').disabled=!dirty
    changed.setAttribute('aria-pressed',String(modified))
  }
  search.oninput=select.onchange=()=>render()
  changed.onclick=()=>{modified=!modified;render()}
  $('restore-defaults').onclick=()=>{
    if(confirm('Restore all '+rows.length+' advanced settings to their defaults? Site rules, filters, imports and global pause are preserved.'))
      set(Object.fromEntries(rows.map(({key})=>[key,defaults[key]])))
  }
  for(const name of ['controls','editor','firewall']) {
    $('show-'+name).onclick=()=>{
      for(const id of ['controls','editor','firewall']) {
        $(id).hidden=id!==name
        $('show-'+id).setAttribute('aria-pressed',String(id===name))
      }
    }
  }
  $('duration').onchange=()=>set({pauseMinutes:Number($('duration').value)})
  const descriptions=$('descriptions')
  descriptions.checked=localStorage.getItem('advancedDescriptions')==='true'
  descriptions.onchange=()=>{
    panel.classList.toggle('expanded',descriptions.checked)
    localStorage.setItem('advancedDescriptions',descriptions.checked)
  }
  descriptions.onchange()
  const rules=$('resource-text'), commit=$('commit'), discard=$('discard')
  $('resource-types').textContent=Object.keys(resourceTypes).join(' · ')
  let baseline=''
  function resetRules(){
    baseline=rules.value=settings.siteResources.join('\n')
    rules.disabled=false
    numberLines(rules)
    validateRules()
  }
  function validateRules(){
    commit.disabled=true
    const dirty=rules.value!==baseline
    discard.disabled=!dirty && baseline===settings.siteResources.join('\n')
    try {
      if(baseline!==settings.siteResources.join('\n')) throw Error('Rules changed elsewhere. Copy your edits before reverting.')
      const count=parseResources(rules.value.split('\n')).length
      $('resource-count').textContent=count+(count===1?' rule':' rules')+(dirty?' · Unsaved':'')
      commit.disabled=!dirty
    }catch(error){$('resource-count').textContent=error.message}
  }
  discard.onclick=resetRules
  rules.oninput=validateRules
  commit.onclick=async()=>{
    rules.disabled=commit.disabled=discard.disabled=true
    try {
      if(await set({siteResources:parseResources(rules.value.split('\n'))},baseline)) {
        resetRules()
        notify('Rules saved. Reload affected tabs.')
      }
    } finally {rules.disabled=false;validateRules()}
  }
  const field=$('filter-text'),save=$('apply-rules'),revert=$('revert-rules'),note=$('rule-count')
  document.addEventListener('keydown',event=>{
    if($('advanced').hidden || event.altKey)return
    if(event.ctrlKey || event.metaKey){
      if(event.key.toLowerCase()!=='s' || !$('controls').hidden)return
      event.preventDefault()
      if(!$('editor').hidden && !field.disabled){validate();save.click()}
      else if(!$('firewall').hidden && !rules.disabled)commit.click()
    }else if(event.key==='/' && !$('controls').hidden && !event.target.matches('input,select,textarea')){
      event.preventDefault()
      search.focus()
    }
  })
  for(const area of [rules,field]){
    const frame=document.createElement('div'), gutter=document.createElement('pre')
    frame.className='code-frame'
    gutter.setAttribute('aria-hidden','true')
    area.before(frame)
    frame.append(gutter,area)
    area.wrap='off'
    area.onscroll=()=>{gutter.scrollTop=area.scrollTop}
    area.addEventListener('input',()=>numberLines(area))
  }
  function numberLines(area){
    const gutter=area.previousElementSibling
    const count=area.value.split('\n').length
    if(gutter.dataset.count!==String(count)){
      gutter.dataset.count=count
      gutter.textContent=Array.from({length:count},(_,i)=>i+1).join('\n')
    }
    gutter.scrollTop=area.scrollTop
  }
  let saved='', timer
  function validate(){
    clearTimeout(timer)
    const dirty=field.value!==saved
    revert.disabled=!dirty
    save.disabled=true
    try {
      if(field.value.length>200000)throw Error('Limit is 200,000 characters.')
      const {count,skipped}=field.value.trim()?parseList(field.value):{count:0,skipped:0}
      note.textContent=count+' rules · '+skipped+' skipped or duplicate'+(dirty?' · Unsaved':'')
      save.disabled=!dirty
    } catch(e) {note.textContent=e.message}
  }
  async function load(){
    field.disabled=true
    const {personalText=''}=await chrome.storage.local.get('personalText')
    saved=field.value=personalText
    field.disabled=false
    numberLines(field)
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
    if(saved!==field.value || baseline!==rules.value){event.preventDefault();event.returnValue=true}
  })
  load()
  return render
}

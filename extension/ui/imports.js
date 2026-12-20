import {normalize} from '../core.js'
const $=id=>document.getElementById(id)
const status=$('import-status')
function report(text,error=false) {
  status.textContent=text
  status.classList.toggle('failed',error)
}
function render({items,allowed}) {
  $('script-help').hidden=allowed
  $('import-total').textContent=items.filter(i=>i.enabled).length+' of '+items.length+' enabled'
  const root=$('import-items')
  root.replaceChildren()
  if(!items.length) report('Your imported lists and scripts will appear here.')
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
    remove.textContent='Remove'
    remove.onclick=()=>{
      if(confirm('Remove '+item.name+' from LumaBlock?')) update({id,kind,action:'remove'})
    }
    row.append(info,toggle,remove)
    root.append(row)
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
  const buttons=()=>document.querySelectorAll('#imports button')
  try {
    buttons().forEach(b=>b.disabled=true)
    if(patch) report('Saving…')
    const result=await chrome.runtime.sendMessage({type:'imports',patch})
    if(!result || result.error) throw Error(result?.error || 'Could not load imports.')
    queued=false
    if(patch || !status.textContent || status.classList.contains('failed')) {
      report(patch?.action==='add' || patch?.action==='subscribe' ? 'Imported and off. Review the details below, then switch it on.' :
        'Changes apply on the next page load. Global pause and site exceptions apply.')
    }
    render(result)
    if(patch?.kind==='script' && patch.action==='add') $('script-host').value=''
    if(patch?.kind==='list' && patch.action==='subscribe') $('sub-url').value=''
  } catch(error) {report(error.message,true)}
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
function refresh(){ if(location.hash==='#imports' && !document.hidden) update() }
window.addEventListener('hashchange',refresh)
document.addEventListener('visibilitychange',refresh)
chrome.storage.local.onChanged.addListener(changes=>{
  if(changes.listInfo || changes.scripts) refresh()
})
refresh()

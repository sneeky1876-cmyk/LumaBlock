// Each visible picker owns a port. Closing its document also releases the icon.
const active = new Map()
export const picking = tabId => active.has(tabId)

function targetFrame(step) {
  const size = 32
  const ctx = new OffscreenCanvas(size,size).getContext('2d')
  ctx.fillStyle = '#073d38'
  ctx.beginPath()
  ctx.roundRect(0,0,size,size,8)
  ctx.fill()
  ctx.translate(16,16)
  ctx.strokeStyle = '#68ffdb'
  ctx.lineWidth = 3
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i=0;i<4;i++) {
    ctx.moveTo(-11,-5)
    ctx.lineTo(-11,-11)
    ctx.lineTo(-5,-11)
    ctx.rotate(Math.PI/2)
  }
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0,0,3+step,0,Math.PI*2)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  return ctx.getImageData(0,0,size,size)
}

function announce(tabId, enabled) {
  const title = enabled ? 'VeltGuard · Picking an element · Esc to cancel' : chrome.runtime.getManifest().action.default_title
  chrome.action.setTitle({tabId,title}).catch(()=>{})
  chrome.runtime.sendMessage({type:'pickerState',tabId,enabled}).catch(()=>{})
}

chrome.runtime.onConnect.addListener(port=>{
  if (port.sender?.id !== chrome.runtime.id) return
  const tabId = port.sender?.tab?.id
  if (port.name !== 'element-picker' || port.sender.frameId !== 0 || !Number.isInteger(tabId)) return
  active.set(tabId,port)
  announce(tabId,true)
  let timer
  port.onMessage.addListener(({reduced})=>{
    clearInterval(timer)
    const frames = reduced ? [targetFrame(2)] : [0,1,2,3,4].map(targetFrame)
    let index = 0
    const draw = ()=>{
      if (active.get(tabId)!==port) return
      const imageData = frames[reduced ? 0 : Math.abs(4 - (index++ % 8))]
      chrome.action.setIcon({tabId,imageData}).catch(()=>{})
    }
    draw()
    // A visible static picker still needs the disconnect handler after worker idle.
    timer = setInterval(draw,reduced ? 20000 : 160)
  })
  port.onDisconnect.addListener(()=>{
    clearInterval(timer)
    if (active.get(tabId)!==port) return
    active.delete(tabId)
    chrome.action.setIcon({tabId,path:chrome.runtime.getManifest().icons}).catch(()=>{})
    announce(tabId,false)
  })
})

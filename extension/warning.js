import {applyLocale, t} from './ui/i18n.js'

chrome.storage?.local?.get('settings').then(async ({settings}) => {
  await applyLocale(settings?.language || 'auto')
  document.title = t('Possible scam · VeltGuard')
}).catch(() => {})

const host = location.hash.slice(1).toLowerCase().replace(/\.$/, '')
const trust = document.getElementById('trust')
const valid = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(host)
document.getElementById('host').textContent = valid ? host : 'Unknown domain'
document.getElementById('back').onclick = () => {
  if (history.length > 1) history.back()
  else location.replace('about:blank')
}
trust.disabled = !valid
trust.onclick = async () => {
  trust.disabled = true
  try {
    const result = await chrome.runtime.sendMessage({type: 'trust'})
    if (!result?.ok) throw Error(result?.error || 'Could not save this exception.')
    location.replace('https://' + host + '/')
  } catch (error) {
    document.getElementById('error').textContent = error.message
    trust.disabled = false
  }
}

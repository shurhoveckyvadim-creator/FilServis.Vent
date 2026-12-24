const $ = id => document.getElementById(id)
const menu = $('menu'), nav = $('links')
function toggle(open) {
  nav.classList.toggle('open', open)
  menu.setAttribute('aria-expanded', String(open))
}
menu.onclick = () => {
  toggle(!nav.classList.contains('open'))
  if (nav.classList.contains('open')) nav.firstElementChild.focus({preventScroll:true})
}
document.addEventListener('click', e => {
  if (!menu.contains(e.target)) toggle(false)

})
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return
  if (nav.classList.contains('open')) { toggle(false); menu.focus() }

})
document.addEventListener('focusin', e => {
  if (!nav.contains(e.target) && !menu.contains(e.target)) toggle(false)
})
const form = document.querySelector('form'), result = $('result')
const area = $('area'), heightInput = $('height'), job = $('job')
function number(field) {
  const value = field.value.trim().replace(',', '.')
  const valid = /^\d+(\.\d+)?$/.test(value) && Number(value)>0
  field.setCustomValidity(!value || valid ? '' : 'Введите число больше нуля, например 2,7')
  return valid ? Number(value) : null
}
const object = $('object')
const estimateIntro = $('form-intro').textContent
let suggestedNote = ''
let suggestedJob = -1

const format = value => value.toLocaleString('ru-RU',{maximumSignificantDigits:12})
function update() {
  if (suggestedNote && job.selectedIndex !== suggestedJob) {
    const note = $('note')
    if (note.value === suggestedNote) note.value = ''
    else if (note.value.endsWith('\n'+suggestedNote)) note.value = note.value.slice(0,-suggestedNote.length-1)
    suggestedNote = ''
  }
  result.hidden = true
  $('status').textContent = ''
  const act = job.selectedIndex === 7
  $('form-intro').textContent = act
    ? 'Укажите тип объекта и населённый пункт. Кто запросил пожарный акт и какие требования к нему предъявил?'
    : estimateIntro
  $('measure').hidden = act
  area.disabled = heightInput.disabled = act
  $('note').placeholder = act ? 'Кто запросил акт и какие есть требования?' : 'Например, нужна вытяжка над мангалом'
  const a = number(area), h = number(heightInput)
  $('form-heading').textContent = act ? 'Запрос на акт' : 'Запрос на смету'
  $('vol').textContent = (a && h ? format(a*h) : '—') + ' м³'
}
form.addEventListener('input',update)
form.addEventListener('change',update)
$('note').addEventListener('input', () => { suggestedNote = '' })
function applyChoice(hash) {
  const found = /^#(object|job)-([1-7])$/.exec(hash)
  if (!found) return
  const i = Number(found[2])
  if (found[1] === 'job') {
    job.selectedIndex = i
  }
  else if (i <= 6) {
    object.selectedIndex = i

  }
  update()
}
document.querySelectorAll('[data-job],[data-object],#primary').forEach(link => {
  link.onclick = e => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    applyChoice(link.hash)
    const issue = link.closest('details')?.querySelector('summary')
    if (issue && !$('note').value.includes(issue.textContent)) {
      const note = $('note')
      suggestedNote = issue.textContent
      suggestedJob = job.selectedIndex
      note.value += (note.value ? '\n' : '')+suggestedNote
    }
  }
})
window.addEventListener('hashchange',() => applyChoice(location.hash))
applyChoice(location.hash)
form.onsubmit = e => {
  e.preventDefault()
  update()
  if (!form.reportValidity()) return
  const topic = document.querySelector('[data-job="'+job.selectedIndex+'"] h3')?.textContent || job.value
  const act = job.selectedIndex === 7
  const lines = act ? ['Здравствуйте! Мне нужен пожарный акт.']
    : ['Здравствуйте! Хочу получить смету.', job.selectedIndex ? 'Услуга — '+topic.toLowerCase() : 'Нужна консультация.']
  if (object.selectedIndex) lines.push('Объект — '+object.value.toLowerCase())
  if ($('city').value.trim()) lines.push('Населённый пункт — '+$('city').value.trim())
  if (!act) {
    if (number(area)) lines.push('Площадь — '+format(number(area))+' м²')
    if (number(heightInput)) lines.push('Высота — '+format(number(heightInput))+' м')
    if (number(area) && number(heightInput)) lines.push('Объём — '+$('vol').textContent)
  }
  if ($('note').value.trim()) lines.push($('note').value.trim())
  lines.push(act ? 'Какие данные нужны для оформления?' : 'Какие ещё данные нужны для сметы?')
  $('message').value = lines.join('\n')
  result.hidden = false
  $('message').focus({preventScroll:true})
  result.scrollIntoView({block:'center'})
}
$('copyText').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('message').value)
    $('status').textContent = 'Запрос скопирован'
  } catch {
    $('message').focus()
    $('message').select()
    $('status').textContent = 'Текст выделен. Выберите «Копировать» в меню устройства.'
  }
}
update()

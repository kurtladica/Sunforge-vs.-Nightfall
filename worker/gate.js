const button=document.querySelector('#reveal')
const input=document.querySelector('#password')
button.hidden=false
button.onclick=()=>{
  const show=input.type==='password'
  input.type=show?'text':'password'
  button.setAttribute('aria-label',show?'Hide password':'Show password')
  button.setAttribute('aria-pressed',String(show))
  input.focus()
}
input.addEventListener('input',()=>document.getElementById('notice').textContent='')
window.addEventListener('pageshow',e=>{if(e.persisted)location.replace('/')})

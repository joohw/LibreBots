const form = document.querySelector('form');
const address = document.querySelector('#address');
const submit = form.querySelector('button');
const status = document.querySelector('#connection-status');
const initial = new URLSearchParams(location.search);

function setStatus(message, error = false) {
  status.textContent = message;
  status.toggleAttribute('data-error', error);
}

address.value = initial.get('address') ?? '';
const initialError = initial.get('error');
if (initialError) setStatus(initialError, true);

form.addEventListener('submit', async event => {
  event.preventDefault();
  submit.disabled = true;
  address.readOnly = true;
  setStatus('正在连接…');
  try {
    const error = await window.connection.connect(address.value.trim());
    if (error) setStatus(error, true);
  } catch {
    setStatus('连接未完成，请重试。', true);
  } finally {
    address.readOnly = false;
    submit.disabled = false;
    address.focus();
  }
});

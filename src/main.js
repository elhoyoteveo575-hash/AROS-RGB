import { BleClient } from '@capacitor-community/bluetooth-le';

const SERVICE = '12345678-1234-1234-1234-1234567890ab';
const CHAR = 'abcd1234-5678-1234-5678-abcdef123456';

// Textos que se envían al ESP32. Deben ser IGUALES a los del código Arduino.
const CMD = {
  on: 'ON',
  off: 'OFF',
  fixed: 'EFECTO:FIJO',
  rainbow: 'EFECTO:ARCOIRIS',
  breath: 'EFECTO:RESPIRACION',
  blink: 'EFECTO:PARPADEO',
};

const $ = (id) => document.getElementById(id);
let deviceId = null;
let color = '#ff50c8';
let queue = Promise.resolve();
let toastTimer;

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

function state(ok) {
  $('status').textContent = ok ? 'Conectado' : 'Desconectado';
  $('status').classList.toggle('ok', ok);
  $('connect').disabled = ok;
  $('disconnect').disabled = !ok;
}

async function write(text) {
  const data = new DataView(new TextEncoder().encode(text).buffer);
  try {
    await BleClient.writeWithoutResponse(deviceId, SERVICE, CHAR, data);
  } catch {
    await BleClient.write(deviceId, SERVICE, CHAR, data);
  }
}

// Los comandos se envían de uno en uno para que no se pisen.
function send(text) {
  if (!deviceId) { toast('Conecta primero el ESP32'); return Promise.resolve(); }
  queue = queue.then(() => write(text)).catch((e) => {
    console.error(e);
    toast('No se pudo enviar. Reconecta el dispositivo.');
  });
  return queue;
}

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const setActive = (e) =>
  document.querySelectorAll('.effect').forEach((x) => x.classList.toggle('active', x.dataset.e === e));

function pick(h) {
  color = h;
  $('picker').value = h;
  $('hex').textContent = h.toUpperCase();
  setActive('fixed');
  send(CMD.fixed);                       // sale de cualquier efecto
  send('RGB:' + rgb(h).join(','));
}

$('connect').onclick = async () => {
  try {
    await BleClient.initialize();
    const d = await BleClient.requestDevice({ name: 'AROS_RGB', optionalServices: [SERVICE] });
    await BleClient.connect(d.deviceId, () => {
      deviceId = null;
      state(false);
      toast('Dispositivo desconectado');
    });
    deviceId = d.deviceId;
    state(true);
    await send(CMD.on);
    await send('RGB:' + rgb(color).join(','));
    await send('BRILLO:' + Math.round(+$('brightness').value * 2.55));
  } catch (e) {
    console.error(e);
    toast('No se pudo conectar. Revisa que el ESP32 esté encendido y cerca.');
  }
};

$('disconnect').onclick = async () => {
  if (deviceId) await BleClient.disconnect(deviceId);
  deviceId = null;
  state(false);
};

$('picker').oninput = (e) => pick(e.target.value);
document.querySelectorAll('.swatch').forEach((x) => (x.onclick = () => pick(x.dataset.c)));

let briTimer;
$('brightness').oninput = (e) => {
  $('pct').textContent = e.target.value + '%';
  clearTimeout(briTimer);
  briTimer = setTimeout(
    () => send('BRILLO:' + Math.max(1, Math.round(+e.target.value * 2.55))), 70);
};

document.querySelectorAll('.effect').forEach((x) => (x.onclick = () => {
  setActive(x.dataset.e);
  send(CMD[x.dataset.e]);
}));

$('on').onclick = () => send(CMD.on);
$('off').onclick = () => send(CMD.off);

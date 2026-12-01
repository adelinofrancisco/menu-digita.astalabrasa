/**
 * Alertas sonoros sintetizados via Web Audio API (sem dependência de ficheiros MP3)
 * + suporte opcional à Notification API do navegador.
 */

let audioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx) {
    audioCtx = new AudioContextClass();
  }
  return audioCtx;
}

/**
 * Deve ser chamado num clique do utilizador para desbloquear o áudio em navegadores modernos.
 */
export async function unlockAudio() {
  try {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      await ctx.resume();
    }
    return Boolean(ctx && ctx.state === 'running');
  } catch {
    return false;
  }
}

function playToneSequence(notes) {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    notes.forEach(({ freq, start, duration, gain = 0.16, type = 'sine' }) => {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + start);

      gainNode.gain.setValueAtTime(0.0001, now + start);
      gainNode.gain.exponentialRampToValueAtTime(gain, now + start + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.start(now + start);
      osc.stop(now + start + duration + 0.03);
    });
  } catch {
    // Silencioso caso o navegador bloqueie áudio automático
  }
}

/**
 * Campainha alegre de 3 notas para Novo Pedido no Painel Admin
 */
export function playNewOrderSound() {
  playToneSequence([
    { freq: 523.25, start: 0, duration: 0.18, gain: 0.18, type: 'triangle' }, // C5
    { freq: 659.25, start: 0.14, duration: 0.2, gain: 0.18, type: 'triangle' }, // E5
    { freq: 783.99, start: 0.28, duration: 0.38, gain: 0.2, type: 'sine' }, // G5
  ]);
}

/**
 * Toque "ding-dong" para Chamado de Mesa (Empregado / Pedir a Conta)
 */
export function playTableCallSound() {
  playToneSequence([
    { freq: 880.0, start: 0, duration: 0.22, gain: 0.16, type: 'sine' }, // A5
    { freq: 659.25, start: 0.22, duration: 0.36, gain: 0.16, type: 'sine' }, // E5
  ]);
}

/**
 * Som suave para avisar o cliente que o pedido mudou de estado (ex: Pronto)
 */
export function playClientUpdateSound() {
  playToneSequence([
    { freq: 587.33, start: 0, duration: 0.14, gain: 0.12, type: 'sine' }, // D5
    { freq: 880.0, start: 0.12, duration: 0.24, gain: 0.14, type: 'sine' }, // A5
  ]);
}

export async function requestBrowserNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function sendBrowserNotification(title, body) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      tag: `astlabrasa-${Date.now()}`,
    });
  } catch {
    // Alguns ambientes mobile não permitem Notification construtor direto
  }
}

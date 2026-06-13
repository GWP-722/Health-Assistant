const listeners = new Set();

export function listen(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function toast(message, type = 'info', duration = 3000) {
  const id = Date.now() + Math.random();
  listeners.forEach(cb => cb({ id, message, type, duration }));
}

toast.success = (msg, dur) => toast(msg, 'success', dur);
toast.error = (msg, dur) => toast(msg, 'error', dur);
toast.info = (msg, dur) => toast(msg, 'info', dur);

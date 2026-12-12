const enc = new TextEncoder();
export const b64 = buf => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); };
export const ub64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export const randHex = (n = 16) => hex(crypto.getRandomValues(new Uint8Array(n)));
export const md5 = async s => hex(await crypto.subtle.digest('MD5', enc.encode(s)));
export const sha256hex = async d => hex(await crypto.subtle.digest('SHA-256', typeof d === 'string' ? enc.encode(d) : d));
export async function hmac(key, data, raw = false) {
  const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? enc.encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = await crypto.subtle.sign('HMAC', k, enc.encode(data));
  return raw ? s : hex(s);
}
export function safeEq(a = '', b = '') { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
export async function hashPassword(pw, salt = randHex(16)) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' }, k, 256);
  return `pbkdf2$${salt}$${hex(bits)}`;
}
export async function verifyPassword(pw, stored) { const salt = (stored || '').split('$')[1]; if (!salt) return false; return safeEq(await hashPassword(pw, salt), stored); }
async function aesKey(master) {
  if (!master || master.length < 16) throw new Error('MASTER_KEY is not configured or too short');
  return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode(master)), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function encrypt(master, plain) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(master), enc.encode(plain));
  return `enc:${b64(iv)}:${b64(c)}`;
}
export async function decrypt(master, v) {
  if (!v || !v.startsWith('enc:')) return v || '';
  const [, iv, c] = v.split(':');
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ub64(iv) }, await aesKey(master), ub64(c)));
}
export const mask = v => !v ? '' : v.length <= 8 ? '********' : v.slice(0, 3) + '********' + v.slice(-3);

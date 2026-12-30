const utf8 = new TextEncoder();
const magic = utf8.encode('OFFER01');
const max = 10 * 1024 * 1024;

async function key(password, salt) {
  const material = await crypto.subtle.importKey('raw', utf8.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2', hash:'SHA-256', iterations:600000, salt},
    material, {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
}

export async function seal(data, password) {
  if (password.length < 12) throw Error('Enter at least 12 characters.');
  const bytes = utf8.encode(JSON.stringify(data));
  if (bytes.length > max) throw Error('Backup exceeds 10 MB.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({name:'AES-GCM', iv}, await key(password, salt), bytes);
  return new Blob([magic, salt, iv, ciphertext], {type:'application/octet-stream'});
}

export async function unseal(file, password) {
  if (!file || file.size > max + 51 || file.size < 52) throw Error('Choose an Offer Lab .offer file under 10 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!magic.every((n,i) => bytes[i] === n)) throw Error('Unrecognized backup format.');
  try {
    const raw = await crypto.subtle.decrypt({name:'AES-GCM', iv:bytes.slice(23,35)},
      await key(password, bytes.slice(7,23)), bytes.slice(35));
    return JSON.parse(new TextDecoder().decode(raw));
  } catch {
    throw Error('Incorrect passphrase or damaged backup.');
  }
}

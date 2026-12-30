// Crypto for a page that came over plain http: what SEA asks for, and nothing else.
import * as aes from '@noble/ciphers/aes'
import * as nist from '@noble/curves/nist'
import * as sha2 from '@noble/hashes/sha2'

function subtleOf({ p256 }, { gcm }, { sha256 }) {
  const to = b =>
      btoa(String.fromCharCode(...b))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, ''),
    from = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
  const bytes = d =>
      d instanceof ArrayBuffer
        ? new Uint8Array(d)
        : ArrayBuffer.isView(d)
          ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength)
          : Uint8Array.from(d),
    plain = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
  const point = (x, y) => {
      const p = new Uint8Array(65)
      p[0] = 4
      p.set(from(x), 1)
      p.set(from(y), 33)
      return p
    },
    how = { prehash: true, lowS: false }
  return {
    async digest(_, d) {
      return plain(sha256(bytes(d)))
    },
    async generateKey(a) {
      const secret = p256.utils.randomSecretKey(),
        open = p256.getPublicKey(secret, false)
      return { publicKey: { type: 'public', algorithm: a, open }, privateKey: { type: 'private', algorithm: a, open, secret } }
    },
    async exportKey(_, k) {
      return {
        kty: 'EC',
        crv: 'P-256',
        ext: true,
        x: to(k.open.slice(1, 33)),
        y: to(k.open.slice(33)),
        ...(k.secret && { d: to(k.secret) }),
      }
    },
    async importKey(_, jwk, a) {
      return (a.name ?? a) === 'AES-GCM'
        ? { type: 'secret', algorithm: a, key: from(jwk.k) }
        : { type: jwk.d ? 'private' : 'public', algorithm: a, open: point(jwk.x, jwk.y), ...(jwk.d && { secret: from(jwk.d) }) }
    },
    async sign(_, k, d) {
      return plain(p256.sign(bytes(d), k.secret, how))
    },
    async verify(_, k, s, d) {
      try {
        return p256.verify(bytes(s), bytes(d), k.open, how)
      } catch {
        return false
      }
    },
    async deriveBits(a, k) {
      return plain(p256.getSharedSecret(k.secret, a.public.open, true).slice(1))
    },
    async encrypt(a, k, d) {
      return plain(gcm(k.key, bytes(a.iv)).encrypt(bytes(d)))
    },
    async decrypt(a, k, d) {
      return plain(gcm(k.key, bytes(a.iv)).decrypt(bytes(d)))
    },
  }
}

const subtle = subtleOf(nist, aes, sha2)

export { subtle }

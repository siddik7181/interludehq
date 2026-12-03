import { describe, it, expect } from 'vitest';
import { decryptFrame, encryptFrame, generateRoomKey, importRoomKey } from './crypto';

describe('E2E AES-GCM frame crypto', () => {
  it('encrypts and decrypts binary Yjs frames with random IVs', async () => {
    const keyStr = generateRoomKey();
    const key = await importRoomKey(keyStr);
    const payload = new TextEncoder().encode('hello retro room');

    const frame1 = await encryptFrame(key, payload);
    const frame2 = await encryptFrame(key, payload);

    // Ciphertexts must differ because each frame uses a fresh random 12-byte IV.
    expect(frame1).not.toEqual(frame2);

    const decrypted = await decryptFrame(key, frame1);
    expect(new TextDecoder().decode(decrypted)).toBe('hello retro room');
  });

  it('rejects decryption with a different room key', async () => {
    const key1 = await importRoomKey(generateRoomKey());
    const key2 = await importRoomKey(generateRoomKey());
    const frame = await encryptFrame(key1, new Uint8Array([1, 2, 3, 4]));

    await expect(decryptFrame(key2, frame)).rejects.toThrow();
  });
});

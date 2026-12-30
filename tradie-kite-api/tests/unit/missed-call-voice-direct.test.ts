import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { direct, readWave, writeWave } from '../../scripts/voice-direct'
import { runDirectRealtime } from '../../src/services/missed-call/direct-realtime'
import { directGreeting } from '../../src/services/missed-call/voice-copy'

vi.mock('../../src/services/missed-call/direct-realtime', () => ({ runDirectRealtime: vi.fn() }))
vi.mock('node:child_process', () => ({ execFileSync: () => { throw Error('Unexpected subprocess') } }))

const audio = Buffer.alloc(4800, 7)

describe('Direct voice input', () => {
  afterEach(() => { vi.restoreAllMocks() })
  it('keeps only PCM, including when a padded metadata chunk precedes the audio', () => {
    const file = writeWave(audio)
    expect(readWave(file)).toEqual(audio)
    const chunk = Buffer.from('JUNK\x03\x00\x00\x00abc\x00')
    const extra = Buffer.concat([file.subarray(0, 36), chunk, file.subarray(36)])
    extra.writeUInt32LE(extra.length - 8, 4)
    expect(readWave(extra)).toEqual(audio)
  })
  it.each([0, 4, 8, 12, 16, 20, 22, 24, 28, 32, 34, 36, 40])('rejects malformed audio header at %i', offset => {
    const file = writeWave(audio)
    file[offset] ^= 1
    expect(() => readWave(file)).toThrow()
  })
  it.each([0, 4798, 4801, 384002])('rejects out-of-bounds or misaligned audio (%i bytes)', bytes => {
    expect(() => readWave(writeWave(Buffer.alloc(bytes)))).toThrow()
  })
  it('rejects a second data block rather than silently sending different content', () => {
    const file = Buffer.concat([writeWave(audio), writeWave(audio).subarray(36)])
    file.writeUInt32LE(file.length - 8, 4)
    expect(() => readWave(file)).toThrow()
  })
  it('requires a single source, keeps offline checks local and does not read credentials', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'test-voice-'))
    const path = join(dir, 'sample.wav')
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    try {
      writeFileSync(path, writeWave(audio))
      await direct([])
      expect(log.mock.calls.flat().filter(line => line === directGreeting)).toHaveLength(1)
      expect(directGreeting.match(/\bAI\b/g)).toHaveLength(1)
      await direct(['--wav', path])
      await expect(direct(['--wav', path, '--mic', '--live'])).rejects.toThrow('voice:direct')
      await expect(direct(['--live', '--wav', path])).rejects.toThrow('dedicated Voice')
      expect(log.mock.calls.flat().join(' ')).not.toContain('sample.wav')
      expect(runDirectRealtime).not.toHaveBeenCalled()
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })
})

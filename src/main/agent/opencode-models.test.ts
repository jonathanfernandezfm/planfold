import { describe, it, expect } from 'vitest'
import { parseOpenCodeConfig } from './opencode-models'

describe('parseOpenCodeConfig', () => {
  it('returns [] for empty string', () => {
    expect(parseOpenCodeConfig('')).toEqual([])
  })

  it('returns [] for invalid JSON', () => {
    expect(parseOpenCodeConfig('not json')).toEqual([])
    expect(parseOpenCodeConfig('{bad: json}')).toEqual([])
  })

  it('returns [] for valid JSON with no known fields', () => {
    expect(parseOpenCodeConfig('{}')).toEqual([])
    expect(parseOpenCodeConfig('{"theme": "dark"}')).toEqual([])
  })

  it('returns [] for non-object JSON', () => {
    expect(parseOpenCodeConfig('"string"')).toEqual([])
    expect(parseOpenCodeConfig('42')).toEqual([])
    expect(parseOpenCodeConfig('null')).toEqual([])
  })

  it('parses provider.models array with unqualified model IDs', () => {
    const config = JSON.stringify({
      provider: {
        openai: {
          models: ['gpt-4o', 'gpt-4o-mini']
        }
      }
    })
    expect(parseOpenCodeConfig(config)).toEqual(['openai/gpt-4o', 'openai/gpt-4o-mini'])
  })

  it('parses provider.models array with already-qualified model IDs (passthrough)', () => {
    const config = JSON.stringify({
      provider: {
        openai: {
          models: ['openai/gpt-4o']
        }
      }
    })
    expect(parseOpenCodeConfig(config)).toEqual(['openai/gpt-4o'])
  })

  it('parses multiple providers', () => {
    const config = JSON.stringify({
      provider: {
        anthropic: { models: ['claude-3-5-sonnet'] },
        openai: { models: ['gpt-4o'] }
      }
    })
    const result = parseOpenCodeConfig(config)
    expect(result).toContain('anthropic/claude-3-5-sonnet')
    expect(result).toContain('openai/gpt-4o')
    expect(result).toHaveLength(2)
  })

  it('parses provider.models with object entries (id field)', () => {
    const config = JSON.stringify({
      provider: {
        anthropic: {
          models: [{ id: 'claude-3-5-sonnet', maxTokens: 8192 }]
        }
      }
    })
    expect(parseOpenCodeConfig(config)).toEqual(['anthropic/claude-3-5-sonnet'])
  })

  it('parses top-level model field', () => {
    const config = JSON.stringify({ model: 'anthropic/claude-3-5-sonnet' })
    expect(parseOpenCodeConfig(config)).toEqual(['anthropic/claude-3-5-sonnet'])
  })

  it('includes top-level model field alongside provider models (no duplicate)', () => {
    const config = JSON.stringify({
      provider: {
        anthropic: { models: ['claude-3-5-sonnet'] }
      },
      model: 'anthropic/claude-3-5-sonnet'
    })
    // The top-level model is already in provider list → not duplicated
    const result = parseOpenCodeConfig(config)
    expect(result.filter((m) => m === 'anthropic/claude-3-5-sonnet')).toHaveLength(1)
  })

  it('includes top-level model field when not already present', () => {
    const config = JSON.stringify({
      provider: {
        openai: { models: ['gpt-4o'] }
      },
      model: 'anthropic/claude-3-5-sonnet'
    })
    const result = parseOpenCodeConfig(config)
    expect(result).toContain('openai/gpt-4o')
    expect(result).toContain('anthropic/claude-3-5-sonnet')
  })

  it('strips JSONC single-line comments', () => {
    const config = `{
      // This is a comment
      "provider": {
        "openai": {
          "models": ["gpt-4o"] // inline comment
        }
      }
    }`
    expect(parseOpenCodeConfig(config)).toEqual(['openai/gpt-4o'])
  })

  it('strips JSONC block comments', () => {
    const config = `{
      /* block comment */
      "provider": {
        "openai": {
          /* another block */
          "models": ["gpt-4o"]
        }
      }
    }`
    expect(parseOpenCodeConfig(config)).toEqual(['openai/gpt-4o'])
  })

  it('skips non-array models fields', () => {
    const config = JSON.stringify({
      provider: {
        openai: { models: 'not-an-array' }
      }
    })
    expect(parseOpenCodeConfig(config)).toEqual([])
  })

  it('skips empty string model entries', () => {
    const config = JSON.stringify({
      provider: {
        openai: { models: ['', '  ', 'gpt-4o'] }
      }
    })
    expect(parseOpenCodeConfig(config)).toEqual(['openai/gpt-4o'])
  })

  it('handles provider map with non-object values gracefully', () => {
    const config = JSON.stringify({
      provider: {
        openai: null,
        anthropic: 'string',
        google: { models: ['gemini-2.0-flash'] }
      }
    })
    expect(parseOpenCodeConfig(config)).toEqual(['google/gemini-2.0-flash'])
  })
})

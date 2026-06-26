import { executeTool, assertInsideDirs } from './anthropic-tools'

export { executeTool, assertInsideDirs }

/** Responses-API function tools (flat shape). Same three read-only tools as the CLI/Anthropic backends. */
export const OPENAI_TOOLS = [
  {
    type: 'function' as const,
    name: 'Read',
    description: 'Read a file from disk',
    parameters: {
      type: 'object',
      properties: { file_path: { type: 'string' } },
      required: ['file_path'],
      additionalProperties: false
    },
    strict: false
  },
  {
    type: 'function' as const,
    name: 'Grep',
    description: 'Search file contents by regular-expression pattern',
    parameters: {
      type: 'object',
      properties: { pattern: { type: 'string' }, path: { type: 'string' } },
      required: ['pattern'],
      additionalProperties: false
    },
    strict: false
  },
  {
    type: 'function' as const,
    name: 'Glob',
    description: 'Find files matching a glob pattern',
    parameters: {
      type: 'object',
      properties: { pattern: { type: 'string' } },
      required: ['pattern'],
      additionalProperties: false
    },
    strict: false
  }
]

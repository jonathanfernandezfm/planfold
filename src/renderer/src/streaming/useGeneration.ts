import { useCallback, useEffect, useRef, useState } from 'react'
import type { Activity, AgentEvent, GenerateRequest } from '@shared/agent'

export type GenStatus = 'idle' | 'drafting' | 'done' | 'error'

export interface GenerationState {
  raw: string
  thinking: string
  activities: Activity[]
  status: GenStatus
  start: (req: GenerateRequest) => Promise<void>
  cancel: () => void
}

export function useGeneration(): GenerationState {
  const [raw, setRaw] = useState('')
  const [thinking, setThinking] = useState('')
  const [activities, setActivities] = useState<Activity[]>([])
  const [status, setStatus] = useState<GenStatus>('idle')
  const runIdRef = useRef<string | null>(null)
  const unsubRef = useRef<(() => void) | null>(null)

  useEffect(() => () => {
    unsubRef.current?.()
    unsubRef.current = null
  }, [])

  const cleanup = useCallback((): void => {
    unsubRef.current?.()
    unsubRef.current = null
  }, [])

  const apply = useCallback(
    (event: AgentEvent): void => {
      if (event.type === 'text') setRaw((r) => r + event.text)
      else if (event.type === 'thinking') setThinking((t) => t + event.text)
      else if (event.type === 'activity') setActivities((a) => [...a, event.activity])
      else if (event.type === 'done') {
        setStatus('done')
        cleanup()
      } else if (event.type === 'error') {
        setStatus('error')
        cleanup()
      }
    },
    [cleanup]
  )

  const start = useCallback(
    async (req: GenerateRequest): Promise<void> => {
      cleanup()                                  // dispose any prior subscription first
      setRaw('')
      setThinking('')
      setActivities([])
      setStatus('drafting')
      let currentRunId: string
      try {
        currentRunId = await window.planfold.startGeneration(req)
      } catch (err) {
        setStatus('idle')
        // eslint-disable-next-line no-console
        console.error('[planfold] startGeneration failed', err)
        throw err                                // let the caller reset its own flags
      }
      runIdRef.current = currentRunId
      unsubRef.current = window.planfold.onAgentEvent(({ runId, event }) => {
        if (runId !== currentRunId) return
        apply(event)
      })
    },
    [apply, cleanup]
  )

  const cancel = useCallback((): void => {
    if (runIdRef.current) window.planfold.cancelGeneration(runIdRef.current)
    runIdRef.current = null
    setRaw('')
    setThinking('')
    setActivities([])
    setStatus('idle')
    cleanup()
  }, [cleanup])

  return { raw, thinking, activities, status, start, cancel }
}

import { useEffect, useRef, useState } from 'react'

import type { BackendClient, ExecutionEvent, JobDetail } from '../../backend/BackendClient'

const pollDelayMs = 1000

export function useExecutionMonitor(client : BackendClient, jobId : string){
    const [detail, setDetail] = useState<JobDetail | null>(null)
    const [events, setEvents] = useState<ExecutionEvent[]>([])
    const [hasError, setHasError] = useState(false)
    const [attempt, setAttempt] = useState(0)
    const cursor = useRef(0)

    useEffect(() => {
        let active = true
        let timer : number | undefined

        async function poll() {
            try{
                const [nextDetail, batch] = await Promise.all([
                    client.getJob(jobId),
                    client.getRunEvents(jobId, cursor.current)
                ])

                if(!active) return

                setDetail(nextDetail)
                cursor.current = batch.next_sequence

                if (batch.events.length > 0){
                    setEvents((previous) => [...previous, ...batch.events])
                }
                
                const jobIsActive =
                    nextDetail.state === 'queued' || nextDetail.state === 'running'

                if (jobIsActive || !batch.terminal){
                    timer = window.setTimeout(() => void poll(), pollDelayMs)
                }
            }catch{
                if (active) setHasError(true)
            }
        }

        void poll()

        return () => {
            active = false
            if(timer !== undefined) window.clearTimeout(timer)
        }
    }, [client, jobId, attempt])

    function retry(){
        setHasError(false)
        setAttempt((previous) => previous + 1)
    }

    return {detail, events, hasError, retry}
}
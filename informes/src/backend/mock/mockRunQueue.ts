import type {
    CompleteRunSumary,
    ExecutionEvent,
    ExecutionStageId,
    JobDetail,
    ListRunsResult,
    RunEventsResult,
    RunRequest, 
    //SectionId, -> no se usa 
    StartRunRequest, 
    StartRunResult
} from '../BackendClient'

const preflightLifetimeMs = 5 * 60 * 1000
const queueWaitMs = 1500
const stageDurationMs = 2000

type MockJob = {
    runId: string
    identity: RunRequest['identity']
    period: string
    stageIds: ExecutionStageId[]
    events: ExecutionEvent[]
    startsAt: number
    endsAt: number
}

const approvals = new Map<string, {
    signature: string
    expiresAt: number
}>()

const jobsByRequest = new Map<string, {
    signature: string
    jobId: string
}>()

const jobsById = new Map<string, MockJob>()

function requestSignature(request: RunRequest) {
    const {identity, period, sections, session_token} = request

    return JSON.stringify([
        identity.customer_key,
        identity.sid,
        identity.mandante,
        period,
        sections,
        session_token
    ])
}

export function issueMockPreflight(request: RunRequest){
    const token = `mock-preflight-${crypto.randomUUID()}`

    approvals.set(token, {
        signature: requestSignature(request),
        expiresAt: Date.now() + preflightLifetimeMs
    })

    return token
}

function createMockJob({identity, period, sections}: RunRequest): MockJob{
    const stageIds: ExecutionStageId[] = [
        ...sections,
        'compose_report',
        'register_run',
    ]

    const startsAt = Date.now() + queueWaitMs

    const events = stageIds.flatMap<ExecutionEvent>((stageId, index) => {
        const stageStart = startsAt + index * stageDurationMs
        const stageEnd = stageStart + stageDurationMs

        return [
            {
                sequence: index * 2 + 1,
                timestamp: new Date(stageStart).toISOString(),
                stage_id: stageId,
                state: 'running',
                message: 'Etapa iniciada'
            },
            {
                sequence: index * 2 + 2,
                timestamp: new Date(stageEnd).toISOString(),
                stage_id: stageId,
                state: 'success',
                message: 'Etapa completada'
            },
        ]
    })

    return {
        runId: `mock-run-${crypto.randomUUID()}`,
        identity: {...identity},
        period,
        stageIds,
        events,
        startsAt,
        endsAt: startsAt + stageIds.length * stageDurationMs,
    }
}

export function enqueueMockRun(request: StartRunRequest) : StartRunResult {
    if(request.confirm_navigation !== true || !request.request_id.trim()){
        throw new Error('Confirma la solicitud antes de empezar.')
    }

    const signature = requestSignature(request)
    const previous = jobsByRequest.get(request.request_id)

    if(previous) {
        if(previous.signature !== signature){
            throw new Error('Este identificador ya corresponde a otra solicitud. Por favor, genera un nuevo identificador.')
        }

        const {job_id, run_id, state} = readMockJob(previous.jobId)
        return {job_id, run_id, state}
    }

    const approval = approvals.get(request.preflight_token)

    if(!approval || approval.signature !== signature){
        throw new Error('Vuelve a validar la solicitud actual')
    }

    if(Date.now() >= approval.expiresAt){
        approvals.delete(request.preflight_token)
        throw new Error('La validación de la solicitud ha caducado. Vuelve a intentarlo')
    }

    const jobId = `mock-job-${crypto.randomUUID()}`

    jobsById.set(jobId, createMockJob(request))
    jobsByRequest.set(request.request_id, {signature, jobId})
    approvals.delete(request.preflight_token)

    return {job_id: jobId, run_id: null, state: 'queued'}
}

    function findMockJob (jobId: string) : MockJob{
        const job = jobsById.get(jobId)

        if(!job){
            throw new Error('El trabajo ya no está disponible')
        }

        return job
    }

    export function readMockJob (jobId: string) : JobDetail{
        const job = findMockJob(jobId)
        const now = Date.now()
        const finished = now >= job.endsAt
        const started = now >= job.startsAt

        return {
            job_id: jobId,
            run_id: finished ? job.runId : null,
            state : finished ? 'succeeded' : started ? 'running' : 'queued',
            operation: 'generate_report',
            stage_ids: job.stageIds,
            error: null,
        }
    }

    export function readMockRunEvents(
        jobId: string,
        afterSequence = 0,
    ): RunEventsResult {
        const job = findMockJob(jobId)
        const now = Date.now()

        const events = job.events.filter((event) => 
            event.sequence > afterSequence && Date.parse(event.timestamp) <= now,
        )

        return{
            events,
            next_sequence: events.at(-1)?.sequence ?? afterSequence,
            terminal: now >= job.endsAt
        }
    }

    export function listMockRuns() : ListRunsResult{
        const now = Date.now()
        const items : CompleteRunSumary[] = []

        for(const [jobId, job] of jobsById){
            if(job.endsAt > now) continue

            items.push({
                run_id: job.runId,
                job_id: jobId,
                identity: {...job.identity},
                period: job.period,
                finished_at: new Date(job.endsAt).toISOString(),
            })
        }

        items.sort((first, second) =>
            second.finished_at.localeCompare(first.finished_at),
        )

        return {items, next_cursor: null}
    }

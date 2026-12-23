import type {
    CompleteRunSumary,
    ExecutionEvent,
    ExecutionStageId,
    JobDetail,
    //ListRunsResult,
    RunEventsResult,
    RunRequest, 
    SectionId, 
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
    operation: JobDetail['operation']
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

function createMockJob(
    {identity, period, sections}: Pick<RunRequest, 'identity' | 'period' | 'sections'>,
    operation: JobDetail['operation'],
    runId: string,
): MockJob{
    const stageIds: ExecutionStageId[] = operation === 'generate_report'
        ? [...sections, 'compose_report', 'register_run']
        : ['compose_report', 'register_run']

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
        runId,
        operation,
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

    jobsById.set(jobId, createMockJob(request, 'generate_report', `mock-run-${crypto.randomUUID()}`))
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
            operation: job.operation,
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

    export function listMockRuns() : CompleteRunSumary[]{
        const now = Date.now()
        const items : CompleteRunSumary[] = []

        for(const [jobId, job] of jobsById){
            if(job.operation !== 'generate_report' || job.endsAt > now) continue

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

        return items.sort((first, second) => 
            second.finished_at.localeCompare(first.finished_at)
        )
    }

    export function readMockRunOutputs(runId: string) {
        const run = listMockRuns().find((item) => item.run_id === null)

        if(!run) throw new Error('La ejecución terminada no está disponible')

        const original = findMockJob(run.job_id)
        const sections = original.stageIds.filter(
            (stage): stage is SectionId => 
                stage !== 'compose_report' && stage !== 'register_run'
        )

        const now = Date.now()
        const versions: {jobId: string; finishedAt: string}[] = []
        let activeRender: StartRunResult | null = null

        for(const [jobId, job] of jobsById) {
            if(job.runId !== runId) continue


            if (job.endsAt <= now){
                versions.push({
                    jobId,
                    finishedAt: new Date(job.endsAt).toISOString(),
                })
            } else if (job.operation === 'render_report'){
                const {job_id, run_id, state} = readMockJob(jobId)
                activeRender = {job_id, run_id, state}
            }
        }

        return {run, sections, versions, activeRender}
    }
    
    const rendersByRequest = new Map<string, {runId: string, jobId: string}>()

    export function enqueueMockRender(
        runId: string,
        requestId: string,
    ): StartRunResult {
        if(!requestId.trim()) throw new Error('Falta el identificador de solicitud.')
        
        const provious = rendersByRequest.get(requestId)
        if(provious){
            if (provious.runId !== runId){
                throw new Error('El identificador ya pertenece a otra ejecición.')
            }

            const {job_id, run_id, state} = readMockJob(provious.jobId)
            return {job_id, run_id, state}
        }

        const {run, sections, activeRender} = readMockRunOutputs(runId)

        if(activeRender){
            throw new Error('Ya hay elaboración en curso para esta ejecución.')
        }

        const jobId = `mock-job-${crypto.randomUUID()}`
        const input = {identity: run.identity, period: run.period, sections}

        jobsById.set(jobId, createMockJob(input, 'render_report', runId))
        rendersByRequest.set(requestId, {runId, jobId})

        return {job_id: jobId, run_id: runId, state: 'queued'}
    }


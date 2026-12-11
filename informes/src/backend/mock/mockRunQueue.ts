import type {RunRequest, StartRunRequest, StartRunResult} from '../BackendClient'

const preflightLifetimeMs = 5 * 60 * 1000

const approvals = new Map<string, {
    signature: string
    expiresAt: number
}>()

const jobsByRequest = new Map<string, {
    signature: string
    job: StartRunResult
}>()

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
    const token = 'mock-preflight-${crypto.randomUUID()}'

    approvals.set(token, {
        signature: requestSignature(request),
        expiresAt: Date.now() + preflightLifetimeMs
    })

    return token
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
        return previous.job
    }

    const approval = approvals.get(request.preflight_token)

    if(!approval || approval.signature !== signature){
        throw new Error('Vuelve a validar la solicitud actual')
    }

    if(Date.now() >= approval.expiresAt){
        approvals.delete(request.preflight_token)
        throw new Error('La validación de la solicitud ha caducado. Vuelve a intentarlo')
    }

    const job: StartRunResult = {
        job_id: 'mock-job-${crypto.randomUUID()}',
        run_id: null,
        state: 'queued',
    }

    jobsByRequest.set(request.request_id, {signature,job})
    approvals.delete(request.preflight_token)

    return job
}
import type { 
    BackendClient,
    ExecutionStageId,
    ExecutionStageState,
    JobState, 
    StartRunResult 
} from "../../backend/BackendClient";

import { useExecutionMonitor } from "./useExecutionMonitor";

const jobLabels : Record<JobState, string> = {
    queued: "En cola",
    running: "En ejecución",
    succeeded: "Finalizado",
    failed: "Fallido",
    interrupted: "Interrumpido",
}

const stageLabels: Record<ExecutionStageId, string> = {
    performance: 'Rendimiento',
    transports: 'Transportes',
    response_times: 'Tiempos de respuesta',
    compose_report: 'Composición de informe',
    register_run: 'Registro de ejecución',
}

const stageStateLabels : Record<ExecutionStageState, string> = {
    pending: 'Pendiente',
    running: 'En ejecución',
    success: 'Completado',
    failed: 'Fallido',
    interrupted: 'Interrumpido',
}

const eventClock = new Intl.DateTimeFormat('es-PE', {
    timeStyle: 'medium'
})

type JobMonitorProps = {
    client: BackendClient
    job: StartRunResult
}

export function JobMonitor({client, job} : JobMonitorProps){
    const{detail, events, hasError, retry} = useExecutionMonitor(client, job.job_id)
    const state = detail?.state ?? job.state
    const latestByStage = new Map(events.map((event) => [event.stage_id, event]))

    return(
        <>
            <dl>
                <dt>Identificador de trabajo</dt>
                <dd><code>{job.job_id}</code></dd>

                <dt>Estado</dt>
                <dd role="status">{jobLabels[state]}</dd>

                {detail?.run_id && (
                    <>
                        <dt>Identificador de ejecución</dt>
                        <dd><code>{detail.run_id}</code></dd>
                    </>
                )}
            </dl>

            {hasError && (
                <div>
                    <p role="alert"> No se pudo actualizar el seguimiento</p>
                    <button type="button" onClick={retry}>Volver a consultar</button>
                </div>
            )}

            {detail?.error && <p role="alert">{detail.error.message}</p>}
            {state === 'succeeded' && <p>Terminó la ejecución</p>}

            <h2>Etapas</h2>
            {detail ? (
                <ol>
                    {detail.stage_ids.map((stageId) => {
                        const stageState = latestByStage.get(stageId)?.state ?? 'pending'

                        return(
                            <li key={stageId}>
                                {stageLabels[stageId]}.{stageStateLabels[stageState]}
                            </li>
                        )
                    })}
                </ol>
            ):(
                <p>{hasError ? 'Etapas sin cargar.' : 'Cargando etapas'}</p>
            )}

            <h2>Eventos</h2>
            {events.length === 0 ? (
                <p>Todavía no hay eventos</p>
            ) : (
                <ol>
                    {events.map((event) => (
                        <li key={event.sequence}>
                            <time dateTime={event.timestamp}>
                                {eventClock.format(new Date(event.timestamp))}
                            </time>
                            {'.'}{stageLabels[event.stage_id]}{'.'}{event.message}
                        </li>
                    ))}
                </ol>
            )}
        </>
    )
}

export function ExecutionsPage({client, job}: {
    client: BackendClient
    job: StartRunResult | null
}){
    return(
        <section aria-labelledby="executions-tittle">
            <h1 id="executions-tittle"> Ejecuciones</h1>
            {job ? (
                <JobMonitor key={job.job_id} client={client} job={job}/>
            ) : (
                <p>Todavía no hay trabajos. Crea un nuevo informe</p>
            )}
        </section>
    )
}
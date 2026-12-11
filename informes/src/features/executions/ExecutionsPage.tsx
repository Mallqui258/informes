import type { JobState, StartRunResult } from "../../backend/BackendClient";

const stateLabels: Record<JobState, string> = {
    queued: "En cola",
    running: "En ejecución",
    succeeded: "Completado",
    failed: "Fallido",
    interrupted: "Cancelado",
}

export function ExecutionsPage({job}: {job: StartRunResult | null}){

    return (
        <section aria-labelledby="executions-title">
            <h1 id="executions-title">Ejecuciones</h1>

            {job ? (
                <dl>
                    <dt>Identificador de trabajo</dt>
                    <dd><code>{job.job_id}</code></dd>

                    <dt>Estado</dt>
                    <dd>{stateLabels[job.state]}</dd>
                </dl>
                ) : (
                    <p>No hay ejecuciones disponibles.</p>
                )
            }
        </section>
    )
}
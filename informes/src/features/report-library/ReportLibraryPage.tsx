import { useEffect, useState } from 'react';

import type { BackendClient, CompleteRunSumary } from '../../backend/BackendClient';

import { JobMonitor } from '../executions/ExecutionsPage';

type LibraryState = 
    | {status: 'loading'}
    | {status: 'error'}
    | {status: 'ready'; runs: CompleteRunSumary[]}

    const finishedDate = new Intl.DateTimeFormat('es-PE', {
        dateStyle: 'short',
        timeStyle: 'short',
    })

export function ReportLibraryPage({client} : {client : BackendClient}) {
    const [state, setState] = useState<LibraryState>({status : 'loading'})
    const [refreshCount, setRefreshCount] = useState(0)
    const [selectedRunId, setSelectedRunId] = useState<string | null>(null)

    useEffect(() => {
        let active = true

        client.listRuns()
            .then(({items}) => {
                if(active) setState({status : 'ready', runs : items})
            })
            .catch(() => {
                if(active) setState ({status : 'error'})
            })

        return () => {
            active = false
        }
    },[client, refreshCount])

    function refreshRuns() {
        setState({status : 'loading'})
        setRefreshCount((previous) => previous + 1)
    }

    const runs = state.status === 'ready' ? state.runs : []
    const selectedRun = runs.find((run) => run.run_id === selectedRunId)

    return(
        <section aria-labelledby='library-title'>
            <h1 id='library-title'>Biblioteca</h1>
            <p>Ejecuciones terminadas en esta sesión</p>

            <button type='button' onClick={refreshRuns} disabled={state.status==='loading'}>
                Actualizar lista
            </button>

            {state.status === 'loading' && <p role='status'>Cargando ejecuciones...</p>}

            {state.status === 'error' && (
                <p role='alert'>No se pudo cargar la lista. Actualizar la lista para volver a intentarlo</p>
            )}

            {state.status === 'ready' && runs.length === 0 && (
                <p>Todavía no hay ejecuciones terminadas</p>
            )}

            {runs.length > 0 && (
                <ul>
                    {runs.map((run) => {
                        const {customer_key, sid, mandante} = run.identity

                        return(
                            <li key={run.run_id}>
                                <strong>{customer_key}.{sid}/{mandante}</strong>
                                {'.'}{run.period}
                                {'.'}
                                <time dateTime="finished_at">
                                    {finishedDate.format(new Date(run.finished_at))}
                                </time>
                                {''}
                                <button 
                                    type='button' 
                                    aria-pressed={selectedRunId === run.run_id} 
                                    onClick={() => setSelectedRunId(run.run_id)}
                                >
                                    Ver estapas  y eventos
                                </button>
                            </li>
                        )
                    })}
                </ul>
            )}

            {selectedRun && (
                <section aria-labelledby='library-run-section'>
                    <h2 id='library-run-title'>
                        Detalle de ejecución . {selectedRun.period}
                    </h2>

                    <JobMonitor
                        key = {selectedRun.job_id}
                        client = {client}
                        job = {{
                            job_id: selectedRun.job_id,
                            run_id: selectedRun.job_id,
                            state: 'succeeded',
                        }}
                    />
                </section>
            )}
        </section>
    )
}
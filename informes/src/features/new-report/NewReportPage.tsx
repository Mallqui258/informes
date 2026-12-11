import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type {
  BackendClient,
  CustomerCatalog,
  PreflightResult,
  ReportProfile,
  ReportSystem,
  RunRequest,
  SapSession,
  SectionId,
  StartRunResult,
} from '../../backend/BackendClient'
import './NewReportPage.css'

const sectionLabels: Record<SectionId, string> = {
  performance: 'Rendimiento',
  transports: 'Transportes',
  response_times: 'Tiempos de respuesta',
}

type CatalogState =
  | { status: 'loading' | 'error' }
  | { status: 'ready'; catalog: CustomerCatalog; sessions: readonly SapSession[] }

type ValidationState =
  | { status: 'idle' | 'loading' | 'error' }
  | { status: 'complete'; result: PreflightResult }

function systemKey(system: ReportSystem) {
  return `${system.identity.sid}/${system.identity.mandante}`
}

type NewReportPageProps = {
  client: BackendClient
  onRunStarted: (job: StartRunResult) => void
}

export function NewReportPage({client, onRunStarted}: NewReportPageProps){
  const [data, setData] = useState<CatalogState>({ status: 'loading' })
  const [customerKey, setCustomerKey] = useState('')
  const [system, setSystem] = useState<ReportSystem | null>(null)
  const [period, setPeriod] = useState('')
  const [profile, setProfile] = useState<ReportProfile | null>(null)
  const [profileError, setProfileError] = useState(false)
  const [sectionIds, setSectionIds] = useState<SectionId[]>([])
  const [sessionToken, setSessionToken] = useState('')
  const [validation, setValidation] = useState<ValidationState>({ status: 'idle' })
  const [confirmed, setConfirmed] = useState(false)
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState('') // Ya existe
  const requestId = useRef<string | null>(null)
  const startInProgress = useRef(false)

  useEffect(() => {
    let active = true
    Promise.all([client.listCustomers(), client.listSessions()])
      .then(([catalog, sessions]) => {
        if (active) setData({ status: 'ready', catalog, sessions })
      })
      .catch(() => {
        if (active) setData({ status: 'error' })
      })

    return () => {
      active = false
    }
  }, [client])

  useEffect(() => {
    if (!system) return

    let active = true
    client.getProfile(system.identity)
      .then(({ profile }) => {
        if (!active) return
        setProfile(profile)
        setSectionIds(profile.sections.map(({ section_id }) => section_id))
      })
      .catch(() => {
        if (active) setProfileError(true)
      })

    return () => {
      active = false
    }
  }, [client, system])

  const customers = data.status === 'ready' ? data.catalog.customers : []
  const systems = data.status === 'ready'
    ? data.catalog.systems.filter(({ identity }) => identity.customer_key === customerKey)
    : []
  const matchingSessions = system && data.status === 'ready'
    ? data.sessions.filter(({ sid, mandante }) =>
        sid === system.identity.sid && mandante === system.identity.mandante,
      )
    : []
  
  const result = validation.status === 'complete' ? validation.result : null
  const canConfirm = !!(result?.preflight_token && result.scope.fulfills_profile && !result.blockers.length)
  const validating = validation.status === 'loading'
  const bussy = validating || starting

  const request: RunRequest | null = 
    system && profile && period && sectionIds.length > 0 && sessionToken
    ?{
      identity: system.identity,
      period,
      sections: sectionIds,
      session_token: sessionToken,
    }
    : null
  
  const canValidate = request !== null && !bussy
  
  function invalidateValidation() {
    setValidation({ status: 'idle' })
    setConfirmed(false)
    setStartError('')
    requestId.current = null
  }

  function changeSystem(nextSystem: ReportSystem | null) {
    setSystem(nextSystem)
    setProfile(null)
    setProfileError(false)
    setSectionIds([])
    setSessionToken('')
    invalidateValidation()
  }

  function toggleSection(id: SectionId, checked: boolean) {
    setSectionIds((previous) =>
      (profile?.sections ?? [])
        .map(({ section_id }) => section_id)
        .filter((sectionId) => sectionId === id ? checked : previous.includes(sectionId)),
    )
    invalidateValidation()
  }

  async function validateRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canValidate || !system) return

    setConfirmed(false)
    setStartError('')
    setValidation({ status: 'loading' })
    try {
      const result = await client.preflight(request)
      setValidation({ status: 'complete', result })
    } catch {
      setValidation({ status: 'error' })
    }
  }

  async function startGeneration(){
    const token = result?.preflight_token

    if(!request || !token || !confirmed || startInProgress.current){
      return
    }

    startInProgress.current = true
    setStarting(true)
    setStartError('')

    try{
      const id = requestId.current ?? crypto.randomUUID()
      requestId.current = id

      const job = await client.startRun({
        ...request,
        preflight_token: token,
        confirm_navigation: true,
        request_id: id,
      })

      onRunStarted(job)
    }catch (error){
      setStartError(
        error instanceof Error
          ? error.message
          : 'No se pudo iniciar la generación del informe. Intenta de nuevo.'
      )
    }finally{
      startInProgress.current = false
      setStarting(false)
    }
  }

  return (
    <section className="new-report" aria-labelledby="new-report-title">
      <header className="new-report__header">
        <div>
          <h1 id="new-report-title">Nuevo informe</h1>
          <p>Configura el informe mensual y prevalida la solicitud.</p>
        </div>
        
      </header>

      {data.status === 'loading' && <p role="status">Cargando clientes y sesiones SAP…</p>}
      {data.status === 'error' && (
        <p role="alert">No se pudieron cargar los datos. Vuelve a abrir Nuevo informe para reintentar.</p>
      )}
      {data.status === 'ready' && customers.length === 0 && <p>No hay clientes disponibles.</p>}
      {customers.length > 0 && (
        <form className="new-report__form" onSubmit={(event) => void validateRequest(event)}>
          <fieldset className="new-report__card" disabled={validating}>
            <legend>Datos del informe</legend>
            <div className="new-report__fields">
              <label>
                Cliente
                <select
                  value={customerKey}
                  required
                  onChange={(event) => {
                    setCustomerKey(event.target.value)
                    changeSystem(null)
                  }}
                >
                  <option value="">Selecciona un cliente</option>
                  {customers.map(({ customer_key, display_name }) => (
                    <option key={customer_key} value={customer_key}>{display_name}</option>
                  ))}
                </select>
              </label>

              <label>
                Sistema y mandante
                <select
                  value={system ? systemKey(system) : ''}
                  required
                  disabled={!systems.length}
                  onChange={(event) =>
                    changeSystem(systems.find((item) => systemKey(item) === event.target.value) ?? null)
                  }
                >
                  <option value="">
                    {customerKey
                      ? systems.length ? 'Selecciona un sistema' : 'Sin sistemas disponibles'
                      : 'Selecciona primero un cliente'}
                  </option>
                  {systems.map((item) => (
                    <option key={systemKey(item)} value={systemKey(item)}>{item.display_name}</option>
                  ))}
                </select>
              </label>

              <label>
                Período
                <input
                  type="month"
                  required
                  value={period}
                  onChange={(event) => {
                    setPeriod(event.target.value)
                    invalidateValidation()
                  }}
                />
              </label>
            </div>
          </fieldset>

          <fieldset className="new-report__card" disabled={validating || !profile}>
            <legend>Secciones del informe</legend>
            {!system && <p>Selecciona un sistema para ver las secciones de su perfil.</p>}
            {system && !profile && !profileError && <p role="status">Cargando el perfil…</p>}
            {profileError && (
              <p role="alert">No se pudo cargar el perfil. Vuelve a seleccionar el sistema.</p>
            )}
            {profile?.sections.length === 0 && <p>El perfil no tiene secciones disponibles.</p>}
            {profile?.sections.map(({ section_id, required }) => (
              <label className="new-report__option" key={section_id}>
                <input
                  type="checkbox"
                  checked={sectionIds.includes(section_id)}
                  disabled={required}
                  onChange={(event) => toggleSection(section_id, event.target.checked)}
                />
                <span>{sectionLabels[section_id]}</span>
                <small>{required ? 'Requerida' : 'Opcional'}</small>
              </label>
            ))}
          </fieldset>

          <fieldset className="new-report__card" disabled={validating}>
            <legend>Sesión y prevalidación</legend>
            <label className="new-report__session">
              Sesión SAP
              <select
                value={sessionToken}
                required
                disabled={!matchingSessions.length}
                onChange={(event) => {
                  setSessionToken(event.target.value)
                  invalidateValidation()
                }}
              >
                <option value="">
                  {system && !matchingSessions.length ? 'Sin sesiones disponibles' : 'Selecciona una sesión'}
                </option>
                {matchingSessions.map(({ token, sid, mandante, language, availability }) => (
                  <option key={token} value={token} disabled={availability === 'busy'}>
                    {sid} / {mandante} · {language}{availability === 'busy' ? ' · Ocupada' : ''}
                  </option>
                ))}
              </select>
            </label>

            <div className="new-report__action">
              <button className="new-report__primary" type="submit" disabled={!canValidate}>
                {validating ? 'Validando…' : 'Prevalidar solicitud'}
              </button>
              {!canValidate && !validating && <span>Completa los datos y selecciona una sesión.</span>}
            </div>

            {validating && <p role="status">Comprobando la sesión y el alcance…</p>}
            {validation.status === 'error' && (
              <p role="alert">No se completó la prevalidación. Intenta de nuevo.</p>
            )}
            {result && (
              <div
                className="new-report__result"
                data-state={canConfirm ? 'ready' : 'blocked'}
                role={canConfirm ? 'status' : 'alert'}
              >
                <strong>{canConfirm ? 'Solicitud prevalidada' : 'Solicitud bloqueada'}</strong>
                <ul>
                  {result.blockers.map(({ code, message }) => <li key={code}>{message}</li>)}
                  {result.checks.filter(({ status }) => status === 'pass').map(({ id, message }) => (
                    <li key={id}>{message}</li>
                  ))}
                  {result.warnings.map(({ code, message }) => <li key={code}>Advertencia: {message}</li>)}
                </ul>
              </div>
            )}
          </fieldset>

          <fieldset className="new-report__card" disabled={!canConfirm || starting}>
            <legend>Confirmación</legend>
            <label className="new-report__option">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
              />
              <span>Autorizo la navegación SAP para esta solicitud de demostración.</span>
            </label>
            {!canConfirm && (
              <p>Completa una prevalidación sin bloqueos para confirmar.</p>
            )}
            
            <div className = "new-report__action">
              <button
                className="new-report__primary"
                type="button"
                disabled={!canConfirm || starting}
                onClick={() => void startGeneration()}
              >
                {starting ? 'Creando trabajo...' : 'Iniciar generación del informe'}
              </button>
            </div>

            {startError && <p role='alert'>{startError}</p>}
          </fieldset>
        </form>
      )}
    </section>
  )
}

import type { BackendClient, PreflightResult, SystemIdentity } from '../BackendClient'
import { ambiguousSessionToken, customers, sessions, systems } from './fixtures'
import {enqueueMockRun, issueMockPreflight, listMockRuns, readMockJob, readMockRunEvents} from './mockRunQueue'

function findSystem(identity: SystemIdentity) {
  return systems.find(({ identity: candidate }) =>
    candidate.customer_key === identity.customer_key &&
    candidate.sid === identity.sid &&
    candidate.mandante === identity.mandante,
  )
}

export const mockBackendClient: BackendClient = {
  async listCustomers() {
    return { customers, systems: systems.map(({ identity, display_name }) => ({ identity, display_name })) }
  },

  async getProfile(identity) {
    const system = findSystem(identity)
    if (!system) throw new Error('El sistema seleccionado no tiene un perfil de demostración.')

    return { profile: system.profile, revision: 'mock-v1' }
  },

  async listSessions() {
    return sessions
  },

  async preflight(request){
    const { identity, period, sections, session_token } = request
    await new Promise<void>((resolve) => setTimeout(resolve, 300))

    const checks: PreflightResult['checks'] = []
    const blockers: PreflightResult['blockers'] = []

    function addBlocker(id: string, code: string, message: string) {
      checks.push({ id, status: 'blocked', message })
      blockers.push({ code, message })
    }

    const system = findSystem(identity)
    const profileSections = system?.profile.sections ?? []
    const scopeSections = profileSections
      .map(({ section_id }) => section_id)
      .filter((id) => sections.includes(id))
    const missingRequired = profileSections
      .filter(({ section_id, required }) => required && !sections.includes(section_id))
      .map(({ section_id }) => section_id)
    const fulfillsProfile =
      !!system &&
      sections.length > 0 &&
      sections.length === scopeSections.length &&
      scopeSections.every((id, index) => sections[index] === id) &&
      missingRequired.length === 0

    if (fulfillsProfile) {
      checks.push({ id: 'profile', status: 'pass', message: 'El alcance cumple con el perfil.' })
    } else {
      addBlocker('profile', 'PROFILE_INVALID', 'Revisa las secciones requeridas y el orden del perfil.')
    }

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
      addBlocker('period', 'PERIOD_INVALID', 'Selecciona un período válido.')
    }

    const session = sessions.find(({ token }) => token === session_token)
    if (
      !session ||
      session.sid !== identity.sid ||
      session.mandante !== identity.mandante ||
      session.language !== 'ES'
    ) {
      addBlocker('session', 'SESSION_MISMATCH', 'Selecciona una sesión del sistema y mandante elegidos con idioma ES.')
    } else if (session.availability === 'busy') {
      addBlocker('session', 'SESSION_BUSY', 'La sesión seleccionada está ocupada.')
    } else if (session.token === ambiguousSessionToken) {
      addBlocker('session', 'SESSION_AMBIGUOUS', 'Hay más de una sesión SAP equivalente. Elige otro sistema para continuar en la demo.')
    } else {
      checks.push({ id: 'session', status: 'pass', message: 'Se identificó una sesión SAP exacta.' })
    }

    if (scopeSections.includes('response_times')) {
      if (system?.historyVerified) {
        checks.push({ id: 'history', status: 'pass', message: 'El histórico simulado está completo.' })
      } else {
        addBlocker('history', 'HISTORY_INCOMPLETE', 'Faltan meses verificados para Tiempos de respuesta.')
      }
    }

    return {
      checks,
      blockers,
      warnings: [],
      scope: { sections: scopeSections, missing_required: missingRequired, fulfills_profile: fulfillsProfile },
      session_token: checks.some(({ id, status }) => id === 'session' && status === 'pass') ? session_token : null,
      preflight_token: blockers.length === 0 ? issueMockPreflight(request) : null,
    }
  },

  async startRun(request){
    return enqueueMockRun(request)
  },
  async getJob(jobId){
    return readMockJob(jobId)
  },
  async getRunEvents(jobId, afterSequence){
    return readMockRunEvents(jobId, afterSequence)
  },
  async listRuns() {
    return listMockRuns()
  },
}

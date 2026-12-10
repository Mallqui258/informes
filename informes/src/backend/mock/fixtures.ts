import type { Customer, ReportProfile, ReportSystem, SapSession } from '../BackendClient'

export const customers: readonly Customer[] = [
  { customer_key: 'demo', display_name: 'Cliente Demo' },
  { customer_key: 'ejemplo', display_name: 'Cliente Ejemplo' },
]

const standardProfile: ReportProfile = {
  sections: [
    { section_id: 'performance', required: true },
    { section_id: 'transports', required: false },
    { section_id: 'response_times', required: false },
  ],
}

type SystemFixture = ReportSystem & {
  profile: ReportProfile
  historyVerified: boolean
}

export const systems: readonly SystemFixture[] = [
  {
    identity: { customer_key: 'demo', sid: 'T01', mandante: '300' },
    display_name: 'T01 / 300',
    profile: standardProfile,
    historyVerified: true,
  },
  {
    identity: { customer_key: 'demo', sid: 'T01', mandante: '310' },
    display_name: 'T01 / 310 · sesión ambigua',
    profile: standardProfile,
    historyVerified: true,
  },
  {
    identity: { customer_key: 'ejemplo', sid: 'T02', mandante: '100' },
    display_name: 'T02 / 100 · histórico incompleto',
    profile: {
      sections: [
        { section_id: 'performance', required: true },
        { section_id: 'response_times', required: false },
      ],
    },
    historyVerified: false,
  },
]

export const ambiguousSessionToken = 'mock-session-b'

export const sessions: readonly SapSession[] = [
  { token: 'mock-session-a', sid: 'T01', mandante: '300', language: 'ES', availability: 'available' },
  { token: ambiguousSessionToken, sid: 'T01', mandante: '310', language: 'ES', availability: 'available' },
  { token: 'mock-session-c', sid: 'T02', mandante: '100', language: 'ES', availability: 'available' },
]

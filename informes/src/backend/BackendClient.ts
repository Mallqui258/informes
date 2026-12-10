export type SectionId = 'performance' | 'transports' | 'response_times'

export type SystemIdentity = {
  customer_key: string
  sid: string
  mandante: string
}

export type Customer = {
  customer_key: string
  display_name: string
}

export type ReportSystem = {
  identity: SystemIdentity
  display_name: string
}

export type CustomerCatalog = {
  customers: readonly Customer[]
  systems: readonly ReportSystem[]
}

export type ProfileSection = { section_id: SectionId; required: boolean }

export type ReportProfile = {
  sections: readonly ProfileSection[]
}

export type SapSession = {
  token: string
  sid: string
  mandante: string
  language: string
  availability: 'available' | 'busy'
}

export type RunRequest = {
  identity: SystemIdentity
  period: string
  sections: readonly SectionId[]
  session_token: string
}

export type PreflightIssue = { code: string; message: string }

export type PreflightResult = {
  checks: { id: string; status: 'pass' | 'blocked'; message: string }[]
  blockers: PreflightIssue[]
  warnings: PreflightIssue[]
  scope: {
    sections: readonly SectionId[]
    missing_required: SectionId[]
    fulfills_profile: boolean
  }
  session_token: string | null
  preflight_token: string | null
}

export interface BackendClient {
  listCustomers(): Promise<CustomerCatalog>
  getProfile(identity: SystemIdentity): Promise<{ profile: ReportProfile; revision: string }>
  listSessions(): Promise<readonly SapSession[]>
  preflight(request: RunRequest): Promise<PreflightResult>
}

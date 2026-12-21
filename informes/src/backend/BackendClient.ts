export type SectionId = 'performance' | 'transports' | 'response_times'

export type ExecutionStageId = SectionId | 'compose_report' | 'register_run'

export type ExecutionStageState = 
| 'pending'
| 'running'
| 'success'
| 'failed'
| 'interrupted'

export type ExecutionEvent = {
  sequence: number
  timestamp: string
  stage_id: ExecutionStageId
  state: Exclude<ExecutionStageState, 'pending'>
  message: string
}

export type JobDetail = StartRunResult & {
  operation: 'generate_report'
  stage_ids: readonly ExecutionStageId[]
  error: {code: string; message: string; retryable: boolean} | null
}

export type RunEventsResult = {
  events: ExecutionEvent[]
  next_sequence: number
  terminal: boolean
}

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

export type JobState =
  | 'queued'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'interrupted'

export type StartRunRequest = RunRequest & {
  preflight_token: string
  confirm_navigation: true
  request_id: string
}

export type StartRunResult = {
  job_id: string
  run_id: string | null
  state: JobState
}

export type CompleteRunSumary = {
  run_id: string
  job_id: string
  identity: SystemIdentity
  period: string
  finished_at: string
}

export type ListRunsResult = {
  items: CompleteRunSumary[]
  next_cursor: string | null
}

export interface BackendClient {
  listCustomers(): Promise<CustomerCatalog>
  getProfile(identity: SystemIdentity): Promise<{ profile: ReportProfile; revision: string }>
  listSessions(): Promise<readonly SapSession[]>
  preflight(request: RunRequest): Promise<PreflightResult>
  startRun(request: StartRunRequest): Promise<StartRunResult>
  getJob(jobId: string): Promise<JobDetail>
  getRunEvents(jobId: string, fromSequence: number): Promise<RunEventsResult>
  listRuns(): Promise<ListRunsResult>
}

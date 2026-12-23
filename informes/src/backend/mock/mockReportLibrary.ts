import { version } from "react";
import type { 
    DocumentReview,
    ListRunsResult,
    OpenArtifactResult,
    ReportArtifact,
    ReportDocument,
    ReviewDocumentRequest,
    RunDetail
} from "../BackendClient";

import { listMockRuns, readMockRunOutputs } from "./mockRunQueue";

const reviews = new Map<string, DocumentReview>()

function documentIdFor (jobId: string){
    return `mock-doc-${jobId}`
}

async function hashDemoDocument(content: string) {

    const bytes = new TextEncoder().encode(content)
    const digest = await crypto.subtle.digest('SHA-256', bytes)

    return Array.from(new Uint8Array(digest), (byte) => 
        byte.toString(16).padStart(2, '0'),
    ).join('')
}

export async function getMockRun(runId: string) : Promise<RunDetail> {

    const {run, sections, versions, activeRender} = readMockRunOutputs(runId)
    const {customer_key, sid, mandante} = run.identity
    const baseName = `Informe_Mensual_${customer_key.toUpperCase()}_${sid}_${mandante}_${run.period}`

    const documents = await Promise.all(
        versions.map(async(version, index): Promise<ReportDocument> => {
            const documentId = documentIdFor(version.jobId)
            const suffix = index === 0 ? '' : `_v${index + 1}`
            const fileName = `${baseName}${suffix}.docx`
            const sha256 = await hashDemoDocument(`${runId}\n${documentId}\n${fileName}`)
            const review = reviews.get(documentId) ?? null

            return {
                document_id: documentId,
                artifact_id: `mock-word-${documentId}`,
                source_run_id: runId,
                sha256,
                file_name: fileName,
                created_at: version.finishedAt,
                qa_state: review?.decision ?? 'pending',
                review
            }
        }),
    )

    return {
        requested_scope: sections,
        documents,
        active_render: activeRender,
    }
}

export async function listMockArtifacts(runId: string){

    const detail = await getMockRun(runId)
    const artifacts: ReportArtifact[] = detail.documents.map((doc) =>({
        artifact_id: doc.artifact_id,
        run_id: runId,
        document_id: doc.document_id,
        section_id: null,
        kind: 'word',
        file_name: doc.file_name,
        availability: 'available'
    }))

    if (detail.requested_scope.includes('transports')){
        artifacts.push({
            artifact_id: `mock-transports-${runId}`,
            run_id: runId,
            document_id: null,
            section_id: 'transports',
            kind: 'transports_xlsx',
            file_name: 'Transportes.xlsx',
            availability: 'available',
        })
    }

    if (detail.requested_scope.includes('performance')){
        artifacts.push({
            artifact_id: `mock-performance-${runId}`,
            run_id: runId,
            document_id: null,
            section_id: 'performance',
            kind: 'image',
            file_name: 'Evidencia_Rendimiento.png',
            availability: 'available',
        })
    }

    if (detail.requested_scope.includes('response_times')){
        artifacts.push({
            artifact_id: `mock-chart-${runId}`,
            run_id: runId,
            document_id: null,
            section_id: 'response_times',
            kind: 'chart',
            file_name: 'Tiempos_de_respuesta.png',
            availability: 'missing'
        })
    }

    return {artifacts}
}

export async function openMockArtifact(
    artifactId: string,
) : Promise<OpenArtifactResult>{

    for (const run of listMockRuns()){
        const {artifacts} = await listMockArtifacts(run.run_id)
        const artifact = artifacts.find((item) => item.artifact_id === artifactId)
        if (!artifact) continue

        if  (artifact.availability !== 'available'){
            throw new Error('El archivo no está disponible.')
        }

        return {opened: true, message: `Apertura de ${artifact.file_name}`}
    }

    throw new Error ('El artefacto no existe en la biblioteca')

}

export async function reviewMockDocument(
    request: ReviewDocumentRequest,
): Promise<DocumentReview> {

    const reviewer = request.reviewer.trim()
    const note = request.note.trim()

    if (!reviewer || !note) throw new Error('Completa el responsable y la nota')
    if (request.decision !== 'approved' && request.decision !== 'rejected'){
        throw new Error('Seleccione una decisión de revisión')
    }

    for (const run of listMockRuns()){

        const {documents} = await getMockRun(run.run_id)
        const documet = documents.find((doc) => doc.document_id === request.document_id)
        if (!documet) continue

        if (documet.sha256 !== request.document_sha256) {
            throw new Error('La version cambió. Actualiza el detalle antes de revisar.')
        }

        if (reviews.has(documet.document_id)){
            throw new Error('Esta versión ya tiene una revisión.')
        }

        const review: DocumentReview = {
            review_id: `mock-review-${crypto.randomUUID()}`,
            decision: request.decision,
            reviewer,
            note,
        }

        reviews.set(documet.document_id, review)
        return review
    }

    throw new Error('No se encontró la versión del ')
}
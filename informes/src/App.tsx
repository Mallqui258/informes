import { useState } from 'react'
import { mockBackendClient } from './backend/mock/MockBackendClient'
import { NewReportPage } from './features/new-report/NewReportPage'
import { ExecutionsPage } from './features/executions/ExecutionsPage'
import { ReportLibraryPage } from './features/report-library/ReportLibraryPage'

import type {StartRunResult } from "./backend/BackendClient";

import './App.css'

const sections = ["Inicio", "Nuevo informe", "Ejecuciones", "Biblioteca"] as const
type Section = (typeof sections)[number]

//const [latestJob, setLatestJob] = useState<StartRunResult | null>(null)

const descriptions: Record<'Inicio', string> = {
  "Inicio": "Bienvenido a la aplicación de informes. Aquí puedes gestionar y visualizar tus informes de manera eficiente.",
  //"Ejecuciones": "Visualiza y gestiona las ejecuciones de tus informes, incluyendo el historial y los resultados.",
  //"Biblioteca": "Accede a la biblioteca de informes existentes, donde puedes buscar, filtrar y revisar informes previos."
}

function App() {
  const [section, setSection] = useState<Section>("Inicio")
  const [latestJob, setLatestJob] = useState<StartRunResult | null>(null)

  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <strong> INFORMES SAP</strong>

        <nav aria-label="Menu principal">
          {sections.map((item) => (
            <button
              key={item}
              type="button"
              aria-current={section === item ? 'page' : undefined}
              onClick={() => setSection(item)}
              >
                {item}
              </button>
          ))}
        </nav>
      </aside>

      <main className="app-content">
        {section === 'Nuevo informe' ? (
          <NewReportPage
            client={mockBackendClient}
            onRunStarted={(job) => {
              setLatestJob(job)
              setSection((current) =>
                current === 'Nuevo informe' ? 'Ejecuciones' : current,
            )
          }}
          />
        ) : section === 'Ejecuciones' ? (
          <ExecutionsPage client={mockBackendClient} job={latestJob}/>
        ) : section === 'Biblioteca' ? (
          <ReportLibraryPage client={mockBackendClient} />
        ) : (
          <section>
            <h1>{section}</h1>
            <p>{descriptions[section]}</p>
          </section>
        )}
      </main>
    </div>
  )
}

export default App
import { useState } from 'react'
import { AppHeader } from '../../components/AppHeader'
import { ProcessPage } from '../process/ProcessPage'
import { ResultsPage } from '../results/ResultsPage'
import { ProjectPage } from './ProjectPage'
import type { Page, QueryScan, Selection, UploadedFile } from './types'
import './HomePage.css'
import '../pages.css'

export function HomePage() {
  const [page, setPage] = useState<Page>('project')
  const [selection, setSelection] = useState<Selection>({ projectId: null, subject: '', experiment: '' })
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([])
  const [queryScan, setQueryScan] = useState<QueryScan | null>(null)

  function addUploadedFile(file: UploadedFile) {
    setUploadedFiles([...uploadedFiles, file])
  }

  function chooseQueryScan(scan: QueryScan) {
    setQueryScan(scan)
    setPage('process')
  }

  return (
    <div className="app">
      <AppHeader />

      {/* page tabs under the header */}
      <nav className="page-tabs">
        <button
          type="button"
          className={page === 'project' ? 'page-tab page-tab--active' : 'page-tab'}
          onClick={() => setPage('project')}
        >
          1 — Project &amp; upload
        </button>
        <button
          type="button"
          className={page === 'process' ? 'page-tab page-tab--active' : 'page-tab'}
          onClick={() => setPage('process')}
        >
          2 — Process query image
        </button>
        <button
          type="button"
          className={page === 'results' ? 'page-tab page-tab--active' : 'page-tab'}
          onClick={() => setPage('results')}
        >
          3 — Analysis results
        </button>
      </nav>

      <main className="home home--full">
        {/* all three pages stay on memory*/}
        <div hidden={page !== 'project'}>
          <ProjectPage
            selection={selection}
            uploadedFiles={uploadedFiles}
            onSelectionChange={setSelection}
            onUploaded={addUploadedFile}
            onUseAsQuery={chooseQueryScan}
          />
        </div>

        {/* key = a new query scan starts these two pages fresh */}
        <div hidden={page !== 'process'}>
          <ProcessPage
            key={queryScan === null ? 'none' : queryScan.imageId}
            scan={queryScan}
            onUpdate={setQueryScan}
            onBack={() => setPage('project')}
            onContinue={() => setPage('results')}
          />
        </div>

        <div hidden={page !== 'results'}>
          <ResultsPage
            key={queryScan === null ? 'none' : queryScan.imageId}
            scan={queryScan}
            onBack={() => setPage('process')}
          />
        </div>
      </main>
    </div>
  )
}

import { useState } from 'react'
import { DEFAULT_TOP_K, similaritySearch, type SimilarCase } from '../../api/pipeline'
import { ScanViewer } from '../../viewer/ScanViewer'
import type { QueryScan } from '../home/types'
import { MatchViewer } from './MatchViewer'
import { ResultsList } from './ResultsList'

type Props = {
  scan: QueryScan | null 
  onBack: () => void
}

export function ResultsPage({ scan, onBack }: Props) {
  const [k, setK] = useState(DEFAULT_TOP_K)
  const [results, setResults] = useState<SimilarCase[] | null>(null)
  const [selected, setSelected] = useState(0)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState('')
  const [showMasks, setShowMasks] = useState(true)

  async function handleSearch() {
    if (scan === null || scan.segmentation === null) return
    setSearching(true)
    setError('')
    try {
      const found = await similaritySearch(scan.segmentation.segmentation_id, k)
      setResults(found)
      setSelected(0)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.')
    }
    setSearching(false)
  }

  const match = results !== null && results.length > 0 ? results[selected] : null
  const ready = scan !== null && scan.segmentation !== null && scan.featuresSaved

  return (
    <div className="page">
      <div className="page-bar">
        {scan !== null ? (
          <span>
            {scan.projectName} · {scan.subject} · {scan.experiment} · query: <strong>scan {scan.scanId}</strong>
          </span>
        ) : (
          <span>No query scan chosen yet. Choose one on page 1 and process it on page 2.</span>
        )}
        <button type="button" className="secondary-button" onClick={onBack} disabled={searching}>
          ← Back to query processing
        </button>
      </div>

      {/* search box */}
      <section className="card">
        <h2 className="card__title">Search for similar cases</h2>
        <p className="muted">Uses all extracted radiomic features in the similarity search.</p>

        <div className="count-row">
          <label className="field-label" htmlFor="top-k">Results to return</label>
          <input
            id="top-k"
            className="input input--small"
            type="number"
            min={1}
            max={100}
            value={k}
            onChange={(e) => setK(Number(e.target.value))}
          />
        </div>
        {!ready && <p className="hint">Process a query scan on page 2 first.</p>}
        <button
          type="button"
          className="primary-button"
          onClick={handleSearch}
          disabled={!ready || searching || k < 1 || k > 100}
        >
          {searching ? 'Searching…' : 'Search →'}
        </button>
        {error !== '' && <p className="form-error">{error}</p>}
      </section>

      <div className="results-grid">
        <aside className="results-side">
          <h3 className="sidebar__title">Results ({results === null ? 0 : results.length})</h3>
          <p className="hint">Click a case to compare it. Lower distance = more similar.</p>
          {results === null && <p className="muted">Run a search to see results.</p>}
          {results !== null && results.length === 0 && <p className="muted">No similar cases were found.</p>}
          {results !== null && <ResultsList results={results} selected={selected} onSelect={setSelected} />}
        </aside>

        <div className="results-compare">
          <h2 className="card__title">Query vs. selected match</h2>
          <div className="two-columns">
            <div>
              <p className="field-label">Query scan</p>
              <div className="small-viewer">
                {results !== null && scan !== null && scan.localScan !== null ? (
                  <ScanViewer scan={scan.localScan} mask={showMasks ? scan.mask : null} />
                ) : (
                  <div className="empty-preview">
                    {scan === null ? 'The query scan appears here.' : 'The query scan appears here after the search.'}
                  </div>
                )}
              </div>
            </div>
            <div>
              <p className="field-label">Matched case</p>
              {match !== null ? (
                <div className="small-viewer">
                  <MatchViewer match={match} showMask={showMasks} />
                </div>
              ) : (
                <div className="empty-preview match-placeholder">The selected match appears here.</div>
              )}
            </div>
          </div>
          <label className="hint">
            <input type="checkbox" checked={showMasks} onChange={(e) => setShowMasks(e.target.checked)} /> Show masks (green)
          </label>

          <table className="feature-table">
            <thead>
              <tr>
                <th></th>
                <th>Query</th>
                <th>Match</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Project</td>
                <td>{scan?.projectName}</td>
                <td>
                  {match?.project_name}
                  {match?.is_shared ? ' (shared)' : ''}
                </td>
              </tr>
              <tr>
                <td>Subject</td>
                <td>{scan?.subject}</td>
                <td>{match?.xnat_subject_id}</td>
              </tr>
              <tr>
                <td>Experiment</td>
                <td>{scan?.experiment}</td>
                <td>{match?.xnat_experiment_id}</td>
              </tr>
              <tr>
                <td>Scan</td>
                <td>{scan?.scanId}</td>
                <td>{match?.xnat_scan_id}</td>
              </tr>
              <tr>
                <td>Scan file</td>
                <td>{scan?.filename}</td>
                <td>{match?.xnat_file_name}</td>
              </tr>
              <tr>
                <td>Mask file</td>
                <td>{scan?.segmentation?.filename}</td>
                <td>{match?.mask_xnat_file_name}</td>
              </tr>
              <tr>
                <td>Distance</td>
                <td>—</td>
                <td>{match !== null ? Number(match.distance).toFixed(3) : ''}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

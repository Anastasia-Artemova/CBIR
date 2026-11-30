import { useEffect, useState } from 'react'
import { FEATURE_NAMES } from '../../api/featureNames'
import { extractRadiomics, runSegmentation } from '../../api/pipeline'
import { downloadImageFile, downloadSegmentationFile } from '../../api/projects'
import { ScanViewer } from '../../viewer/ScanViewer'
import type { QueryScan } from '../home/types'

type Props = {
  scan: QueryScan | null 
  onUpdate: (scan: QueryScan) => void
  onBack: () => void
  onContinue: () => void
}

// PAGE 2
export function ProcessPage({ scan, onUpdate, onBack, onContinue }: Props) {
  const [status, setStatus] = useState('')
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')

  const [showMask, setShowMask] = useState(true)
  const [fileStatus, setFileStatus] = useState('')
  const [fileError, setFileError] = useState('')

  const done = scan !== null && scan.featuresSaved
  const segmentationId = scan !== null && scan.segmentation !== null ? scan.segmentation.segmentation_id : null

  useEffect(() => {
    if (scan === null) return
    const current = scan
    let cancelled = false

    async function loadFiles() {
      setFileError('')
      try {
        let updated = current
        if (updated.localScan === null) {
          setFileStatus('Loading the scan…')
          const file = await downloadImageFile(current.imageId, current.filename)
          if (cancelled) return
          updated = { ...updated, localScan: { format: 'NIfTI', file: file } }
          onUpdate(updated)
        }
        if (current.segmentation !== null && updated.mask === null) {
          setFileStatus('Loading the segmentation mask…')
          const file = await downloadSegmentationFile(
            current.segmentation.segmentation_id,
            current.segmentation.filename,
          )
          if (cancelled) return
          updated = { ...updated, mask: file }
          onUpdate(updated)
        }
        setFileStatus('')
      } catch (err) {
        if (cancelled) return
        setFileStatus('')
        setFileError(err instanceof Error ? err.message : 'Could not load the files.')
      }
    }

    loadFiles()
    return () => {
      cancelled = true
    }
  }, [scan?.imageId, segmentationId])

  async function handleProcess() {
    if (scan === null) return
    setRunning(true)
    setError('')
    try {
      let segmentation = scan.segmentation
      if (segmentation === null) {
        setStatus('Segmenting the tumour region… (this can take a few minutes)')
        segmentation = await runSegmentation(scan.imageId)
      }

      setStatus('Extracting radiomic features…')
      const radiomics = await extractRadiomics(segmentation.segmentation_id)

      onUpdate({ ...scan, segmentation: segmentation, radiomics: radiomics, featuresSaved: true })
      setStatus('')
    } catch (err) {
      setStatus('')
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    }
    setRunning(false)
  }

  return (
    <div className="page">
      <div className="page-bar">
        {scan !== null ? (
          <span>
            {scan.projectName} · {scan.subject} · {scan.experiment} · query: <strong>scan {scan.scanId}</strong> (
            {scan.filename})
          </span>
        ) : (
          <span>No query scan chosen yet. On page 1, click "Use as query image" next to a scan.</span>
        )}
        <button type="button" className="secondary-button" onClick={onBack} disabled={running}>
          ← Back to project
        </button>
      </div>

      <section className="card">
        <h2 className="card__title">Process query image</h2>
        <p className="muted">Segments the query scan and extracts its radiomic features.</p>
        <button
          type="button"
          className="primary-button"
          onClick={handleProcess}
          disabled={scan === null || running || done}
        >
          {done ? '✓ Done' : 'Run segmentation & feature extraction →'}
        </button>
        {status !== '' && <p className="hint">{status}</p>}
        {done && <p className="hint">✓ Segmentation complete · radiomic features saved</p>}
        {scan !== null && !done && scan.segmentation !== null && !running && (
          <p className="hint">This scan was already segmented earlier, so only the features will be extracted.</p>
        )}
        {scan !== null && !done && !running && error === '' && <p className="hint">Not run yet.</p>}
        {error !== '' && <p className="form-error">{error}</p>}
      </section>

      <div className="two-columns">
        <section className="card">
          <h2 className="card__title">Query scan with segmented mask</h2>
          <div className="small-viewer">
            {scan !== null && scan.localScan !== null ? (
              <ScanViewer scan={scan.localScan} mask={showMask ? scan.mask : null} />
            ) : (
              <div className="empty-preview">{scan === null ? 'The query scan appears here.' : 'Loading…'}</div>
            )}
          </div>
          {fileStatus !== '' && <p className="hint">{fileStatus}</p>}
          {fileError !== '' && <p className="form-error">{fileError}</p>}
          {scan !== null && scan.mask !== null && (
            <label className="hint">
              <input type="checkbox" checked={showMask} onChange={(e) => setShowMask(e.target.checked)} /> Show mask
              (green)
            </label>
          )}
          {scan !== null && scan.segmentation === null && (
            <p className="hint">The mask appears here after segmentation.</p>
          )}
        </section>

        <section className="card">
          <h2 className="card__title">Extracted radiomic features</h2>
          {scan !== null && scan.radiomics !== null && (
            <>
              <p className="hint">Standardised values (z-scores), the same numbers the search compares.</p>
              <table className="feature-table">
                <thead>
                  <tr>
                    <th>Feature</th>
                    <th>Value</th>
                  </tr>
                </thead>
                <tbody>
                  {scan.radiomics.feature_vector.map((value, index) => (
                    <tr key={index}>
                      <td>{FEATURE_NAMES[index]}</td>
                      <td>{value.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          {scan !== null && scan.radiomics === null && scan.featuresSaved && (
            <p className="muted">
              The features of this scan were extracted earlier and are saved, so you can go straight to the search. (The
              backend has no endpoint to read the stored values, so they are not listed here.)
            </p>
          )}
          {(scan === null || (scan.radiomics === null && !scan.featuresSaved)) && (
            <p className="muted">The features appear here after processing.</p>
          )}
        </section>
      </div>

      <button type="button" className="primary-button" onClick={onContinue}>
        Continue to analysis →
      </button>
    </div>
  )
}

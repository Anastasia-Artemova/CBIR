import { useEffect, useState } from 'react'
import { apiConfig } from '../../api/config'
import { checkHealth, uploadScan } from '../../api/pipeline'
import {
  createProject,
  getExperiments,
  getImageSegmentations,
  getMyProjects,
  getScanImages,
  getScans,
  getSubjects,
  xnatName,
  type Project,
  type XnatItem,
} from '../../api/projects'
import type { LocalScan } from '../../viewer/cornerstone'
import { ScanViewer } from '../../viewer/ScanViewer'
import { ProjectSidebar } from './ProjectSidebar'
import type { QueryScan, Selection, UploadedFile } from './types'
import { UploadPanel } from './UploadPanel'

type Props = {
  selection: Selection
  uploadedFiles: UploadedFile[]
  onSelectionChange: (selection: Selection) => void
  onUploaded: (file: UploadedFile) => void
  onUseAsQuery: (scan: QueryScan) => void
}

// PAGE 1
export function ProjectPage(props: Props) {
  const [projects, setProjects] = useState<Project[]>([])
  const [subjects, setSubjects] = useState<string[]>([])
  const [experiments, setExperiments] = useState<string[]>([])
  const [scans, setScans] = useState<XnatItem[]>([])
  const [loadingScans, setLoadingScans] = useState(false)
  const [listError, setListError] = useState('')
  const [pickingScan, setPickingScan] = useState('') 

  const [chosenScan, setChosenScan] = useState<LocalScan | null>(null)
  const [uploading, setUploading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [serverOnline, setServerOnline] = useState<boolean | null>(null)

  const projectId = props.selection.projectId
  const subject = props.selection.subject
  const experiment = props.selection.experiment
  const readyToUpload = projectId !== null && subject !== '' && experiment !== ''

  let projectName = ''
  for (const item of projects) {
    if (item.id === projectId) projectName = item.project_name
  }

  useEffect(() => {
    checkHealth().then(setServerOnline)
    loadProjects()
    if (projectId !== null) reloadLists(projectId, subject, experiment)
  }, [])

  async function loadProjects() {
    try {
      setProjects(await getMyProjects())
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Could not load your projects.')
    }
  }

  async function reloadLists(id: number, subjectName: string, experimentName: string) {
    try {
      setSubjects((await getSubjects(id)).map(xnatName))
      setExperiments((await getExperiments(id, subjectName)).map(xnatName))
      await loadScans(id, subjectName, experimentName)
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Could not load the project.')
    }
  }

  async function selectProject(id: number) {
    props.onSelectionChange({ projectId: id, subject: '', experiment: '' })
    setSubjects([])
    setExperiments([])
    setScans([])
    setListError('')
    try {
      const subjectList = (await getSubjects(id)).map(xnatName)
      setSubjects(subjectList)
      if (subjectList.length > 0) await selectSubject(id, subjectList[0])
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Could not load the project.')
    }
  }

  async function selectSubject(id: number, subjectName: string) {
    props.onSelectionChange({ projectId: id, subject: subjectName, experiment: '' })
    setExperiments([])
    setScans([])
    try {
      const experimentList = (await getExperiments(id, subjectName)).map(xnatName)
      setExperiments(experimentList)
      if (experimentList.length > 0) await selectExperiment(id, subjectName, experimentList[0])
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Could not load the experiments.')
    }
  }

  async function selectExperiment(id: number, subjectName: string, experimentName: string) {
    props.onSelectionChange({ projectId: id, subject: subjectName, experiment: experimentName })
    await loadScans(id, subjectName, experimentName)
  }

  async function loadScans(id: number, subjectName: string, experimentName: string) {
    setLoadingScans(true)
    try {
      setScans(await getScans(id, subjectName, experimentName))
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Could not load the scans.')
    }
    setLoadingScans(false)
  }

  async function handleCreate(newProject: string, newSubject: string, newExperiment: string) {
    const created = await createProject(newProject, newSubject, newExperiment)
    await loadProjects()
    await selectProject(created.id)
  }

  async function handleUseAsQuery(scanId: string) {
    if (projectId === null) return
    setPickingScan(scanId)
    setListError('')
    try {
      const images = await getScanImages(projectId, subject, experiment, scanId)
      if (images.length === 0) {
        throw new Error('Scan ' + scanId + ' is in XNAT but was not uploaded through this app, so it cannot be processed.')
      }
      const image = images[images.length - 1]

      const segmentations = await getImageSegmentations(image.image_id)
      let saved = null
      for (const item of segmentations) {
        if (saved === null || item.radiomics_extracted) saved = item
      }

      let localScan = null
      for (const file of props.uploadedFiles) {
        if (file.imageId === image.image_id) localScan = file.localScan
      }

      props.onUseAsQuery({
        projectName: projectName,
        subject: subject,
        experiment: experiment,
        scanId: scanId,
        imageId: image.image_id,
        filename: image.filename,
        localScan: localScan,
        mask: null,
        segmentation: saved !== null ? { segmentation_id: saved.segmentation_id, filename: saved.filename } : null,
        radiomics: null,
        featuresSaved: saved !== null && saved.radiomics_extracted,
      })
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Could not open this scan.')
    }
    setPickingScan('')
  }

  function chooseFile(scan: LocalScan | null) {
    setChosenScan(scan)
    setMessage('')
    setError('')
  }

  async function handleUpload() {
    if (!chosenScan || projectId === null) return
    if (chosenScan.format !== 'NIfTI') {
      setError('The backend accepts NIfTI files (.nii, .nii.gz) only.')
      return
    }
    setUploading(true)
    setError('')
    setMessage('')
    try {
      const upload = await uploadScan(chosenScan.file, projectId, subject, experiment)
      props.onUploaded({ imageId: upload.image_id, localScan: chosenScan })
      setMessage('✓ ' + chosenScan.file.name + ' uploaded to ' + projectName + ' as scan ' + upload.scan_id)
      setChosenScan(null) 
      await loadScans(projectId, subject, experiment) 
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.')
    }
    setUploading(false)
  }

  return (
    <div className="workspace">
      {/* new project form + list of projects */}
      <ProjectSidebar
        projects={projects}
        selectedId={projectId}
        subjects={subjects}
        experiments={experiments}
        subject={subject}
        experiment={experiment}
        onSelectProject={selectProject}
        onSelectSubject={(name) => projectId !== null && selectSubject(projectId, name)}
        onSelectExperiment={(name) => projectId !== null && selectExperiment(projectId, subject, name)}
        onCreate={handleCreate}
      />

      {/* scans in the selected project and the upload box */}
      <div className="workspace__main">
        {serverOnline === false && (
          <p className="form-error">Cannot reach the analysis server at {apiConfig.backendUrl}.</p>
        )}

        {/* scans in this project selected */}
        <section className="card">
          <h2 className="card__title">
            <span className="card__step">1</span> CT scans in {projectName !== '' ? projectName : 'this project'}
          </h2>
          {listError !== '' && <p className="form-error">{listError}</p>}
          {projectId === null && <p className="muted">Select or create a project on the left.</p>}
          {projectId !== null && loadingScans && <p className="muted">Loading scans…</p>}
          {readyToUpload && !loadingScans && scans.length === 0 && (
            <p className="muted">No scans in this experiment yet. Upload one below.</p>
          )}
          {scans.map((item) => (
            <div className="scan-row" key={item.ID}>
              <div className="scan-row__thumb" />
              <div>
                <div>Scan {item.ID}</div>
                <div className="hint">
                  {subject} · {experiment}
                  {item.type ? ' · ' + item.type : ''}
                </div>
              </div>
              <button
                type="button"
                className="secondary-button"
                disabled={pickingScan !== ''}
                onClick={() => handleUseAsQuery(item.ID)}
              >
                {pickingScan === item.ID ? 'Opening…' : 'Use as query image →'}
              </button>
            </div>
          ))}
        </section>

        {/* upload a new scan */}
        <section className="card">
          <h2 className="card__title">
            <span className="card__step">2</span> Upload a scan into this project
          </h2>
          <div className="two-columns">
            <div>
              <UploadPanel scan={chosenScan} disabled={uploading} onChange={chooseFile} />
              {chosenScan && (
                <button
                  type="button"
                  className="primary-button upload-button"
                  disabled={uploading || !readyToUpload}
                  onClick={handleUpload}
                >
                  {uploading ? 'Uploading…' : 'Upload to XNAT'}
                </button>
              )}
              {chosenScan && !readyToUpload && <p className="hint">Select a project first.</p>}
              {message !== '' && <p className="success-box">{message}</p>}
              {error !== '' && <p className="form-error">{error}</p>}
            </div>
            <div className="small-viewer">
              {chosenScan ? (
                <ScanViewer scan={chosenScan} />
              ) : (
                <div className="empty-preview">The preview appears here once you choose a scan.</div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}

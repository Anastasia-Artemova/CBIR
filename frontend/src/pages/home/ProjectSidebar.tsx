import { useState } from 'react'
import type { Project } from '../../api/projects'

type Props = {
  projects: Project[]
  selectedId: number | null
  subjects: string[]
  experiments: string[]
  subject: string
  experiment: string
  onSelectProject: (projectId: number) => void
  onSelectSubject: (subject: string) => void
  onSelectExperiment: (experiment: string) => void
  onCreate: (project: string, subject: string, experiment: string) => Promise<void>
}

export function ProjectSidebar(props: Props) {
  const [projectName, setProjectName] = useState('')
  const [subjectName, setSubjectName] = useState('')
  const [experimentName, setExperimentName] = useState('')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')

  async function handleCreate() {
    if (projectName.trim() === '' || subjectName.trim() === '' || experimentName.trim() === '') {
      setError('Fill in all three fields.')
      return
    }
    setCreating(true)
    setError('')
    try {
      await props.onCreate(projectName.trim(), subjectName.trim(), experimentName.trim())
      setProjectName('')
      setSubjectName('')
      setExperimentName('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the project.')
    }
    setCreating(false)
  }

  let selected: Project | null = null
  for (const item of props.projects) {
    if (item.id === props.selectedId) selected = item
  }

  return (
    <aside className="sidebar">
      <h3 className="sidebar__title">New project</h3>
      <div className="xnat-form">
        <p className="hint">Creates a new project in XNAT. Use only letters, numbers, - and _.</p>

        <label className="field-label" htmlFor="new-project">XNAT project</label>
        <input
          id="new-project"
          className="input"
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          disabled={creating}
        />

        <label className="field-label" htmlFor="new-subject">XNAT subject</label>
        <input
          id="new-subject"
          className="input"
          value={subjectName}
          onChange={(e) => setSubjectName(e.target.value)}
          disabled={creating}
        />

        <label className="field-label" htmlFor="new-experiment">XNAT experiment</label>
        <input
          id="new-experiment"
          className="input"
          value={experimentName}
          onChange={(e) => setExperimentName(e.target.value)}
          disabled={creating}
        />

        <button type="button" className="primary-button" onClick={handleCreate} disabled={creating}>
          {creating ? 'Creating…' : '+ Create project'}
        </button>
        {error !== '' && <p className="form-error">{error}</p>}
      </div>

      <h3 className="sidebar__title">Your projects</h3>
      {props.projects.length === 0 && <p className="hint">No projects yet. Create one above.</p>}
      {props.projects.map((item) => (
        <button
          type="button"
          key={item.id}
          className={item.id === props.selectedId ? 'project-item project-item--selected' : 'project-item'}
          onClick={() => props.onSelectProject(item.id)}
        >
          <span>{item.project_name}</span>
          <span className="project-item__tag">{item.is_shared ? 'shared' : ''}</span>
        </button>
      ))}

      {selected !== null && (
        <>
          <h3 className="sidebar__title">Selected project</h3>
          <p className="hint">Project: {selected.project_name}</p>

          <label className="field-label" htmlFor="pick-subject">Subject</label>
          <select
            id="pick-subject"
            className="input"
            value={props.subject}
            onChange={(e) => props.onSelectSubject(e.target.value)}
          >
            {props.subjects.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          <label className="field-label" htmlFor="pick-experiment">Experiment</label>
          <select
            id="pick-experiment"
            className="input"
            value={props.experiment}
            onChange={(e) => props.onSelectExperiment(e.target.value)}
          >
            {props.experiments.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </>
      )}
    </aside>
  )
}

import { getFile, getJson, postForm } from './backend'

export type Project = {
  id: number
  project_name: string
  created_at: string
  is_shared: boolean
}

export type XnatItem = {
  ID: string
  label?: string
  type?: string
  series_description?: string
}

export type ScanImage = {
  image_id: number
  filename: string
  resource: string
  created_at: string
}

export type SavedSegmentation = {
  segmentation_id: number
  image_id: number
  filename: string
  radiomics_extracted: boolean
  created_at: string
}

export function xnatName(item: XnatItem): string {
  return item.label ?? item.ID
}

export function getMyProjects(): Promise<Project[]> {
  return getJson('/project/user_projects')
}

export function createProject(project: string, subject: string, experiment: string): Promise<Project> {
  const form = new FormData()
  form.append('project', project)
  form.append('subject', subject)
  form.append('experiment', experiment)
  return postForm('/project/create_project', form)
}

export function getSubjects(projectId: number): Promise<XnatItem[]> {
  const query = new URLSearchParams({ project_id: String(projectId) })
  return getJson('/project/get_project_subjects?' + query.toString())
}

export function getExperiments(projectId: number, subject: string): Promise<XnatItem[]> {
  const query = new URLSearchParams({ project_id: String(projectId), subject: subject })
  return getJson('/project/get_subject_experiments?' + query.toString())
}

export function getScans(projectId: number, subject: string, experiment: string): Promise<XnatItem[]> {
  const query = new URLSearchParams({ project_id: String(projectId), subject: subject, experiment: experiment })
  return getJson('/project/get_experiment_scans?' + query.toString())
}

export function getScanImages(
  projectId: number,
  subject: string,
  experiment: string,
  scan: string,
): Promise<ScanImage[]> {
  const query = new URLSearchParams({
    project_id: String(projectId),
    subject: subject,
    experiment: experiment,
    scan: scan,
  })
  return getJson('/project/get_scan_images?' + query.toString())
}

export function getImageSegmentations(imageId: number): Promise<SavedSegmentation[]> {
  return getJson('/project/get_image_segmentations?image_id=' + imageId)
}

export function downloadImageFile(imageId: number, filename: string) {
  return getFile('/project/get_image_file?image_id=' + imageId, filename)
}

export function downloadSegmentationFile(segmentationId: number, filename: string) {
  return getFile('/project/get_segmentation_file?segmentation_id=' + segmentationId, filename)
}

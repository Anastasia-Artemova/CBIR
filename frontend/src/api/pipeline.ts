import { getJson, postForm, postJson } from './backend'

export const DEFAULT_TOP_K = 5

export type UploadResult = {
  image_id: number
  scan_id: string
  resource: string
  filename: string
}

export type SegmentationResult = {
  segmentation_id: number
  filename: string
}

export type RadiomicsResult = {
  radiomics_id: number
  segmentation_id: number
  dimensions: number
  feature_vector: number[]
}

export type SimilarCase = {
  image_id: number
  project_id: number
  project_name: string
  is_shared: boolean
  xnat_subject_id: string
  xnat_experiment_id: string
  xnat_scan_id: string
  xnat_file_name: string
  segmentation_id: number
  mask_xnat_file_name: string
  radiomics_id: number
  distance: number
}

export async function checkHealth(): Promise<boolean> {
  try {
    await getJson('/health')
    return true
  } catch {
    return false
  }
}

export function uploadScan(file: File, projectId: number, subject: string, experiment: string): Promise<UploadResult> {
  const form = new FormData()
  form.append('image_file', file)
  form.append('project_id', String(projectId))
  form.append('subject', subject)
  form.append('experiment', experiment)
  return postForm('/upload_scan', form)
}

export function runSegmentation(imageId: number): Promise<SegmentationResult> {
  return postJson('/run_segmentation', { image_id: imageId })
}

export function extractRadiomics(segmentationId: number): Promise<RadiomicsResult> {
  return postJson('/extract_radiomics', { segmentation_id: segmentationId })
}

export async function similaritySearch(segmentationId: number, k: number): Promise<SimilarCase[]> {
  const data = await postJson('/similarity_search', { segmentation_id: segmentationId, k: k })
  return data.results
}

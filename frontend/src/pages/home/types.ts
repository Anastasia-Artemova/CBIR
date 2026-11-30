import type { RadiomicsResult, SegmentationResult } from '../../api/pipeline'
import type { LocalScan } from '../../viewer/cornerstone'

export type Page = 'project' | 'process' | 'results'

export type Selection = {
  projectId: number | null
  subject: string
  experiment: string
}

export type UploadedFile = {
  imageId: number
  localScan: LocalScan
}

export type QueryScan = {
  projectName: string
  subject: string
  experiment: string
  scanId: string
  imageId: number 
  filename: string
  localScan: LocalScan | null 
  mask: File | null 
  segmentation: SegmentationResult | null 
  radiomics: RadiomicsResult | null 
  featuresSaved: boolean 
}

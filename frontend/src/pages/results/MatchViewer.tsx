import { useEffect, useState } from 'react'
import type { SimilarCase } from '../../api/pipeline'
import { downloadImageFile, downloadSegmentationFile } from '../../api/projects'
import { ScanViewer } from '../../viewer/ScanViewer'
import type { LocalScan } from '../../viewer/cornerstone'

type Props = {
  match: SimilarCase
  showMask: boolean
}

export function MatchViewer({ match, showMask }: Props) {
  const [scan, setScan] = useState<LocalScan | null>(null)
  const [mask, setMask] = useState<File | null>(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setScan(null)
    setMask(null)
    setError('')
    let cancelled = false

    async function loadFiles() {
      try {
        setStatus('Loading the matched scan…')
        const scanFile = await downloadImageFile(match.image_id, match.xnat_file_name)
        if (cancelled) return
        setStatus('Loading the matched mask…')
        const maskFile = await downloadSegmentationFile(match.segmentation_id, match.mask_xnat_file_name)
        if (cancelled) return
        setScan({ format: 'NIfTI', file: scanFile })
        setMask(maskFile)
        setStatus('')
      } catch (err) {
        if (cancelled) return
        setStatus('')
        setError(err instanceof Error ? err.message : 'Could not load the matched case.')
      }
    }

    loadFiles()
    return () => {
      cancelled = true
    }
  }, [match])

  if (scan === null) {
    return <div className="empty-preview match-placeholder">{error !== '' ? error : status}</div>
  }

  return <ScanViewer scan={scan} mask={showMask ? mask : null} />
}

import type { SimilarCase } from '../../api/pipeline'

type Props = {
  results: SimilarCase[]
  selected: number
  onSelect: (index: number) => void
}

export function ResultsList({ results, selected, onSelect }: Props) {
  return (
    <>
      {results.map((item, index) => (
        <button
          type="button"
          key={item.radiomics_id}
          className={index === selected ? 'list-row list-row--selected' : 'list-row'}
          onClick={() => onSelect(index)}
        >
          <span>
            #{index + 1} {item.project_name} / {item.xnat_subject_id} / scan {item.xnat_scan_id}
          </span>
          <span className="hint">{Number(item.distance).toFixed(3)}</span>
        </button>
      ))}
    </>
  )
}

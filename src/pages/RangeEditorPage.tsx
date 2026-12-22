import { useState } from 'react'
import { DuplicateDialog } from '../components/editor/DuplicateDialog'
import { EditableMatrix } from '../components/editor/EditableMatrix'
import { EditorToolbar } from '../components/editor/EditorToolbar'
import { SelectionTools } from '../components/editor/SelectionTools'
import { StrategyForm } from '../components/editor/StrategyForm'
import { ScenarioFilters } from '../components/filters/ScenarioFilters'
import { RangeSummary } from '../components/stats/RangeSummary'
import { DataOrigin } from '../components/ui/DataOrigin'
import { SITUATIONS } from '../config/situations'
import { getCommonStrategy, getMissingHands } from '../domain/editing'
import { MATRIX } from '../domain/hands'
import { getActions } from '../domain/scenario'
import { findRange } from '../services/rangeRepository'
import { useEditorShortcuts } from '../hooks/useEditorShortcuts'
import { useHandSelection } from '../hooks/useHandSelection'
import { useRangeEditor } from '../hooks/useRangeEditor'

const ALL_HANDS = MATRIX.map(({ id }) => id)

export function RangeEditorPage() {
  const editor = useRangeEditor()
  const selection = useHandSelection()
  const [duplicating, setDuplicating] = useState(false)
  const { set, scenario, stored, content } = editor
  // Enquanto não for editado, o range de solver mantém o que a solução diz sobre as mãos ausentes.
  const solution = content.source.kind === 'solver' ? findRange(set, stored) : undefined
  const unreached = solution?.unreached
  const missing = getMissingHands(content)
  const common = getCommonStrategy(content, selection.selection)

  useEditorShortcuts({
    undo: editor.undo,
    redo: editor.redo,
    save: editor.save,
    selectAll: () => selection.mark(ALL_HANDS, true),
    clearSelection: selection.clear,
  })

  return (
    <div className="chart editor">
      <h1 className="visually-hidden">Range Editor</h1>
      <EditorToolbar editor={editor} onDuplicate={() => setDuplicating(true)} />
      <div className="chart-stage">
        <EditableMatrix
          hands={content.hands}
          unreached={unreached}
          highlights={SITUATIONS[scenario.situation].highlights}
          selection={selection}
        />
      </div>
      <aside className="chart-panel">
        <ScenarioFilters />
        {stored.situation !== scenario.situation && (
          <p className="muted">As alterações vão para o range de {SITUATIONS[stored.situation].label}.</p>
        )}
        <RangeSummary data={solution ?? content} highlights={SITUATIONS[scenario.situation].highlights} />
        <SelectionTools selection={selection} />
        <StrategyForm
          // Recomeça da estratégia das mãos escolhidas sempre que ela muda.
          key={`${stored.situation}/${stored.position}/${JSON.stringify(common)}`}
          actions={getActions(stored)}
          initial={common}
          count={selection.selection.size}
          onApply={(strategy) => editor.apply(selection.selection, strategy)}
        />
        {missing.length > 0 && !unreached && (
          <div className="missing">
            <p>
              {missing.length} {missing.length === 1 ? 'mão sem dados' : 'mãos sem dados'}
            </p>
            <button type="button" className="button-secondary" onClick={() => editor.apply(missing, { fold: 100 })}>
              Completar com fold
            </button>
          </div>
        )}
        <DataOrigin range={solution ?? { ...content, scenario: stored }} source={content.source} format={set.format} />
      </aside>
      {duplicating && <DuplicateDialog editor={editor} onClose={() => setDuplicating(false)} />}
    </div>
  )
}

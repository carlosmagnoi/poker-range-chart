import { useState } from 'react'
import { createSet, duplicateSet, getFileName, importSet, isNameTaken, serializeSet } from '../domain/library'
import { downloadText, readJsonFile } from '../services/files'
import {
  deleteSet,
  getOfficialSet,
  isOfficialSet,
  loadLibrary,
  loadSet,
  mergeRanges,
  openSet,
  rememberActiveSet,
  saveSet,
} from '../services/rangeRepository'
import { useRanges } from '../state/RangesContext'
import type { RangeSet, TableFormat } from '../types/strategy'

export interface Notice {
  error?: boolean
  text: string
}

const NOT_SAVED = 'O navegador recusou a gravação. O espaço pode ter acabado ou os dados do site estão bloqueados.'

const UNCHECKED = ' A procedência foi declarada no arquivo e não pôde ser conferida, então os dados de solver aparecem como aproximados.'

function readOfficial(): RangeSet {
  const { base, saved } = openSet(getOfficialSet().id)
  return mergeRanges(base, saved)
}

/** Conjuntos salvos e as operações da biblioteca. Toda falha vira um aviso em `notice`. */
export function useLibrary() {
  const { set: active, dispatch, pending } = useRanges()
  const [library, setLibrary] = useState(loadLibrary)
  const [notice, setNotice] = useState<Notice | null>(null)
  const sets = [readOfficial(), ...library.sets]
  const names = sets.map(({ name }) => name)

  const store = (set: RangeSet, text: string): boolean => {
    const done = saveSet(set)
    setNotice(done ? { text } : { error: true, text: NOT_SAVED })
    if (done) setLibrary(loadLibrary())
    return done
  }

  const activate = (id: string) => {
    rememberActiveSet(id)
    dispatch({ type: 'open', ...openSet(id) })
  }

  return {
    sets,
    unreadable: library.unreadable,
    activeId: active.id,
    /** Com edições pendentes, trocar de conjunto as perderia. */
    locked: pending > 0,
    notice,
    isProtected: ({ id }: RangeSet) => isOfficialSet(id),
    /** Mensagem de erro para o formulário, ou null se o nome serve. */
    checkName: (name: string, except?: string): string | null => {
      if (!name.trim()) return 'Dê um nome ao conjunto.'
      return isNameTaken(name, names.filter((other) => other !== except)) ? 'Já existe um conjunto com esse nome.' : null
    },
    use: (set: RangeSet) => {
      activate(set.id)
      setNotice({ text: `"${set.name}" está em uso.` })
    },
    create: (name: string, format: TableFormat) => {
      const set = createSet(name, format)
      if (store(set, `"${set.name}" foi criado e está em uso. Preencha os ranges no Range Editor.`)) activate(set.id)
    },
    rename: (set: RangeSet, name: string) => {
      const next = { ...(loadSet(set.id) ?? set), name: name.trim() }
      if (store(next, `Conjunto renomeado para "${next.name}".`) && set.id === active.id) {
        dispatch({ type: 'rename', name: next.name })
      }
    },
    duplicate: (set: RangeSet) => {
      const copy = duplicateSet(set, names)
      store(copy, `"${copy.name}" foi criado.`)
    },
    remove: (set: RangeSet) => {
      deleteSet(set.id)
      setLibrary(loadLibrary())
      if (set.id === active.id) activate(getOfficialSet().id)
      setNotice({ text: `"${set.name}" foi excluído.` })
    },
    exportFile: (set: RangeSet) => downloadText(getFileName(set.name), serializeSet(set)),
    /** Conjunto já convertido e validado. */
    importSet: (set: RangeSet) => store(set, `"${set.name}" foi importado do HRC com ${set.ranges.length} ranges.`),
    importFile: async (file: File) => {
      try {
        const set = importSet(await readJsonFile(file), names)
        const count = set.ranges.length
        const fromSolver = set.ranges.some((range) => (range.source ?? set.source).kind === 'solver')
        store(set, `"${set.name}" foi importado com ${count} ${count === 1 ? 'range' : 'ranges'}.${fromSolver ? UNCHECKED : ''}`)
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        setNotice({ error: true, text: `Não foi possível importar ${file.name}: ${reason}.` })
      }
    },
  }
}

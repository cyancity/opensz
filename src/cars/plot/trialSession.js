import { act, getState } from '../../sz3/store.js'
import { saveKey, scopedKey } from '../../sz3/life/profiles.js'
import { encodeMod } from '../../sz3/life/economy.js'
import { createProposalDesk } from './proposalHistory.js'

export const desk = createProposalDesk({
  storage: () => globalThis.localStorage, getState, act,
  saveKey, undoKey: scopedKey('opensz-plot-undo-v1'),
})

export function downloadLayout(layout, name = '福田天台') {
  const url = URL.createObjectURL(new Blob([encodeMod(layout)], { type: 'application/json' }))
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = name + '.roof.json'
    a.click()
  } finally { setTimeout(() => URL.revokeObjectURL(url), 5000) }
}

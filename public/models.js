// Finds the model an agent uses in the list its program offers, which may load later or not include it.

/** A readable name for a Claude model known only by its id: claude-opus-5-6 is Opus 5.6. */
export function modelName(id) {
  const [, family, major, minor] = /^claude-([a-z]+)-(\d{1,2})(?:-(\d{1,2}))?(?:-\d{8})?$/.exec(id) || []
  return family ? `${family[0].toUpperCase()}${family.slice(1)} ${major}${minor ? `.${minor}` : ''}` : id
}

/** The entry for this model. "default" is left out of the second look: it follows whatever is recommended, not this model. */
export const findModel = (all, id) => all.find(m => m.id === (id || 'default')) || all.find(m => m.id !== 'default' && m.real === id)

/** The models to offer, always including the one in use. */
export const withModel = (all, id) => (!id || findModel(all, id) ? all : [...all, { id, name: modelName(id), efforts: ['low', 'medium', 'high', 'xhigh', 'max'] }])

import { CARS } from '../../cars/registry.js'
import { trialBays, ownedBay } from './parkingBays.js'

// Only the road car catalogue can create a street vehicle. Garage exhibits
// never enter this list, even when an older save contains one as its default.
const models = new Map(CARS.map(car => [car.id, car]))
export const streetModel=id=>models.get(id)

export function streetCars(ownedId) {
  const bays = [...trialBays]
  if (models.has(ownedId) && !bays.some(b => b.id === ownedId)) {
    bays.push({ id: ownedId, kind: 'car', ...ownedBay })
  }
  const result = []
  for (const bay of bays) {
    const source = models.get(bay.modelId ?? bay.id)
    if (bay.kind !== 'car' || !source) continue
    const model = source.id === bay.id ? source : { ...source, id: bay.id }
    result.push({ ...bay, model })
  }
  return result
}

export function canSummon(id, ownedId) {
  return models.has(id) && (id === ownedId || id === 'city-hatch' || id === 'gpt-992-gt3')
}

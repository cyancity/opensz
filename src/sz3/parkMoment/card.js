import { CARS } from '../../cars/registry.js'
import { VEHICLE_SPECS } from '../../drive/powertrain.js'
import { trialBays } from '../avenue/parkingBays.js'
import { roadCarId } from '../life/economy.js'

// Never spread a vehicle, profile or a workshop row into display data.
// Workshop titles, author fields and even slot IDs can be user supplied.
const catalogue = new Map(CARS.map(car => [car.id, car]))
const trials = new Map(trialBays.map(({ id, modelId }) => [id, modelId || id]))
const paint = /^#[0-9a-f]{6}$/i

function body(id) {
  if (id === 'city-hatch') return 'hatch'
  if (id === 'city-crossover') return 'cross'
  if (id === 'gpt-m4-f82') return 'coupe'
  if (id === 'gpt-992-gt3' || id === 'gpt-964-rs') return 'fastback'
  return 'wedge'
}

export function carCard(car, state) {
  if (car?.kind !== 'car' || typeof car.id !== 'string' || car.model?.id !== car.id) return null
  const mod = car.id.startsWith('mod-')
  const id = mod ? car.spec?.id : trials.get(car.id) || car.id
  const model = catalogue.get(id)
  if (!model || car.spec !== VEHICLE_SPECS[id] || car.model.sound !== model.sound) return null
  const color = mod ? car.model.color : model.color
  if (typeof color !== 'string' || !paint.test(color)) return null
  const scope = mod ? '工坊试驾' : car.id === roadCarId(state) ? '常用车' :
    car.id === 'gpt-992-gt3' ? '菜单试驾' : '街边试驾'
  const { seconds, kw, length, height, wheelbase, frontRadius, radius } = car.spec
  return { name: model.name, color: color.toUpperCase(), scope, seconds, kw, body: body(id),
    length, height, wheelbase, frontRadius, radius }
}

import { courts } from '../geo/wongteeSurvey.js'

// Designed game bays along the kerb in world units. The point of reference is
// the centre of the car. These are not claims about legal parking in Shenzhen.
export const trialBays = [
  { id: 'city-hatch',   kind: 'car',  x: -26.20, z: -71,   yaw: -3.124 },
  { id: 'city-crossover', kind: 'car',  x: -26.10, z: -63,   yaw: -3.124 },
  { id: 'gpt-992-gt3',          kind: 'car',  x: -38.6,  z: -45,   yaw: -1.555 },
  { id: 'gpt-m4-f82',           kind: 'car',  x: -36.6,  z: -45.04,yaw: -1.555 },
  // Reuse the two city models with separate keys for collision, sound and summoning.
  { id: 'trial-central', modelId: 'city-crossover', kind: 'car', x: -26.26, z: -75, yaw: -3.124 },
  { id: 'trial-mintian', modelId: 'city-hatch',     kind: 'car', x: -137, z: -60, yaw: 1.57 },
]
export const ownedBay={x:-26.05,z:-60,yaw:-3.124}

// Both the open void and the pedestrian-only decks are off limits to a
// summoned vehicle. Coordinates on the survey are local metres.
export function onMallCourt(x,z) {
  x*=5
  z*=5
  if (x < -121 || x > 113 || z < -408 || z > -241) return false
  for (const {wall} of courts) {
    let inside=false
    for (let i=0,j=wall.length-1;i<wall.length;j=i++) {
      const [a,b]=wall[j], [u,v]=wall[i]
      if ((b>z)!==(v>z) && x<a+(u-a)*(z-b)/(v-b)) inside=!inside
    }
    if (inside) return true
  }
  return false
}

import { ShennanAvenue } from './avenue/Avenue'
import { AvenueTraffic } from './avenue/Traffic'
import StreetDepth from './geo/StreetDepth.jsx'
import Stations from './cycling/Stations.jsx'
import { Street } from './Street'
import { StreetSigns } from './Signs'
import { Pedestrians } from './People'
import {KerbBays} from './avenue/curbside/KerbBays.jsx'
import {RoadDetails} from './geo/RoadDetails.jsx'

// Road furniture, junction geometry and the population share the same clock.
export function Streetscape(){
  return <>
    <Street />
    <StreetDepth/>
    <ShennanAvenue />
    <KerbBays/>
    <Stations/>
    <AvenueTraffic />
    <StreetSigns />
    <Pedestrians />
    <RoadDetails/>
  </>
}

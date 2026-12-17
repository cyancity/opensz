import {createRoot} from 'react-dom/client'
import './photoMode.js'
import CityApp from './CityApp.jsx'
import {prepareStreetArt} from './perf/streetArt.js'
import {allowNativeMenu} from './contextMenu.js'
prepareStreetArt()
// Let the game and the map handle secondary actions, even with a free cursor.
// Inputs and panels (settings dialogs etc.) keep the native menu.
document.addEventListener('contextmenu',event=>{
  if(!allowNativeMenu(event.target))event.preventDefault()
})
createRoot(document.getElementById('root')).render(<CityApp/>)

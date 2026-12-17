import {wantsTouch} from './sz3/touch/input.js'
import SceneAudio from './audio/radio/SceneAudio.jsx'
import {SocialHost} from './sz3/social/Bridge.jsx'
import { Component,lazy,useState } from 'react'
import './cityApp.css'
import './glass.css'
if(wantsTouch())document.documentElement.classList.add('city-touch')
const DisplaySettings=lazy(()=>import('./perf/DisplaySettings.jsx'))
const StreetGame=lazy(()=>import('./sz3/StreetGame.jsx'))
const Showroom=lazy(()=>import('./cars/Showroom.jsx'))
const firstRoof=new URLSearchParams(location.search).get('map')==='garage'

import EntryLoading from './EntryLoading.jsx'
class CityGuard extends Component{
  state={error:false}
  static getDerivedStateFromError(){return {error:true}}
  render(){return this.state.error?<EntryLoading roof={this.props.roof} error/>:this.props.children}
}

export default function CityApp(){
  const [onRoof,switchTo]=useState(firstRoof)
  return <CityGuard roof={onRoof}><EntryLoading key={String(onRoof)} roof={onRoof}>
    {onRoof?<Showroom/>:<StreetGame/>}
    <SceneAudio roof={onRoof}/>
    <DisplaySettings roof={onRoof}/>
  </EntryLoading>
    <SocialHost roof={onRoof} switchTo={switchTo}/>
  </CityGuard>
}

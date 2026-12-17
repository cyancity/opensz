import {createPair} from './session.js'

// The direct connection owns the ticket, never a nickname or a room. The
// adapter holds no game state, GPS, screen capture, voice or chat messages.
export function rideLobby({now,clock,available,peer,send,notify,host}){
  let current=null
  function eligible(role,phase){
    if(!host||!available())return null
    const state=peer()
    if(!state)return null
    return host.eligible(role,phase,state,clock())
  }
  function connect(){
    disconnect()
    if(!host)return
    const next=createPair({now,clock,eligible,convoy:host.convoy,
      send:msg=>current===next&&available()&&send(msg),
      notify:(card,line)=>{
        if(current!==next)return
        host.transition(card)
        notify(card,line)
      },
    })
    current=next
  }
  function disconnect(){
    current?.close()
    current=null
    host?.reset()
  }
  function dispatch(packet){
    if(!current)return
    if(!available())current.discard(packet)
    else current.receive(packet)
  }
  // A wheel borrows the driver's controls, not the shared camera. Block
  // new offers here, without cancelling an offer or ride already in progress.
  const canAsk=()=>!!current&&!host.choosing?.()
  const ui={
    canInvite:()=>canAsk()&&current.ready()&&!!eligible('driver','invite'),
    ask:()=>canAsk()&&current.ask(),
    accept:card=>current?.accept(card)??false,
    stop:card=>current?.stop(card)??false,
    capture:(camera,v,mode,seconds)=>current?.capture(camera,v,mode,seconds)??false,
    sample:()=>current?.sample()??null,
  }
  return {ui,connect,disconnect,dispatch,expire:()=>current?.expire(),stop:()=>current?.stop()}
}

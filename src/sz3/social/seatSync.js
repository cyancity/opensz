import {gesturePose,stopGesture} from '../avatar/gestures.js'
import {solidAt} from '../collision/world.js'
import {createSeatArrival} from '../avatar/seatArrival.js'
import {sz,toast} from '../store.js'

export function streetSeating(){
  const arrive=createSeatArrival()
  return (id,peers)=>{
    if(arrive(gesturePose,sz.pos,id,peers,solidAt)==='full'){
      stopGesture()
      toast('这里坐满了，往旁边挪一步再试')
    }
  }
}

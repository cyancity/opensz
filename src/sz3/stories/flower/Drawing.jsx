import React,{memo,useId} from 'react'
import Bouquet,{Paints} from './Bouquet.jsx'
import {origin,routes,shape} from './pattern.js'

const tint=(uid,name)=>'url(#'+uid+name+')'
const reflect='translate(360 0) scale(-1 1)'

function Window({uid}){
  return <g>
    <path d="M0 0h360v246H0z" fill={tint(uid,'sky')}/>
    <circle cx="272" cy="56" r="29" fill="#ffe2b1" opacity=".86"/>
    <path d="M0 66h28V44h35v17h11V30h25v33h31v14h66v-8h37v18h48V49h37v27h42v109H0Z" fill="#4d6880" opacity=".6"/>
    <path d="M0 80Q180-33 360 80V153H0Z" fill={tint(uid,'glass')}/>
    <path d="M0 71Q180-43 360 71V91Q180-22 0 91Z" fill="#b39380"/>
    <path d="M0 72Q180-41 360 72" stroke="#ffebbb" strokeWidth="3" fill="none"/>
    <path d="M0 85Q180-28 360 85M0 92Q180-21 360 92" stroke="#f0cb99" strokeWidth="2" fill="none"/>
    {Array.from({length:17},(_,i)=>{
      const x=4+i*22,y=42+52*((x-180)/180)**2
      return <path key={x} d={'M'+x+' '+y+'V158'} stroke="#a1c2cb" opacity=".55"/>
    })}
    <path d="M0 121Q173 56 360 121M0 134Q173 84 360 134" fill="none" stroke="#8cabb8" strokeWidth="2"/>
    <path d="M0 153Q176 133 360 153V165H0Z" fill="#243d55"/>
    <path d="M0 151Q176 131 360 151" stroke="#ffc86a" strokeWidth="2" fill="none"/>
    <path d="M0 160h360v86H0z" fill="#8c625c"/>
    <path d="M0 162h360v82H0z" fill={tint(uid,'grain')}/>
    <path d="M0 176h360M0 209h360M102 160L0 246M220 160L295 246M148 160L110 246" fill="none" stroke="#493848" opacity=".37"/>
    <path d="M0 176h360M0 211h360" fill="none" stroke="#ffe1b6" opacity=".24"/>
  </g>
}

function Phone({d,model,uid,mirror}){
  const read=d.turned&&d.read
  return <g>
    <path d="M-7 224L17 180Q10 124 35 101L137 138L122 195Q102 216 73 219L60 251H-16Z" fill={tint(uid,'skin')}/>
    <path d="M-10 183Q24 192 64 246H-10Z" fill={tint(uid,'cuff')}/>
    <g className="flower-phone" style={{transform:d.turned?'translateY(0)':'translateY(16px)'}}>
      <rect x="32" y="41" width="126" height="157" rx="19" fill="#122234" stroke="#afd7e0" strokeWidth="2"/>
      <rect x="38" y="47" width="114" height="145" rx="14" fill="#d6e7e6"/>
      <rect x="75" y="51" width="40" height="5" rx="3" fill="#122234"/>
      <path d="M51 63h24M82 63h7M116 63h21M50 179h50" stroke="#4a787b" strokeWidth="3" strokeLinecap="round"/>
      <path d="M57 91v38h34v33h29" fill="none" stroke="#3b9896" strokeWidth="3"/>
      <circle cx="120" cy="162" r="4" fill="#3b9896" stroke="#fff"/>
      {routes.map(({x,y,w,h,label},i)=>{
        const blocked=!!model.cells[i]
        const color=blocked?'#a64251':'#0f615e'
        return <g key={label}>
          <rect x={x} y={y} width={w} height={h} rx="7" fill={read?color:'#8799a5'} stroke="white" strokeWidth="1.4"/>
          {read?<text x={x+w/2} y={y+17} textAnchor="middle" fontSize="14" fontWeight="700" fill="white"
            transform={mirror?'translate('+(2*x+w)+' 0) scale(-1 1)':undefined}>{(blocked?'× ':'✓ ')+label}</text>:
            <path d={'M'+(x+12)+' '+(y+13)+'h17m8 0h39'} stroke="#fff8ea" strokeWidth="3" strokeLinecap="round"/>}
        </g>
      })}
    </g>
    <path d="M14 175Q9 155 17 133L28 115C37 105 48 111 43 126L33 149Q46 170 34 183Z" fill={tint(uid,'skin')}/>
    <path d="M30 118Q35 110 40 116L40 122Q32 124 30 118" fill="#ffe2d3"/>
  </g>
}

// The forearms run under the sleeve edges. Back-of-palm and curled fingers
// are separate paint layers so the handle actually sits between them.
function Palm({uid,front=false,guest=false,ghost=false}){
  if(ghost)return front?<g stroke="#ffefce" strokeDasharray="5 4" fill="none" strokeWidth="2.1">
    <path d="M-11 1Q-22-8-14-16L-5-31Q-2-37 6-27Q19-25 25-12L65 3L56 40L19 23Q-17 33-11 1Z"/>
    <circle r="11"/>
  </g>:null
  if(front)return <g fill={tint(uid,'skin')} stroke="#b8745c" strokeWidth=".8">
    <path d="M16-10Q3-24-11-20C-20-18-19-9-9-9L3-6L7 5Z"/>
    <path d="M-12-8Q-20-7-18 0Q-16 5-5 4L4 2Q12-1 7-7Q4-10-12-8Z"/>
    <path d="M-12 4Q-16 7-11 13Q-6 17 5 13Q13 10 9 4Q7 1-12 4Z"/>
    <path d="M-6 15Q-10 18-3 22Q2 23 10 19Q16 14 10 12Z"/>
    <path d="M31-3Q22-17 11-24L2-28C-6-31-12-23-7-19L6-9Q14-4 11 8Q21 13 28 10" strokeWidth=".65"/>
    <path d="M-5-23Q-3-28 3-25L8-22L4-17L-4-21Z" fill="#ffded1" stroke="none"/>
  </g>
  return <g>
    <path d="M8-22Q23-23 34-12L171 25L161 87L31 23Q2 28-9 17L-12-8Z" fill={tint(uid,'skin')}/>
    <path d="M54-11Q40 17 39 35L177 97L184 23Z" fill={guest?'#f5d0a3':tint(uid,'cuff')}/>
    <path d="M60-10Q46 21 46 37M65-8Q53 17 51 38" stroke="#fff1dd" strokeWidth="2" opacity=".68" fill="none"/>
  </g>
}

function Rehearse({d,uid,cover}){
  const paper=cover||d.stage==='paper'
  const model=shape(d)
  const mirror=!paper&&d.hand==='left'
  const test=d.stage==='grip'
  const ghost=test&&(!d.tried||!model.held)
  const [x,y]=paper?[180,168]:origin
  const grip='translate('+(x+52)+' '+(y-25)+')'
  return <g transform={mirror?reflect:undefined}>
    <ellipse cx={x} cy={y+42} rx="78" ry="11" fill="#281c31" opacity=".32"/>
    {d.stage==='turn'&&<Phone {...{uid,d,model,mirror}}/>}
    {!paper&&<g transform={grip}><Palm {...{uid,ghost}}/></g>}
    <g transform={'translate('+x+' '+y+')'}><Bouquet {...{d,uid}}/></g>
    {!paper&&<g transform={grip}><Palm {...{uid,ghost}} front/></g>}
    {paper&&!cover&&['l','r'].map((k,i)=>d.crease.includes(k)?null:
      <g key={k} transform={'translate('+(i?298:62)+' 175) scale('+(i?-1:1)+' 1)'}>
        <path d="M-22-11Q1-25 17-7L9-6M17-7L15-16" stroke="#fff1c9" strokeWidth="2.7" strokeLinecap="round" fill="none"/>
      </g>)}
  </g>
}

function Pass({d,uid,settled}){
  // Render the resting pose directly. Optional CSS keyframes blend into it
  // after an explicit handoff, including when reduced motion changes mid-way.
  const leaving=settled
  const part=(front,guest)=>{
    const holding=guest?(d.shown||settled):!leaving
    const direction=guest?-1:1
    const off=guest?-224:224
    return <g className={guest?'flower-guest':'flower-maker'}
      style={{transform:holding?(leaving?'translateX(-26px)':'none'):'translateX('+off+'px)'}}>
      <g transform={'translate('+(180+direction*(d.out&&!guest?43:52))+' 141) scale('+direction+' 1)'}>
        <Palm {...{uid,guest,front}}/>
      </g>
    </g>
  }
  return <g transform={d.hand==='left'?reflect:undefined}>
    <ellipse cx="180" cy="212" rx="77" ry="11" fill="#191b2e" opacity=".3"/>
    {part(false,false)}{part(false,true)}
    <g className="flower-taken" style={{transform:leaving?'translateX(-26px)':'none'}}>
      <g transform="translate(180 166)"><Bouquet {...{uid,d}} delivery/></g>
    </g>
    {part(true,true)}{part(true,false)}
  </g>
}

function Rack({d,uid,settled}){
  const x=d.slot==='left'?100:260
  const arch=left=>left?'M-61 6Q-22-21 61-7':'M-61-7Q22-21 61 6'
  return <g className="flower-rack" style={{transform:d.shown?'scale(.86)':'none'}}>
    <path d="M-16 202L46 146H314L376 202V260H-16Z" fill="#244a56"/>
    <path d="M-16 202H376M180 202V246" stroke="#82cabe" strokeWidth="2"/>
    <g className="flower-slot" style={{transform:'translateX('+x+'px)'}}>
      <ellipse cy="194" rx="64" ry="10" fill="#152835"/>
      <g className="flower-set-down" style={{transform:settled?'translateY(0)':'translateY(-11px)'}}>
        <g transform="translate(0 160) scale(.87)"><Bouquet {...{uid,d}} delivery/></g>
      </g>
      <path d={arch(d.face==='left')} transform="translate(0 180)" stroke="#fff6dc" strokeWidth="6" fill="none" strokeLinecap="round"/>
    </g>
    {['left','right'].map((slot,i)=>{
      const focus=slot===d.slot
      const color=focus?d.shown&&d.face!==d.slot?'#ff9982':'#9bf8da':'#a2b3b8'
      return <g key={slot} transform={'translate('+(i?260:100)+' 216)'}>
        <path d={arch(!i)} stroke={color} fill="none" strokeWidth="4" strokeLinecap="round"/>
        <text y="20" fontSize="13" fontWeight="600" fill={color} textAnchor="middle">{i?'右格':'左格'}</text>
      </g>
    })}
  </g>
}

export default memo(function Drawing({d,cover=false,settled=false,play=false,label}){
  const uid='stem'+useId().replace(/[^a-z0-9]/gi,'')
  const delivery=d.stage==='offer'&&!cover
  return <div className="flower-sketch" data-fl-play={play?'true':'false'}>
    <svg viewBox="0 0 360 246" xmlns="http://www.w3.org/2000/svg" role="img" aria-label={label}>
      <Paints uid={uid}/><Window uid={uid}/>
      {!delivery?<Rehearse {...{uid,d,cover}}/>:d.ending==='shelf'?
        <Rack {...{uid,d,settled}}/>:<Pass {...{uid,d,settled,play}}/>}
    </svg>
  </div>
})

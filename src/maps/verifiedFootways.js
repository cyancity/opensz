// The coarse terrain cell spans 19.72 m. Its centre is inside the Galaxy
// podium, while the west part covers the east pavement of Zhongxin 5th Rd.
// These sub-cell strips are also pedestrian paths. They may refine solid
// land only. Never override water or the actual walls, poles and street props.
const upper=-78.2, lower=-52
const eastEdge = z => 25.28+(z+83.28)*.48/35.96+1.4
const center = z => eastEdge(z)+.48
export const stationFootway=[[center(upper),upper],[center(lower),lower]]
export const onVerifiedWalk=(x,z)=>x>27&&x<28&&z>=upper&&z<=lower&&Math.abs(x-center(z))<=.17

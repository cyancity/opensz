// Optional rendering override. Never consulted by physics, right of way or AI.
// The owner must release the projection when leaving a shared view.
export const roadView = { current: null }
export const signalTime = local => roadView.current?.time ?? local

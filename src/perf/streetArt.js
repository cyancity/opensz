// The art package is maintained upstream. Resolve the product preset before
// loading the street chunk, without changing the supplied shaders or presets.
export function artQuery(input) {
  const url=new URL(input)
  if (url.searchParams.get('map')==='garage') return url.href
  const choice=url.searchParams.get('art')
  const demo=url.searchParams.get('artdemo')==='1'
  if (choice!=='off' && !(demo && choice)) url.searchParams.set('art','bc')
  return url.href
}
export function prepareStreetArt() {
  const url=artQuery(location.href)
  if (url!==location.href) history.replaceState(history.state,'',url)
}
// The supplied demo links back to the original look by dropping the query
// parameter. In the game, opt out explicitly so that link remains useful.
export function selectOriginal(event) {
  const link=event.target.closest?.('.art-switch a')
  if(!link)return
  const url=new URL(link.href)
  if(!url.searchParams.has('art')){
    url.searchParams.set('art','off')
    link.href=url.href
  }
}

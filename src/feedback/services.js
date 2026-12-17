// Vite replaces this flag at build time. Raw modules and static builds are offline.
export const servicesEnabled = typeof __OPENSZ_SERVICES__ !== 'undefined' && __OPENSZ_SERVICES__ === true

export async function siteRequest(path, options) {
  if (!servicesEnabled) throw new Error('本站未启用社区服务。')
  return fetch(path, {
    ...options, credentials:'omit', cache:'no-store', mode:'same-origin',
    referrerPolicy:'no-referrer', redirect:'error',
  })
}

// Dedicated outgoing links. No page URL, report fields, imported settings,
// service responses or query parameters are inputs to this module.
const repo='https://github.com/cyancity/opensz'
const destination=path=>Object.freeze({
  href:repo+path,target:'_blank',rel:'noopener noreferrer',referrerPolicy:'no-referrer',
})
export const reportLinks=Object.freeze({
  bug:destination('/issues/new?template=bug.yml'),
  security:destination('/security/advisories/new'),
  forms:destination('/issues/new/choose'),
})

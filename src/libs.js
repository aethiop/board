// The libraries. They come from CDNs. A computer of your own fetches them once and hands them on, so no other device of yours has to ask anybody outside.

// GUN and SEA from GitHub, at the commit of 29 December 2026. The keys go through them, so what arrives has to be exactly this.
const GUN = {
  '/gh/amark/gun@6f6a9cdf5bc8c988b71c0cc58cab59db8801c86e/gun.js': 'iuloFUndffRPPRiNkUdDaEG7Axy+GziuXfDZNBjGZRw=',
  '/gh/amark/gun@6f6a9cdf5bc8c988b71c0cc58cab59db8801c86e/sea.js': 'ajf69ZZohCzWMF3w+UywVwznmhRwv5EonMA8NGk0ZDQ=',
}
/** Where a library lies outside. */
const outside = path => (/^\/(gh|npm)\//.test(path) ? 'https://cdn.jsdelivr.net' : 'https://esm.sh') + path

export { GUN, outside }

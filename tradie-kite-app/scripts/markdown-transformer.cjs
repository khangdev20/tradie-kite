// Keep the reviewed Markdown in docs/legal as the only copy. Both bundlers
// load it as plain text. Never evaluate document content as JavaScript.
const { createHash } = require('node:crypto')
const upstream = require('@react-native/metro-babel-transformer')
const asModule = text => 'module.exports = ' + JSON.stringify(text)

module.exports = {
  // Metro asks for the compiler key. Jest needs a different key for every
  // document revision or it can keep rendering an obsolete consent notice.
  getCacheKey(text, filename) {
    if (typeof text !== 'string') return upstream.getCacheKey()
    return createHash('sha256').update(filename).update(asModule(text)).digest('hex')
  },
  transform(args) {
    if (!args.filename.endsWith('.md')) return upstream.transform(args)
    return upstream.transform({ ...args, src: asModule(args.src) })
  },
  process(text) {
    return { code: asModule(text) }
  },
}

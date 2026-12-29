// Keep the reviewed Markdown in docs/legal as the only copy. Both bundlers
// load it as plain text. Never evaluate document content as JavaScript.
const upstream = require('@react-native/metro-babel-transformer')
const asModule = text => 'module.exports = ' + JSON.stringify(text)

module.exports = {
  ...upstream,
  transform(args) {
    if (!args.filename.endsWith('.md')) return upstream.transform(args)
    return upstream.transform({ ...args, src: asModule(args.src) })
  },
  process(text) {
    return { code: asModule(text) }
  },
}

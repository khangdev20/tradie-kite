// Stripe 0.65.1 wraps this component in forwardRef but drops the ref at
// module load. Metro consumes the TSX source on both iOS and Android.
const fs = require('node:fs')
const path = require('node:path')

const manifest = require.resolve('@stripe/stripe-react-native/package.json')
if (require(manifest).version === '0.65.1') {
  const file = path.join(path.dirname(manifest), 'src/components/PaymentMethodMessagingElement.tsx')
  const source = fs.readFileSync(file, 'utf8')
  const render = '({ appearance, configuration, onStateChange, ...props }) =>'
  const fixed = '({ appearance, configuration, onStateChange, ...props }, forwardedRef) =>'
  const target = 'ref={forwardedRef ?? viewRef}'

  if (source.includes(render) && source.includes('ref={viewRef}')) {
    fs.writeFileSync(file, source.replace(render, fixed).replace('ref={viewRef}', target))
  } else if (!source.includes(fixed) || !source.includes(target)) {
    throw new Error('Unexpected Stripe messaging component. Review the forwardRef patch.')
  }
}

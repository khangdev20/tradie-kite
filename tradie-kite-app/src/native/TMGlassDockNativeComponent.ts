import type { CodegenTypes, HostComponent, ViewProps } from 'react-native'
import { codegenNativeComponent } from 'react-native'

interface NativeProps extends ViewProps {
  configuration: string
  onTabSelect: CodegenTypes.DirectEventHandler<Readonly<{ routeKey: string }>>
}

export default codegenNativeComponent<NativeProps>('TMGlassDock', {
  excludedPlatforms: ['android'],
}) as HostComponent<NativeProps>

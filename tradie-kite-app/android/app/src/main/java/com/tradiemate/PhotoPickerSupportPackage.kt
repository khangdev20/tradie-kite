package com.tradiemate

import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

private const val NAME = "PhotoPickerSupport"

// The same contract used by react-native-image-picker silently opens Documents
// when neither the system photo picker nor its backport is installed.
private class PhotoPickerSupport(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = NAME

  @ReactMethod
  fun isAvailable(promise: Promise) {
    promise.resolve(PickVisualMedia.isPhotoPickerAvailable(reactApplicationContext))
  }
}

class PhotoPickerSupportPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
      if (name == NAME) PhotoPickerSupport(reactContext) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(NAME to ReactModuleInfo(NAME, PhotoPickerSupport::class.java.name, false, false, false, false))
  }
}

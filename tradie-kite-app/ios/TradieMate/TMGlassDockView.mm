#import <React_RCTAppDelegate/RCTDefaultReactNativeFactoryDelegate.h>
#import <React/RCTViewComponentView.h>
#import <react/renderer/components/TradieDockSpec/ComponentDescriptors.h>
#import <react/renderer/components/TradieDockSpec/RCTComponentViewHelpers.h>
#import "TradieMate-Swift.h"

using namespace facebook::react;

@interface TMGlassDockView : RCTViewComponentView <RCTTMGlassDockViewProtocol>
@end

@implementation TMGlassDockView
+ (ComponentDescriptorProvider)componentDescriptorProvider {
  return concreteComponentDescriptorProvider<TMGlassDockComponentDescriptor>();
}

- (instancetype)initWithFrame:(CGRect)frame {
  if ((self = [super initWithFrame:frame])) {
    _props = std::make_shared<const TMGlassDockProps>();
    TMGlassDock *dock = [[TMGlassDock alloc] initWithFrame:self.bounds];
    __weak TMGlassDockView *weakSelf = self;
    dock.onSelect = ^(NSString *key) {
      TMGlassDockView *view = weakSelf;
      if (view && view->_eventEmitter) {
        auto emitter = std::static_pointer_cast<const TMGlassDockEventEmitter>(view->_eventEmitter);
        emitter->onTabSelect({std::string(key.UTF8String)});
      }
    };
    self.contentView = dock;
  }
  return self;
}

- (void)updateProps:(Props::Shared const &)props oldProps:(Props::Shared const &)oldProps {
  const auto &next = *std::static_pointer_cast<const TMGlassDockProps>(props);
  if (!oldProps || next.configuration != std::static_pointer_cast<const TMGlassDockProps>(oldProps)->configuration) {
    [(TMGlassDock *)self.contentView configure:[NSString stringWithUTF8String:next.configuration.c_str()]];
  }
  [super updateProps:props oldProps:oldProps];
}
@end

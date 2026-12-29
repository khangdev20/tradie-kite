import UIKit

private struct DockConfiguration: Decodable {
  struct Item: Decodable {
    let key, label, icon: String
    let badgeCount: Int?
  }
  let items: [Item]
  let activeKey, accent, muted, surface, tint: String
  let dark: Bool
}

private extension UIColor {
  convenience init(dockHex: String) {
    let rgb = UInt32(dockHex.dropFirst(), radix: 16) ?? 0
    self.init(red: CGFloat((rgb >> 16) & 255) / 255,
              green: CGFloat((rgb >> 8) & 255) / 255,
              blue: CGFloat(rgb & 255) / 255, alpha: 1)
  }
}

@objc(TMGlassDock)
final class GlassDock: UIView {
  @objc var onSelect: ((String) -> Void)?
  private let material = UIVisualEffectView()
  private let stack = UIStackView()
  private let lens = UIVisualEffectView()
  private let feedback = UISelectionFeedbackGenerator()
  private var preview: Int?
  private var pending: DispatchWorkItem?
  private var lastBounds = CGRect.zero
  private lazy var hold: UILongPressGestureRecognizer = {
    let gesture = UILongPressGestureRecognizer(target: self, action: #selector(scrub(_:)))
    gesture.minimumPressDuration = 0.18
    gesture.allowableMovement = 14
    gesture.cancelsTouchesInView = true
    gesture.delaysTouchesBegan = false
    gesture.delaysTouchesEnded = false
    return gesture
  }()
  private var reduced: Bool { UIAccessibility.isReduceMotionEnabled }
  private var opaqueMaterial: Bool {
    UIAccessibility.isReduceTransparencyEnabled || UIAccessibility.isDarkerSystemColorsEnabled
  }
  private var selectedIndex: Int? {
    guard let config else { return nil }
    return config.items.firstIndex { $0.key == config.activeKey }
  }
  private var badges: [UIView] = []
  private var config: DockConfiguration?
  private let symbols = ["home": "house", "briefcase": "briefcase", "receipt": "receipt", "user": "person"]

  override init(frame: CGRect) {
    super.init(frame: frame)
    accessibilityTraits = .tabBar
    isAccessibilityElement = false
    material.clipsToBounds = true
    addSubview(material)
    stack.distribution = .fillEqually
    stack.spacing = 2
    // Siblings allow the lifted lens to extend beyond the clipped dock material.
    lens.isUserInteractionEnabled = false
    lens.accessibilityElementsHidden = true
    lens.clipsToBounds = true
    addSubview(lens)
    addSubview(stack)
    addGestureRecognizer(hold)
    NotificationCenter.default.addObserver(self, selector: #selector(cancelInteraction),
      name: UIApplication.willResignActiveNotification, object: nil)
    NotificationCenter.default.addObserver(self, selector: #selector(cancelInteraction),
      name: UIAccessibility.reduceMotionStatusDidChangeNotification, object: nil)
    NotificationCenter.default.addObserver(self, selector: #selector(updateMaterial),
      name: UIAccessibility.reduceTransparencyStatusDidChangeNotification, object: nil)
    NotificationCenter.default.addObserver(self, selector: #selector(updateMaterial),
      name: UIAccessibility.darkerSystemColorsStatusDidChangeNotification, object: nil)
    updateMaterial()
  }

  required init?(coder: NSCoder) { fatalError("Programmatic view") }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window == nil { cancelInteraction() }
    #if DEBUG
    if window != nil {
      let effect = material.effect.map { String(describing: type(of: $0)) } ?? "opaque"
      print("[TMGlassDock] mounted with \(effect)")
    }
    #endif
  }

  @objc private func updateMaterial() {
    cancelInteraction()
    let solid = opaqueMaterial
    material.backgroundColor = solid ? config.map { UIColor(dockHex: $0.surface) } : nil
    if solid {
      material.effect = nil
    } else {
      #if compiler(>=6.2)
      if #available(iOS 26.0, *) {
        material.effect = UIGlassEffect(style: .regular)
      } else {
        material.effect = UIBlurEffect(style: .systemMaterial)
      }
      #else
      material.effect = UIBlurEffect(style: .systemMaterial)
      #endif
    }
    layer.shadowOpacity = solid ? 0.14 : 0.09
    layer.shadowRadius = 9
    layer.shadowOffset = CGSize(width: 0, height: 4)
  }

  override func traitCollectionDidChange(_ previous: UITraitCollection?) {
    super.traitCollectionDidChange(previous)
    if previous?.preferredContentSizeCategory != traitCollection.preferredContentSizeCategory, let config {
      apply(config)
    }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    material.frame = bounds
    material.layer.cornerRadius = bounds.height / 2
    layer.shadowPath = UIBezierPath(roundedRect: bounds, cornerRadius: bounds.height / 2).cgPath
    stack.frame = bounds.insetBy(dx: 6, dy: 5)
    stack.layoutIfNeeded()
    if lastBounds != bounds {
      lastBounds = bounds
      cancelInteraction()
    } else if preview == nil && pending == nil {
      settle(animated: false)
    }
  }

  @objc func configure(_ json: String) {
    guard let next = try? JSONDecoder().decode(DockConfiguration.self, from: Data(json.utf8)) else { return }
    apply(next)
  }

  private func apply(_ next: DockConfiguration) {
    let changed = config != nil && config?.activeKey != next.activeKey
    if preview != nil { cancelInteraction() }
    clearPending()
    let refreshMaterial = config?.surface != next.surface || config?.dark != next.dark
    config = next
    overrideUserInterfaceStyle = next.dark ? .dark : .light
    if refreshMaterial { updateMaterial() }
    // Reuse the controls so VoiceOver focus survives a selection change.
    if stack.arrangedSubviews.count != next.items.count {
      stack.arrangedSubviews.forEach { $0.removeFromSuperview() }
      badges.removeAll()
      for _ in next.items {
        let button = UIButton(type: .system)
        button.addTarget(self, action: #selector(selectTab(_:)), for: .touchUpInside)
        let dot = UIView()
        dot.isUserInteractionEnabled = false
        dot.layer.cornerRadius = 4
        dot.translatesAutoresizingMaskIntoConstraints = false
        button.addSubview(dot)
        NSLayoutConstraint.activate([
          dot.widthAnchor.constraint(equalToConstant: 8),
          dot.heightAnchor.constraint(equalToConstant: 8),
          dot.centerXAnchor.constraint(equalTo: button.centerXAnchor, constant: 13),
          dot.topAnchor.constraint(equalTo: button.topAnchor, constant: 5)
        ])
        badges.append(dot)
        stack.addArrangedSubview(button)
      }
    }
    for (index, item) in next.items.enumerated() {
      guard let button = stack.arrangedSubviews[index] as? UIButton else { continue }
      let active = item.key == next.activeKey
      let symbol = symbols[item.icon] ?? "circle"
      let icon = (active ? UIImage(systemName: symbol + ".fill") : nil) ?? UIImage(systemName: symbol)
      var style = UIButton.Configuration.plain()
      style.cornerStyle = .capsule
      style.background.backgroundColor = .clear
      style.image = icon
      style.preferredSymbolConfigurationForImage = .init(pointSize: 19, weight: .medium)
      style.imagePlacement = .top
      style.imagePadding = 3
      style.contentInsets = .zero
      style.baseForegroundColor = UIColor(dockHex: active ? next.accent : next.muted)
      let size = min(20, UIFontMetrics.default.scaledValue(for: 12))
      style.attributedTitle = AttributedString(item.label, attributes: AttributeContainer([
        .font: UIFont.systemFont(ofSize: size, weight: active ? .semibold : .medium)
      ]))
      button.configuration = style
      button.titleLabel?.numberOfLines = 1
      button.titleLabel?.adjustsFontSizeToFitWidth = true
      button.titleLabel?.minimumScaleFactor = 0.6
      button.tag = index
      button.accessibilityTraits = active ? [.button, .selected] : .button
      button.accessibilityLabel = item.label
      badges[index].isHidden = (item.badgeCount ?? 0) < 1
      badges[index].backgroundColor = UIColor(dockHex: next.accent)
      button.accessibilityValue = item.badgeCount.flatMap { $0 > 0 ? "\($0) new" : nil }
    }
    stack.layoutIfNeeded()
    settle(animated: changed && window != nil)
    setNeedsLayout()
  }

  private func clearPending() {
    pending?.cancel()
    pending = nil
  }

  @objc private func cancelInteraction() {
    clearPending()
    if preview != nil {
      preview = nil
      hold.isEnabled = false
      hold.isEnabled = true
    }
    lens.layer.removeAllAnimations()
    stack.arrangedSubviews.forEach { $0.layer.removeAllAnimations() }
    settle(animated: false)
  }

  private func settle(animated: Bool) {
    guard let index = selectedIndex, let config, stack.arrangedSubviews.indices.contains(index) else {
      lens.isHidden = true
      return
    }
    lens.effect = nil
    lens.backgroundColor = UIColor(dockHex: config.tint)
    moveLens(to: index, animated: animated)
  }

  private func moveLens(to index: Int, x: CGFloat? = nil, animated: Bool) {
    let button = stack.arrangedSubviews[index]
    guard !button.bounds.isEmpty else { return }
    let lifted = preview != nil && !reduced
    let midpoint = stack.convert(button.center, to: self)
    let size = button.bounds.size
    let radius = size.width / 2
    let centerX = min(max(x ?? midpoint.x, stack.frame.minX + radius), stack.frame.maxX - radius)
    lens.isHidden = false
    lens.bounds = CGRect(origin: .zero, size: size)
    lens.layer.cornerRadius = min(size.width, size.height) / 2
    let changes = {
      self.lens.center = CGPoint(x: centerX, y: midpoint.y - (lifted ? 3 : 0))
      self.lens.transform = lifted ? CGAffineTransform(scaleX: 1.08, y: 1.08) : .identity
      for (i, tab) in self.stack.arrangedSubviews.enumerated() {
        tab.transform = lifted && i == index ? CGAffineTransform(scaleX: 1.05, y: 1.05) : .identity
      }
    }
    if animated && !reduced {
      UIView.animate(withDuration: 0.22, delay: 0, usingSpringWithDamping: 0.82,
        initialSpringVelocity: 0, options: [.beginFromCurrentState, .allowUserInteraction], animations: changes)
    } else {
      changes()
    }
  }

  private func candidate(at point: CGPoint) -> Int? {
    let buttons = stack.arrangedSubviews
    let x = stack.convert(point, from: self).x
    if let preview, abs(x - buttons[preview].center.x) <= buttons[preview].bounds.width / 2 + 4 {
      return preview
    }
    return buttons.indices.min { abs(buttons[$0].center.x - x) < abs(buttons[$1].center.x - x) }
  }

  @objc private func scrub(_ gesture: UILongPressGestureRecognizer) {
    let point = gesture.location(in: self)
    switch gesture.state {
    case .began:
      guard let index = candidate(at: point), config != nil else { return }
      clearPending()
      preview = index
      feedback.prepare()
      if !opaqueMaterial {
        lens.backgroundColor = .clear
        lens.effect = material.effect
      }
      moveLens(to: index, x: reduced ? nil : point.x, animated: true)
    case .changed:
      guard let previous = preview, let index = candidate(at: point) else { return }
      if previous != index {
        preview = index
        if bounds.contains(point) { feedback.selectionChanged() }
      }
      if !reduced || previous != index {
        moveLens(to: index, x: reduced ? nil : point.x, animated: false)
      }
    case .ended:
      guard preview != nil else { return }
      let target = candidate(at: point)
      preview = nil
      let inside = UIBezierPath(roundedRect: bounds, cornerRadius: bounds.height / 2).contains(point)
      guard inside, let target, target != selectedIndex, let config else {
        settle(animated: true)
        return
      }
      // Keep the preview aligned until React Navigation confirms activeKey.
      // A prevented tabPress produces no update, so restore the confirmed tab.
      moveLens(to: target, animated: true)
      let rollback = DispatchWorkItem { [weak self] in
        self?.pending = nil
        self?.settle(animated: true)
      }
      pending = rollback
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.35, execute: rollback)
      onSelect?(config.items[target].key)
    case .cancelled, .failed:
      guard preview != nil else { return }
      preview = nil
      settle(animated: true)
    default: break
    }
  }

  @objc private func selectTab(_ sender: UIButton) {
    guard preview == nil, let config, config.items.indices.contains(sender.tag) else { return }
    if pending != nil {
      clearPending()
      settle(animated: true)
    }
    onSelect?(config.items[sender.tag].key)
  }
}

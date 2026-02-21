import SwiftUI

enum Theme {
    // Backgrounds
    static let bg = Color(light: .white, dark: .black)
    static let bgSecondary = Color(light: .init(white: 0.96), dark: .init(white: 0.08))

    // Foregrounds
    static let fg = Color(light: .black, dark: .white)
    static let fgSecondary = Color(light: .init(white: 0.45), dark: .init(white: 0.55))
    static let fgTertiary = Color(light: .init(white: 0.7), dark: .init(white: 0.3))

    // Interactive
    static let buttonBg = Color(light: .init(white: 0.1), dark: .init(white: 0.9))
    static let buttonFg = Color(light: .white, dark: .black)
    static let buttonSecondaryBg = Color(light: .init(white: 0.9), dark: .init(white: 0.15))

    // Borders
    static let border = Color(light: .init(white: 0.85), dark: .init(white: 0.2))

    // Game scene (UIColor for SpriteKit)
    static func sceneBg(dark: Bool) -> UIColor {
        dark ? .black : .white
    }
    static func sceneFg(dark: Bool) -> UIColor {
        dark ? .white : .black
    }
    static func sceneSecondary(dark: Bool) -> UIColor {
        dark ? UIColor(white: 0.55, alpha: 1) : UIColor(white: 0.45, alpha: 1)
    }
    static func sceneTertiary(dark: Bool) -> UIColor {
        dark ? UIColor(white: 0.2, alpha: 1) : UIColor(white: 0.8, alpha: 1)
    }
    static func sceneSubtle(dark: Bool) -> UIColor {
        dark ? UIColor(white: 0.1, alpha: 1) : UIColor(white: 0.93, alpha: 1)
    }
}

private extension Color {
    init(light: UIColor, dark: UIColor) {
        self.init(uiColor: UIColor { traits in
            traits.userInterfaceStyle == .dark ? dark : light
        })
    }
}

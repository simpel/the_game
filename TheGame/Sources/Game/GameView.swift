import SwiftUI
import SpriteKit

struct GameView: View {
    @EnvironmentObject var authViewModel: AuthViewModel
    @Environment(\.dismiss) private var dismiss
    @Environment(\.colorScheme) private var colorScheme
    @State private var gameOver = false
    @State private var finalScore = 0
    @State private var sceneId = UUID()

    private func makeScene() -> GameScene {
        let scene = GameScene()
        scene.size = CGSize(width: 390, height: 844)
        scene.scaleMode = .aspectFill
        scene.isDarkMode = colorScheme == .dark
        scene.onGameOver = { score in
            finalScore = score
            withAnimation(.easeIn(duration: 0.3)) {
                gameOver = true
            }
        }
        return scene
    }

    var body: some View {
        ZStack {
            SpriteView(scene: makeScene())
                .ignoresSafeArea()
                .id(sceneId)

            if gameOver {
                gameOverOverlay
            }
        }
        .navigationBarBackButtonHidden(true)
        .statusBarHidden()
    }

    private var gameOverOverlay: some View {
        VStack(spacing: 24) {
            Text("\(finalScore)")
                .font(.system(size: 64, weight: .thin, design: .monospaced))
                .foregroundStyle(Theme.fg)

            VStack(spacing: 12) {
                Button {
                    gameOver = false
                    finalScore = 0
                    sceneId = UUID()
                } label: {
                    Text("Retry")
                        .font(.system(size: 15, weight: .medium))
                        .frame(width: 140)
                        .padding(.vertical, 12)
                        .background(Theme.buttonBg)
                        .foregroundStyle(Theme.buttonFg)
                        .clipShape(RoundedRectangle(cornerRadius: 8))
                }

                Button {
                    dismiss()
                } label: {
                    Text("Menu")
                        .font(.system(size: 15, weight: .medium))
                        .foregroundStyle(Theme.fgSecondary)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Theme.bg.opacity(0.85))
    }
}

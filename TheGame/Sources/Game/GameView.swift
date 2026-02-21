import SwiftUI
import SpriteKit

struct GameView: View {
    @EnvironmentObject var authViewModel: AuthViewModel
    @Environment(\.dismiss) private var dismiss
    @State private var gameOver = false
    @State private var finalScore = 0

    private var scene: GameScene {
        let scene = GameScene()
        scene.size = CGSize(width: 390, height: 844) // iPhone 14 logical size
        scene.scaleMode = .aspectFill
        scene.onGameOver = { score in
            finalScore = score
            gameOver = true
        }
        return scene
    }

    var body: some View {
        ZStack {
            SpriteView(scene: scene)
                .ignoresSafeArea()

            if gameOver {
                gameOverOverlay
            }
        }
        .navigationBarBackButtonHidden(true)
    }

    private var gameOverOverlay: some View {
        VStack(spacing: 20) {
            Text("Game Over")
                .font(.system(size: 40, weight: .black, design: .rounded))
                .foregroundStyle(.white)

            Text("Score: \(finalScore)")
                .font(.title2)
                .foregroundStyle(.white)

            Button("Back to Menu") {
                dismiss()
            }
            .padding()
            .background(.blue)
            .foregroundStyle(.white)
            .clipShape(RoundedRectangle(cornerRadius: 12))
        }
        .padding(32)
        .background(.black.opacity(0.7))
        .clipShape(RoundedRectangle(cornerRadius: 20))
    }
}

import SwiftUI

struct MainMenuView: View {
    @EnvironmentObject var authViewModel: AuthViewModel
    @State private var showLeaderboard = false

    var body: some View {
        NavigationStack {
            VStack(spacing: 24) {
                Spacer()

                Text("THE GAME")
                    .font(.system(size: 48, weight: .black, design: .rounded))

                Spacer()

                NavigationLink(destination: GameView()) {
                    MenuButton(title: "Play", color: .blue)
                }

                Button {
                    showLeaderboard = true
                } label: {
                    MenuButton(title: "Leaderboard", color: .orange)
                }

                Button {
                    Task { await authViewModel.signOut() }
                } label: {
                    MenuButton(title: "Sign Out", color: .red)
                }

                Spacer()
            }
            .padding()
            .sheet(isPresented: $showLeaderboard) {
                LeaderboardView()
            }
        }
    }
}

struct MenuButton: View {
    let title: String
    let color: Color

    var body: some View {
        Text(title)
            .font(.title2.bold())
            .frame(maxWidth: .infinity)
            .padding()
            .background(color)
            .foregroundStyle(.white)
            .clipShape(RoundedRectangle(cornerRadius: 16))
            .padding(.horizontal, 40)
    }
}

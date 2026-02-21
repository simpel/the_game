import SwiftUI

struct MainMenuView: View {
    @EnvironmentObject var authViewModel: AuthViewModel
    @State private var showLeaderboard = false

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                Spacer()

                Text("GRAVITY\nFLIP")
                    .font(.system(size: 52, weight: .thin, design: .monospaced))
                    .multilineTextAlignment(.center)
                    .foregroundStyle(Theme.fg)

                Spacer()

                VStack(spacing: 12) {
                    NavigationLink(destination: GameView()) {
                        Text("Play")
                            .font(.system(size: 15, weight: .medium))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 14)
                            .background(Theme.buttonBg)
                            .foregroundStyle(Theme.buttonFg)
                            .clipShape(RoundedRectangle(cornerRadius: 8))
                    }

                    Button {
                        showLeaderboard = true
                    } label: {
                        Text("Leaderboard")
                            .font(.system(size: 15, weight: .medium))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 14)
                            .background(Theme.buttonSecondaryBg)
                            .foregroundStyle(Theme.fg)
                            .clipShape(RoundedRectangle(cornerRadius: 8))
                    }

                    // TODO: Restore sign out when Supabase is configured
                    // Button {
                    //     Task { await authViewModel.signOut() }
                    // } label: {
                    //     Text("Sign Out")
                    //         .font(.system(size: 13))
                    //         .foregroundStyle(Theme.fgTertiary)
                    // }
                    // .padding(.top, 8)
                }
                .padding(.horizontal, 40)

                Spacer()
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Theme.bg)
            .sheet(isPresented: $showLeaderboard) {
                LeaderboardView()
            }
        }
    }
}

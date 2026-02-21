import SwiftUI

struct RootView: View {
    @EnvironmentObject var authViewModel: AuthViewModel

    var body: some View {
        Group {
            switch authViewModel.authState {
            case .loading:
                ProgressView("Loading...")
            case .unauthenticated:
                AuthView()
            case .authenticated:
                MainMenuView()
            }
        }
        .task {
            await authViewModel.checkSession()
        }
    }
}

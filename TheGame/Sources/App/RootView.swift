import SwiftUI

struct RootView: View {
    @EnvironmentObject var authViewModel: AuthViewModel

    var body: some View {
        // TODO: Restore auth flow when Supabase is configured
        // switch authViewModel.authState { ... }
        MainMenuView()
    }
}

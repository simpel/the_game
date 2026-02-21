import Foundation
// import Supabase

// TODO: Uncomment Supabase implementation when configured

final class DatabaseService {
    // private var client: SupabaseClient { SupabaseConfig.client }

    func fetchLeaderboard(limit: Int = 25) async throws -> [LeaderboardEntry] {
        // Stub: return empty for now
        return []
    }

    func submitScore(_ entry: LeaderboardEntry) async throws {
        // no-op
    }

    func saveGameSession(_ session: GameSession) async throws {
        // no-op
    }
}
